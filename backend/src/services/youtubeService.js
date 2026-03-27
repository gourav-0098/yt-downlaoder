const axios = require('axios');
const axiosRetry = require('axios-retry').default;
const { google } = require('googleapis');
const { Innertube, UniversalCache } = require('youtubei.js');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegInstaller = require('ffmpeg-static');
const ffprobeInstaller = require('ffprobe-static');
const fs = require('fs');
const path = require('path');

// Set ffmpeg and ffprobe paths
ffmpeg.setFfmpegPath(ffmpegInstaller);
ffmpeg.setFfprobePath(ffprobeInstaller.path);
const UserAgent = require('user-agents');
const { Readable } = require('stream');

// Configure axios with retry logic
const axiosClient = axios.create();
axiosRetry(axiosClient, {
    retries: 3,
    retryDelay: axiosRetry.exponentialDelay,
    retryCondition: (error) => {
        return axiosRetry.isNetworkOrIdempotentRequestError(error) || error.response?.status === 429;
    }
});

const { spawn } = require('child_process');

// Global stores
const progressStore = new Map();
const jobStore = new Map(); // jobId -> { title }

// Path to yt-dlp binary
const YTDLP_PATH = path.join(process.cwd(), 'yt-dlp.exe');

// Innertube client singleton with lock
let innertubePromise = null;
async function getInnertube() {
    if (innertubePromise) return innertubePromise;

    innertubePromise = (async () => {
        try {
            return await Innertube.create({
                cache: new UniversalCache(false),
                generate_session_locally: true
            });
        } catch (err) {
            innertubePromise = null; // Reset on failure
            console.error("Innertube Init Failed:", err.message);
            throw err;
        }
    })();

    return innertubePromise;
}

function getRandomUA() {
    return new UserAgent({ deviceCategory: 'desktop' }).toString();
}

function parseDuration(pt) {
    if (!pt) return "0:00";
    const match = pt.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    const hours = (parseInt(match[1]) || 0);
    const minutes = (parseInt(match[2]) || 0);
    const seconds = (parseInt(match[3]) || 0);
    let timeString = '';
    if (hours > 0) timeString += hours + ':';
    timeString += (hours > 0 ? minutes.toString().padStart(2, '0') : minutes) + ':';
    timeString += seconds.toString().padStart(2, '0');
    return timeString;
}

function formatViews(viewsCount) {
    if (!viewsCount) return 0;
    const views = parseInt(viewsCount);
    return views;
}

async function searchYouTube(query) {
    try {
        if (!process.env.YOUTUBE_API_KEY) {
            console.warn("⚠️ NO YOUTUBE_API_KEY PROVIDED. Search might be blocked!");
            throw new Error("Missing YouTube API Key");
        }

        const youtube = google.youtube({
            version: 'v3',
            auth: process.env.YOUTUBE_API_KEY
        });

        // Step 1: Search for videos
        const searchRes = await youtube.search.list({
            part: 'snippet',
            q: query,
            type: 'video',
            maxResults: 20
        });

        if (!searchRes.data.items || searchRes.data.items.length === 0) return [];

        const videoIds = searchRes.data.items.map(item => item.id.videoId).join(',');

        // Step 2: Get specific video details (views, duration)
        const videoRes = await youtube.videos.list({
            part: 'snippet,statistics,contentDetails',
            id: videoIds
        });

        const videos = videoRes.data.items.map(video => ({
            id: video.id,
            title: video.snippet.title,
            thumbnail: video.snippet.thumbnails.high?.url || video.snippet.thumbnails.default?.url,
            channelName: video.snippet.channelTitle,
            channelAvatar: null, // API v3 doesn't return channel avatar directly here
            duration: parseDuration(video.contentDetails.duration),
            views: formatViews(video.statistics.viewCount)
        }));

        return videos;
    } catch (e) {
        console.error("Error searching via Official YouTube API:", e.message);
        throw e; // Let Controller map it or fallback dynamically
    }
}

