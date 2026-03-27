export interface VideoResult {
    id: string;
    title: string;
    thumbnail: string;
    channelName: string;
    channelAvatar?: string;
    duration?: string;
    views?: number;
}

export interface VideoComment {
    author: string;
    text: string;
    likes: string;
    publishedTime: string;
    avatar: string;
}

export interface RecommendedVideo {
    id: string;
    title: string;
    thumbnail: string;
    channel: string;
    views: string;
    duration: string;
}
