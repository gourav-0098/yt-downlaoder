import React from 'react';
import { ThumbsUp } from 'lucide-react';
import { VideoComment } from '../../types';
import styles from './VideoComments.module.css';

interface VideoCommentsProps {
    comments: VideoComment[];
    isLoading: boolean;
}

export default function VideoComments({ comments, isLoading }: VideoCommentsProps) {
    if (isLoading) {
        return (
            <div className={styles.commentsSection}>
                <div className={styles.loading}>Loading comments...</div>
            </div>
        );
    }

    if (!comments || comments.length === 0) {
        return (
            <div className={styles.commentsSection}>
                <div className={styles.loading}>No comments found for this video.</div>
            </div>
        );
    }

    return (
        <div className={styles.commentsSection}>
            <h3 className={styles.commentsHeader}>{comments.length} Comments</h3>
            <div className={styles.commentsList}>
                {comments.map((comment, index) => (
                    <div key={index} className={styles.commentItem}>
                        {comment.avatar ? (
                            <img src={comment.avatar} alt={comment.author} className={styles.avatar} width={40} height={40} />
                        ) : (
                            <div className={styles.avatar} style={{ width: 40, height: 40, background: '#333' }}></div>
                        )}
                        <div className={styles.commentContent}>
                            <div className={styles.authorRow}>
                                <span className={styles.authorName}>{comment.author}</span>
                                <span className={styles.publishedTime}>{comment.publishedTime}</span>
                            </div>
                            <div className={styles.commentText}>{comment.text}</div>
                            {comment.likes && comment.likes !== "0" && (
                                <div className={styles.likesRow}>
                                    <ThumbsUp size={14} />
                                    <span>{comment.likes}</span>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