async function getVideoInfo(videoId) {
    try {
        const youtube = google.youtube({
            version: 'v3',
            auth: process.env.YOUTUBE_API_KEY
        });

        // Get metadata from Official API first (Bot-proof)
        const videoRes = await youtube.videos.list({
            part: 'snippet,statistics,contentDetails',
            id: videoId
        });

        if (!videoRes.data.items || videoRes.data.items.length === 0) {
            throw new Error("Video not found via Official API");
        }

        const video = videoRes.data.items[0];
        const videoDetails = {
            title: video.snippet.title,
            thumbnail: video.snippet.thumbnails.high?.url || video.snippet.thumbnails.default?.url,
            author: { name: video.snippet.channelTitle },
            lengthSeconds: parseInt(video.contentDetails.duration) || 0, // Simplified, pt parsing already exists
            viewCount: video.statistics.viewCount
        };

        // Now get formats using yt-dlp (with bypasses)
        return new Promise((resolve) => {
            const args = [
                `https://www.youtube.com/watch?v=${videoId}`,
                '--dump-json',
                '--no-playlist',
                '--user-agent', getRandomUA(),
                '--no-check-certificates',
                '--geo-bypass'
            ];

            const ytdlp = spawn(YTDLP_PATH, args);
            let output = '';
            let errorOutput = '';

            ytdlp.stdout.on('data', (data) => {
                output += data.toString();
            });

            ytdlp.stderr.on('data', (data) => {
                errorOutput += data.toString();
            });

            ytdlp.on('close', (code) => {
                if (code === 0) {
                    try {
                        const data = JSON.parse(output);
                        const formats = data.formats.map(f => ({
                            itag: parseInt(f.format_id),
                            qualityLabel: f.format_note || f.resolution || 'Unknown',
                            container: f.ext || 'mp4',
                            hasVideo: f.vcodec !== 'none',
                            hasAudio: f.acodec !== 'none',
                            height: f.height || 0,
                            fps: f.fps || 0
                        }));

                        resolve({
                            videoDetails,
                            formats
                        });
                    } catch (e) {
                        console.warn("[Service] yt-dlp JSON parse failed, returning metadata only");
                        resolve({ videoDetails, formats: [] });
                    }
                } else {
                    console.warn(`[Service] yt-dlp failed (code ${code}): ${errorOutput.substring(0, 100)}`);
                    // Return metadata only so the UI still works
                    resolve({ videoDetails, formats: [] });
                }
            });
        });
    } catch (e) {
        console.error("Error in getVideoInfo:", e.message);
        throw e;
    }
}

function validateVideoId(videoId) {
    return /^[a-zA-Z0-9_-]{11}$/.test(videoId);
}

function processProgress(jobId, percentage) {
    progressStore.set(jobId, percentage);
}

function getJobProgress(jobId) {
    return progressStore.get(jobId) || 0;
}

/**
 * Downloads and merges video and audio using yt-dlp with best-practice format strings.
 */
async function downloadAndMerge(videoId, quality, jobId) {
    const downloadsDir = path.join(process.cwd(), 'downloads');
    const outputPath = path.join(downloadsDir, `${jobId}.mp4`);

    if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true });
    }

    try {
        const info = await getVideoInfo(videoId);
        jobStore.set(jobId, { title: info.videoDetails.title });
    } catch (e) {
        console.warn(`[Service] Could not pre-fetch title for ${jobId}:`, e.message);
    }

    return new Promise((resolve, reject) => {
        console.log(`[Service] Starting professional yt-dlp download for ${videoId} (quality: ${quality}, jobId: ${jobId})`);
        processProgress(jobId, 5);

        // Best-practice format string: prioritizes AVC (h.264) + M4A (aac) for MP4 compatibility
        const formatStr = `bv*[height<=${quality}][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4] / bv*[height<=${quality}]+ba/b`;

        const args = [
            `https://www.youtube.com/watch?v=${videoId}`,
            '-f', formatStr,
            '--merge-output-format', 'mp4',
            '-o', outputPath,
            '--no-playlist',
            '--newline',
            '--progress',
            '--quiet',
            '--user-agent', getRandomUA(),
            '--no-check-certificates'
        ];

        const ytdlp = spawn(YTDLP_PATH, args);

        ytdlp.stdout.on('data', (data) => {
            const output = data.toString();
            // Match progress percentage
            const match = output.match(/\[download\]\s+(\d+\.\d+)%/);
            if (match) {
                const percent = parseFloat(match[1]);
                // Scale progress to 5-95% during download
                const scaledPercent = 5 + Math.round(percent * 0.9);
                processProgress(jobId, scaledPercent);
            }
        });

        ytdlp.stderr.on('data', (data) => {
            const err = data.toString();
            if (err.includes('ERROR')) {
                console.error(`[Service] yt-dlp Runtime Error: ${err}`);
            }
        });

        ytdlp.on('close', (code) => {
            if (code === 0) {
                // ANCHOR: Atomic Readiness Check
                // Ensure file exists and is not empty before resolving
                let checks = 0;
                const verifyFile = setInterval(() => {
                    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
                        clearInterval(verifyFile);
                        console.log(`[Service] Atomic Verification SUCCESS for ${jobId}`);
                        processProgress(jobId, 100);

                        // User-requested 90-second auto-delete (90,000 ms)
                        setTimeout(() => {
                            if (fs.existsSync(outputPath)) {
                                fs.unlinkSync(outputPath);
                                progressStore.delete(jobId);
                                jobStore.delete(jobId);
                                console.log(`[Service] Cleanup: Deleted expired file ${jobId}`);
                            }
                        }, 90000);

                        resolve(outputPath);
                    } else if (checks > 10) { // Timeout after 10 seconds of waiting for merge
                        clearInterval(verifyFile);
                        reject(new Error("File verification timed out after merge"));
                    }
                    checks++;
                }, 1000);

            } else {
                reject(new Error(`yt-dlp exited with code ${code}`));
            }
        });
    });
}

