"use client";

import Image from 'next/image';
import { Play } from 'lucide-react';
import styles from './VideoList.module.css';
import { VideoResult } from '../../types';

interface VideoListProps {
    videos: VideoResult[];
    onVideoSelect: (video: VideoResult) => void;
}

export default function VideoList({ videos, onVideoSelect }: VideoListProps) {
    if (videos.length === 0) return null;

    return (
        <div className={styles.listContainer}>
            <h2 className={styles.listTitle}>Results</h2>
            <div className={styles.grid}>
                {videos.map((video) => (
                    <div key={video.id} className={`card ${styles.videoCard}`} onClick={() => onVideoSelect(video)}>
                        <div className={styles.thumbnailWrapper}>
                            <img src={video.thumbnail} alt={video.title} className={styles.thumbnail} loading="lazy" />
                            {video.duration && <span className={styles.duration}>{video.duration}</span>}
                            <div className={styles.playOverlay}>
                                <Play fill="white" size={32} />
                            </div>
                        </div>
                        <div className={styles.info}>
                            <h3 className={styles.title}>{video.title}</h3>
                            <div className={styles.channelInfo}>
                                {video.channelAvatar && (
                                    <img src={video.channelAvatar} alt={video.channelName} className={styles.avatar} loading="lazy" />
                                )}
                                <span className={styles.channelName}>{video.channelName}</span>
                            </div>
                            {video.views && <span className={styles.views}>{new Intl.NumberFormat('en-US', { notation: "compact", compactDisplay: "short" }).format(video.views)} views</span>}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
