"use client";

import { VideoResult } from '../../types';
import styles from './VideoDetails.module.css';

interface VideoDetailsProps {
    video: VideoResult;
}

export default function VideoDetails({ video }: VideoDetailsProps) {
    return (
        <div className={styles.detailsContainer}>
            <h1 className={styles.title}>{video.title}</h1>
            <div className={styles.channelRow}>
                <div className={styles.channelInfo}>
                    {video.channelAvatar && (
                        <img src={video.channelAvatar} alt={video.channelName} className={styles.avatar} />
                    )}
                    <span className={styles.channelName}>{video.channelName}</span>
                </div>
                {video.views && (
                    <span className={styles.views}>
                        {new Intl.NumberFormat('en-US', { notation: "compact", compactDisplay: "short" }).format(video.views)} views
                    </span>
                )}
            </div>
        </div>
    );
}
