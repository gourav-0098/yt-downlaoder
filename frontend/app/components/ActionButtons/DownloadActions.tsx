"use client";

import { useState, useEffect } from 'react';
import { Download, Music, ChevronDown, Loader2 } from 'lucide-react';
import styles from './DownloadActions.module.css';

interface VideoFormat {
    quality: string;
    extension: string;
    itag: number;
    resolution: number;
}

interface DownloadActionsProps {
    videoId: string;
}

export default function DownloadActions({ videoId }: DownloadActionsProps) {
    const [formats, setFormats] = useState<VideoFormat[]>([]);
    const [selectedItag, setSelectedItag] = useState<number | null>(null);
    const [audioQuality, setAudioQuality] = useState<string>('192');
    const [isLoading, setIsLoading] = useState(false);
    const [downloadingJob, setDownloadingJob] = useState<string | null>(null);
    const [progress, setProgress] = useState(0);
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        const fetchFormats = async () => {
            setIsLoading(true);
            try {
                const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
                const response = await fetch(`${backendUrl}/api/youtube/formats/${videoId}`);
                if (response.ok) {
                    const data = await response.json();
                    setFormats(data);
                    if (data.length > 0) {
                        setSelectedItag(data[0].itag);
                    }
                }
            } catch (error) {
                console.error('Error fetching formats:', error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchFormats();
        // Reset state when video changes
        setDownloadingJob(null);
        setProgress(0);
        setIsProcessing(false);
    }, [videoId]);

    // Polling logic for download progress
    useEffect(() => {
        let interval: NodeJS.Timeout;

        if (downloadingJob && isProcessing) {
            interval = setInterval(async () => {
                try {
                    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
                    const response = await fetch(`${backendUrl}/api/youtube/status/${downloadingJob}`);
                    if (response.ok) {
                        const { progress } = await response.json();
                        setProgress(progress);

                        if (progress >= 100) {
                            setIsProcessing(false);
                            // Trigger final download
                            window.location.href = `${backendUrl}/api/youtube/file/${downloadingJob}`;
                            // Optional: Reset after a delay
                            setTimeout(() => {
                                setDownloadingJob(null);
                                setProgress(0);
                            }, 5000);
                        }
                    }
                } catch (error) {
                    console.error('Error polling status:', error);
                    clearInterval(interval);
                }
            }, 1000);
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [downloadingJob, isProcessing]);

    const handleDownload = async (format: 'mp4' | 'mp3') => {
        try {
            const selectedFormat = formats.find(f => f.itag === selectedItag);
            const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

            let url = `${backendUrl}/api/youtube/download/${videoId}?format=${format}`;
            if (format === 'mp4') {
                if (selectedItag) url += `&itag=${selectedItag}`;
                if (selectedFormat) url += `&quality=${selectedFormat.resolution}`;
            } else if (format === 'mp3') {
                url += `&audioQuality=${audioQuality}`;
            }

            const response = await fetch(url);

            if (response.ok) {
                const { jobId, direct, url: downloadUrl } = await response.json();

                if (direct) {
                    // Direct stream
                    window.location.href = `${backendUrl}${downloadUrl}`;
                } else {
                    // Requires processing
                    setDownloadingJob(jobId);
                    setIsProcessing(true);
                    setProgress(0);
                }
            }
        } catch (error) {
            console.error('Download failed:', error);
            alert('Failed to start download. Please try again.');
        }
    };

    return (
        <div className={styles.actionsContainer}>
            {!isProcessing ? (
                <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                        <div className={styles.qualitySelector}>
                            <select
                                value={selectedItag || ''}
                                onChange={(e) => setSelectedItag(Number(e.target.value))}
                                className={styles.select}
                                disabled={isLoading || formats.length === 0}
                            >
                                {isLoading ? (
                                    <option>Loading video qualities...</option>
                                ) : formats.length > 0 ? (
                                    formats.map((f) => (
                                        <option key={f.itag} value={f.itag}>
                                            Video: {f.quality} ({f.extension})
                                        </option>
                                    ))
                                ) : (
                                    <option>No video options available</option>
                                )}
                            </select>
                            <ChevronDown className={styles.selectIcon} size={16} />
                        </div>
                        <div className={styles.qualitySelector}>
                            <select
                                value={audioQuality}
                                onChange={(e) => setAudioQuality(e.target.value)}
                                className={styles.select}
                            >
                                <option value="128">Audio: 128 kbps (Standard)</option>
                                <option value="192">Audio: 192 kbps (High)</option>
                                <option value="256">Audio: 256 kbps (Premium)</option>
                                <option value="320">Audio: 320 kbps (Studio)</option>
                            </select>
                            <ChevronDown className={styles.selectIcon} size={16} />
                        </div>
                    </div>

                    <div className={styles.buttonsRow}>
                        <button
                            className={`${styles.actionButton} ${styles.primary}`}
                            onClick={() => handleDownload('mp4')}
                            disabled={!selectedItag && formats.length > 0}
                        >
                            <Download size={20} />
                            <span>Download MP4</span>
                        </button>

                        <button
                            className={`${styles.actionButton} ${styles.secondary}`}
                            onClick={() => handleDownload('mp3')}
                        >
                            <Music size={20} />
                            <span>Download MP3</span>
                        </button>
                    </div>
                </>
            ) : (
                <div className={styles.progressContainer}>
                    <div className={styles.progressLabel}>
                        <span>{progress < 100 ? 'Processing High Quality Video...' : 'Download Ready!'}</span>
                        <span>{progress}%</span>
                    </div>
                    <div className={styles.progressBg}>
                        <div
                            className={styles.progressFill}
                            style={{ width: `${progress}%` }}
                        ></div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        <Loader2 className="animate-spin" size={14} />
                        <span>Merging video and audio using FFmpeg...</span>
                    </div>
                </div>
            )}
        </div>
    );
}
