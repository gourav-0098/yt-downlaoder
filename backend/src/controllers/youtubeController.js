const youtubeService = require('../services/youtubeService');
const youtubeScraper = require('../services/youtubeScraper');
const fs = require('fs');
const path = require('path');

const sanitizeFilename = (filename) => {
    if (!filename) return "video";
    // Remove illegal OS characters
    const clean = filename.replace(/[\\/:*?"<>|]/g, "").trim();
    // Limit length to 50 chars but keep it reasonable
    return clean.substring(0, 50) || "video";
};

const mapError = (error, res) => {
    console.error('SERVER ERROR:', error);
    if (error.message.includes('429') || error.message.includes('limiting requests')) {
        return res.status(429).json({ error: "YouTube is currently limiting requests. Please try again in 15 minutes." });
    }
    if (error.message.includes('403')) {
        return res.status(403).json({ error: "Access to this video is forbidden. It might be age-restricted or private." });
    }
    res.status(500).json({
        error: error.message || "An unexpected error occurred.",
        stack: error.stack
    });
};

const searchVideos = async (req, res) => {
    try {
        const { query } = req.query;
        if (!query) return res.status(400).json({ error: 'Query parameter is required' });

        // Direct URL processing with Sussy URL protection
        if (query.startsWith('http://') || query.startsWith('https://')) {
            if (!query.includes('youtube.com') && !query.includes('youtu.be')) {
                return res.status(400).json({ error: 'Invalid URL. Only YouTube URLs are supported.' });
            }

            const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
            const match = query.match(regex);

            if (match && match[1]) {
                const videoId = match[1];
                const info = await youtubeService.getVideoInfo(videoId);
                const result = [{
                    id: videoId,
                    title: info.videoDetails.title,
                    author: info.videoDetails.author?.name || 'YouTube Video',
                    thumbnails: info.videoDetails.thumbnails || [],
                    lengthSeconds: info.videoDetails.lengthSeconds || 0,
                    views: info.videoDetails.viewCount || 0
                }];
                return res.json(result);
            } else {
                return res.status(400).json({ error: 'Could not extract video ID from the provided YouTube URL.' });
            }
        }

        const formattedResults = await youtubeService.searchYouTube(query);
        res.json(formattedResults);
    } catch (error) {
        mapError(error, res);
    }
};

const getFormats = async (req, res) => {
    try {
        const { videoId } = req.params;
        console.log(`[Controller] Fetching formats for: ${videoId}`);

        if (!youtubeService.validateVideoId(videoId)) {
            console.warn(`[Controller] Invalid Video ID: ${videoId}`);
            return res.status(400).json({ error: 'Invalid YouTube Video ID' });
        }

        const info = await youtubeService.getVideoInfo(videoId);
        console.log(`[Controller] Info fetched. Formats count: ${info.formats?.length}`);

        const formats = info.formats
            .filter(f => f.hasVideo)
            .map(f => ({
                quality: f.qualityLabel,
                extension: f.container,
                itag: f.itag,
                resolution: f.height,
                hasAudio: f.hasAudio,
                fps: f.fps
            }))
            .sort((a, b) => b.resolution - a.resolution || b.fps - a.fps);

        const uniqueFormats = [];
        const seen = new Set();
        for (const f of formats) {
            if (!seen.has(f.quality)) {
                uniqueFormats.push(f);
                seen.add(f.quality);
            }
        }
        res.json(uniqueFormats);
    } catch (error) {
        mapError(error, res);
    }
};

const startDownload = async (req, res) => {
    try {
        const { videoId } = req.params;
        const { format = 'mp4', itag, quality, audioQuality } = req.query;

        if (!youtubeService.validateVideoId(videoId)) {
            return res.status(400).json({ error: 'Invalid YouTube Video ID' });
        }

        const jobId = `${videoId}_${Date.now()}`;

        if (format === 'mp3') {
            const targetAudioQuality = audioQuality || '192';
            youtubeService.downloadAudio(videoId, targetAudioQuality, jobId)
                .catch(err => console.error(`Job ${jobId} failed:`, err));
            res.json({ jobId, direct: false });
        } else {
            if (quality || itag) {
                const targetQuality = quality || '720';
                youtubeService.downloadAndMerge(videoId, targetQuality, jobId)
                    .catch(err => console.error(`Job ${jobId} failed:`, err));

                res.json({ jobId, direct: false });
            } else {
                res.json({ jobId, direct: true, url: `/api/youtube/direct-download/${videoId}?format=mp4` });
            }
        }
    } catch (error) {
        mapError(error, res);
    }
};

const getStatus = (req, res) => {
    const { jobId } = req.params;
    const progress = youtubeService.getJobProgress(jobId);
    res.json({ progress });
};

const getProcessedFile = async (req, res) => {
    try {
        const { jobId } = req.params;
        const mp4Path = path.join(process.cwd(), 'downloads', `${jobId}.mp4`);
        const mp3Path = path.join(process.cwd(), 'downloads', `${jobId}.mp3`);

        let filePath = null;
        let ext = null;

        if (fs.existsSync(mp4Path)) {
            filePath = mp4Path;
            ext = '.mp4';
        } else if (fs.existsSync(mp3Path)) {
            filePath = mp3Path;
            ext = '.mp3';
        }

        console.log(`[Controller] Attempting to serve processed file: ${filePath}`);

        if (filePath) {
            let title = ext === '.mp3' ? "audio" : "video";
            const jobInfo = youtubeService.jobStore.get(jobId);
            if (jobInfo && jobInfo.title) {
                title = sanitizeFilename(jobInfo.title);
            }
            res.download(filePath, `${title}${ext}`);
        } else {
            console.error(`[Controller] File NOT FOUND on disk for job: ${jobId}`);
            res.status(404).json({ error: 'File not found or expired' });
        }
    } catch (error) {
        res.status(500).json({ error: "Failed to serve file" });
    }
};

const directDownload = async (req, res) => {
    try {
        const { videoId } = req.params;
        const { format, itag, quality = '720' } = req.query;

        const info = await youtubeService.getVideoInfo(videoId);
        const title = sanitizeFilename(info.videoDetails.title);

        if (format === 'mp3') {
            res.header('Content-Disposition', `attachment; filename="${title}.mp3"`);
            const stream = await youtubeService.getStream(videoId, quality, 'audio');
            stream.pipe(res);
        } else {
            res.header('Content-Disposition', `attachment; filename="${title}.mp4"`);
            const stream = await youtubeService.getStream(videoId, quality, 'video+audio');
            stream.pipe(res);
        }
    } catch (error) {
        mapError(error, res);
    }
};
const getRecommendations = async (req, res) => {
    try {
        const { videoId } = req.params;
        if (!videoId) return res.status(400).json({ error: 'Video ID is required' });

        const recommendations = await youtubeScraper.getRecommendations(videoId);
        res.json(recommendations);
    } catch (error) {
        mapError(error, res);
    }
};

const getComments = async (req, res) => {
    try {
        const { videoId } = req.params;
        if (!videoId) return res.status(400).json({ error: 'Video ID is required' });

        const comments = await youtubeScraper.getComments(videoId);
        res.json(comments);
    } catch (error) {
        mapError(error, res);
    }
};

module.exports = {
    searchVideos,
    getFormats,
    startDownload,
    getStatus,
    getProcessedFile,
    directDownload,
    getRecommendations,
    getComments
};