/**
 * Professional MP3 download using yt-dlp
 */
async function downloadAudio(videoId, audioQuality, jobId) {
    const downloadsDir = path.join(process.cwd(), 'downloads');
    const outputPath = path.join(downloadsDir, `${jobId}.mp3`);

    if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true });
    }

    try {
        const info = await getVideoInfo(videoId);
        jobStore.set(jobId, { title: info.videoDetails.title });
    } catch (e) {
        console.warn(`[Service] Could not pre-fetch title for ${jobId}:`, e.message);
    }

    return new Promise((resolve, reject) => {
        console.log(`[Service] Starting yt-dlp Audio download for ${videoId} (quality: ${audioQuality}kbps, jobId: ${jobId})`);
        processProgress(jobId, 5);

        const args = [
            `https://www.youtube.com/watch?v=${videoId}`,
            '-x',
            '--audio-format', 'mp3',
            '--audio-quality', `${audioQuality}K`,
            '-o', outputPath,
            '--no-playlist',
            '--newline',
            '--progress',
            '--quiet',
            '--user-agent', getRandomUA(),
            '--no-check-certificates'
        ];

        const ytdlp = spawn(YTDLP_PATH, args);

        ytdlp.stdout.on('data', (data) => {
            const output = data.toString();
            const match = output.match(/\[download\]\s+(\d+\.\d+)%/);
            if (match) {
                const percent = parseFloat(match[1]);
                const scaledPercent = 5 + Math.round(percent * 0.85); // up to 90%
                processProgress(jobId, scaledPercent);
            } else if (output.includes('Destination:') && output.includes('.mp3')) {
                processProgress(jobId, 95);
            }
        });

        ytdlp.stderr.on('data', (data) => {
            const err = data.toString();
            if (err.includes('ERROR')) {
                console.error(`[Service] yt-dlp Runtime Error: ${err}`);
            }
        });

        ytdlp.on('close', (code) => {
            if (code === 0) {
                let checks = 0;
                const verifyFile = setInterval(() => {
                    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
                        clearInterval(verifyFile);
                        console.log(`[Service] Atomic Verification SUCCESS (Audio) for ${jobId}`);
                        processProgress(jobId, 100);

                        setTimeout(() => {
                            if (fs.existsSync(outputPath)) {
                                fs.unlinkSync(outputPath);
                                progressStore.delete(jobId);
                                jobStore.delete(jobId);
                                console.log(`[Service] Cleanup: Deleted expired audio ${jobId}`);
                            }
                        }, 90000);

                        resolve(outputPath);
                    } else if (checks > 10) {
                        clearInterval(verifyFile);
                        reject(new Error("File verification timed out after merge"));
                    }
                    checks++;
                }, 1000);
            } else {
                reject(new Error(`yt-dlp exited with code ${code}`));
            }
        });
    });
}

/**
 * Professional direct streaming using yt-dlp
 */
async function getStream(videoId, quality, type = 'video+audio') {
    let formatStr = `bv*[height<=${quality}][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4] / bv*[height<=${quality}]+ba/b`;

    if (type === 'audio') {
        formatStr = 'ba[ext=m4a]/ba';
    }

    const args = [
        `https://www.youtube.com/watch?v=${videoId}`,
        '-f', formatStr,
        '-o', '-',
        '--no-playlist',
        '--quiet',
        '--user-agent', getRandomUA(),
        '--no-check-certificates'
    ];

    const ytdlp = spawn(YTDLP_PATH, args);
    return ytdlp.stdout;
}

module.exports = {
    searchYouTube,
    getVideoInfo,
    validateVideoId,
    downloadAndMerge,
    downloadAudio,
    getJobProgress,
    getStream,
    progressStore,
    jobStore
};
