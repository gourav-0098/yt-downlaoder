"use client";

import { useState, useRef, useEffect } from 'react';
import SearchBar from './components/SearchBar/SearchBar';
import VideoList from './components/VideoList/VideoList';
import VideoPlayer from './components/VideoPlayer/VideoPlayer';
import VideoDetails from './components/VideoDetails/VideoDetails';
import DownloadActions from './components/ActionButtons/DownloadActions';
import RecommendedVideos from './components/RecommendedVideos/RecommendedVideos';
import VideoComments from './components/VideoComments/VideoComments';
import { VideoResult, RecommendedVideo, VideoComment } from './types';

export default function Home() {
  const [results, setResults] = useState<VideoResult[]>([]);
  const [activeVideo, setActiveVideo] = useState<VideoResult | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendedVideo[]>([]);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [isSidebarLoading, setIsSidebarLoading] = useState(false);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resultsRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  const handleSearch = async (query: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
      const response = await fetch(`${backendUrl}/api/youtube/search?query=${encodeURIComponent(query)}`);

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || 'Failed to fetch results');
      }

      const data = await response.json();
      setResults(data);

      if ((query.includes('youtube.com') || query.includes('youtu.be')) && data.length === 1) {
        setActiveVideo(data[0]);
      } else {
        setActiveVideo(null);
      }
    } catch (err: unknown) {
      console.error(err);
      if (err instanceof Error) {
        setError(err.message || 'An error occurred while searching. Is the backend running?');
      } else {
        setError('An error occurred while searching. Is the backend running?');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-scroll to results when they are loaded
  useEffect(() => {
    if (results.length > 0 && resultsRef.current && !activeVideo) {
      resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [results, activeVideo]);

  // Initial load
  useEffect(() => {
    handleSearch("Trending India");
  }, []);

  // Fetch recommendations and comments when activeVideo changes
  useEffect(() => {
    if (activeVideo) {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

      const fetchRecommendations = async () => {
        setIsSidebarLoading(true);
        try {
          const res = await fetch(`${backendUrl}/api/youtube/recommend/${activeVideo.id}`);
          if (res.ok) {
            const data = await res.json();
            setRecommendations(data);
          }
        } catch (err) {
          console.error("Failed to fetch recommendations", err);
        } finally {
          setIsSidebarLoading(false);
        }
      };

      const fetchComments = async () => {
        setIsCommentsLoading(true);
        try {
          const res = await fetch(`${backendUrl}/api/youtube/comments/${activeVideo.id}`);
          if (res.ok) {
            const data = await res.json();
            setComments(data);
          }
        } catch (err) {
          console.error("Failed to fetch comments", err);
        } finally {
          setIsCommentsLoading(false);
        }
      };

      fetchRecommendations();
      fetchComments();
    }
  }, [activeVideo]);

  // Auto-scroll to player when a video is selected
  useEffect(() => {
    if (activeVideo && playerRef.current) {
      playerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeVideo]);

  return (
    <div className="animate-fade-in" style={{ paddingTop: '24px' }}>
      <SearchBar onSearch={handleSearch} isLoading={isLoading} />

      {error && (
        <div style={{ color: '#ff4b72', marginBottom: '16px', padding: '12px', background: 'rgba(255, 75, 114, 0.1)', borderRadius: '8px' }}>
          {error}
        </div>
      )}

      {activeVideo && (
        <div ref={playerRef} className="active-video-section animate-fade-in" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 350px', gap: '24px', position: 'relative' }}>
          <div className="main-col" style={{ minWidth: 0 }}>
            <VideoPlayer videoId={activeVideo.id} />
            <VideoDetails video={activeVideo} />
            <DownloadActions videoId={activeVideo.id} />
            <VideoComments comments={comments} isLoading={isCommentsLoading} />
          </div>
          <div className="sidebar-col" style={{ position: 'sticky', top: '84px', alignSelf: 'start', height: 'calc(100vh - 100px)', overflowY: 'auto' }}>
            <RecommendedVideos videos={recommendations} isLoading={isSidebarLoading} onVideoSelect={(v) => {
              setActiveVideo(null); // Reset to trigger effects fully if needed, or just set
              setTimeout(() => setActiveVideo(v), 0);
            }} />
          </div>
        </div>
      )}

      {!activeVideo && (
        <div ref={resultsRef}>
          <VideoList videos={results} onVideoSelect={setActiveVideo} />
        </div>
      )}
    </div>
  );
}
