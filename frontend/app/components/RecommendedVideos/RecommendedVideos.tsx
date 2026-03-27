import React from 'react';
import { RecommendedVideo, VideoResult } from '../../types';
import styles from './RecommendedVideos.module.css';

interface RecommendedVideosProps {
    videos: RecommendedVideo[];
    isLoading: boolean;
    onVideoSelect: (video: VideoResult) => void;
}

export default function RecommendedVideos({ videos, isLoading, onVideoSelect }: RecommendedVideosProps) {
    if (isLoading) {
        return (
            <div className={styles.sidebar}>
                <h3 className={styles.header}>Up Next</h3>
                <div className={styles.loading}>Loading recommendations...</div>
            </div>
        );
    }

    if (!videos || videos.length === 0) {
        return null;
    }

    return (
        <div className={styles.sidebar}>
            <h3 className={styles.header}>Up Next</h3>
            <div className={styles.recommendationsList}>
                {videos.map((video) => (
                    <div
                        key={video.id}
                        className={styles.videoCard}
                        onClick={() => onVideoSelect({
                            id: video.id,
                            title: video.title,
                            thumbnail: video.thumbnail,
                            channelName: video.channel,
                            duration: video.duration,
                            views: parseInt(video.views?.replace(/[^0-9]/g, '') || '0')
                        })}
                    >
                        <div className={styles.thumbnailContainer}>
                            <img src={video.thumbnail || "https://placehold.co/160x90"} alt={video.title} className={styles.thumbnail} />
                            {video.duration && (
                                <span className={styles.durationBadge}>{video.duration}</span>
                            )}
                        </div>
                        <div className={styles.infoContainer}>
                            <div className={styles.title} title={video.title}>{video.title}</div>
                            <div className={styles.channel}>{video.channel}</div>
                            <div className={styles.stats}>{video.views}</div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
