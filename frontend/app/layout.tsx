import type { Metadata } from 'next'
import './globals.css'
import Navigation from './components/Layout/Navigation'
import Header from './components/Layout/Header'

export const metadata: Metadata = {
  title: 'YTDown - Premium Video Downloader',
  description: 'Download YouTube videos in MP3 or MP4 formats effortlessly',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <div className="app-container">
          <Header />
          <main className="main-content" style={{ marginTop: '60px' }}>
            {children}
          </main>
          <Navigation />
        </div>
      </body>
    </html>
  )
}
