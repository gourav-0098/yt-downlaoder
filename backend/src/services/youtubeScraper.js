const { google } = require('googleapis');

function parseDuration(pt) {
    if (!pt) return "";
    const match = pt.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    if (!match) return "";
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
    if (!viewsCount) return "0";
    const views = parseInt(viewsCount);
    if (views >= 1000000) return (views / 1000000).toFixed(1) + 'M';
    if (views >= 1000) return (views / 1000).toFixed(1) + 'K';
    return views.toString();
}

const { Innertube, UniversalCache } = require('youtubei.js');

let innertubePromise = null;
async function getInnertube() {
    if (innertubePromise) return innertubePromise;

    innertubePromise = (async () => {
        try {
            return await Innertube.create({
                cache: new UniversalCache(false)
            });
        } catch (err) {
            innertubePromise = null;
            throw err;
        }
    })();

    return innertubePromise;
}

/**
 * Get recommended videos for a given video ID
 */
const getRecommendations = async (videoId) => {
    try {
        // Try youtubei first (Better related videos)
        const yt = await getInnertube();
        const info = await yt.getInfo(videoId);
        const related = info.watch_next_feed || []; 

        if (related.length > 0) {
            const recommendations = [];
            for (const video of related) {
                if (video.type === 'CompactVideo' || video.type === 'Video') {
                    recommendations.push({
                        id: video.id,
                        title: video.title?.text || video.title || "Unknown Title",
                        thumbnail: video.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
                        channel: video.author?.name || "Unknown Channel",
                        views: video.view_count?.text || "0 views",
                        duration: video.duration?.text || ""
                    });
                } else if (video.type === 'LockupView') {
                    recommendations.push({
                        id: video.content_id,
                        title: video.metadata?.title?.text || video.metadata?.title?.content || "Unknown Title",
                        thumbnail: `https://i.ytimg.com/vi/${video.content_id}/mqdefault.jpg`,
                        channel: video.metadata?.primary_text?.text || "YouTube",
                        views: "0 views",
                        duration: ""
                    });
                }
                if (recommendations.length >= 15) break;
            }
            return recommendations;
        }
        throw new Error("No recommendations found via youtubei");
    } catch (e) {
        console.warn("[Scraper] youtubei recommendation failed, falling back to Official API Search Filter");
        try {
            const youtube = google.youtube({
                version: 'v3',
                auth: process.env.YOUTUBE_API_KEY
            });

            // Fallback: Use snippets from a search query based on the video (since relatedToVideoId is deprecated)
            // We'll search for the video title to get "related" content
            const videoDetailsRes = await youtube.videos.list({
                part: 'snippet',
                id: videoId
            });

            const title = videoDetailsRes.data.items?.[0]?.snippet?.title || "";
            
            const res = await youtube.search.list({
                part: 'snippet',
                q: title,
                type: 'video',
                maxResults: 15
            });

            if (!res.data.items) return [];

            return res.data.items.map(item => ({
                id: item.id.videoId,
                title: item.snippet.title,
                thumbnail: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url,
                channel: item.snippet.channelTitle,
                views: "Related Video",
                duration: ""
            }));
        } catch (err) {
            console.error("Critical fallback failed:", err.message);
            return [];
        }
    }
};

/**
 * Fetch comments using Official API
 */
const getComments = async (videoId) => {
    try {
        if (!process.env.YOUTUBE_API_KEY) throw new Error("Missing API Key");

        const youtube = google.youtube({
            version: 'v3',
            auth: process.env.YOUTUBE_API_KEY
        });

        const res = await youtube.commentThreads.list({
            part: 'snippet',
            videoId: videoId,
            maxResults: 20,
            textFormat: 'plainText'
        });

        if (!res.data.items) return [];

        const comments = [];
        for (const item of res.data.items) {
            const c = item.snippet.topLevelComment.snippet;
            comments.push({
                author: c.authorDisplayName || "Unknown",
                text: c.textDisplay || "",
                likes: formatViews(c.likeCount),
                publishedTime: new Date(c.publishedAt).toLocaleDateString() || "",
                avatar: c.authorProfileImageUrl || ""
            });
        }
        return comments;

    } catch (e) {
        console.error("Error fetching comments via Official API:", e.message);
        return []; // Comments might be disabled for a video
    }
};

module.exports = {
    getRecommendations,
    getComments
};
