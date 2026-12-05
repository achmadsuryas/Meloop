import { useCallback, useEffect, useRef, useState } from 'react'
import { getThumbnailUrl } from '../utils/youtube'

interface YTPlayerInstance {
  playVideo: () => void
  pauseVideo: () => void
  loadVideoById: (videoId: string) => void
  loadPlaylist: (args: { list: string; listType: 'playlist'; index?: number }) => void
  nextVideo: () => void
  previousVideo: () => void
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  getCurrentTime: () => number
  getDuration: () => number
  getPlayerState: () => number
  getVideoData: () => { video_id?: string; title?: string; author?: string }
  destroy: () => void
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: string | number
      height?: string | number
      videoId?: string
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void
      }
    },
  ) => YTPlayerInstance
  PlayerState: {
    ENDED: number
    PLAYING: number
    PAUSED: number
    BUFFERING: number
    CUED: number
  }
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

export interface NativeVideoMeta {
  videoId: string
  title: string
  artist: string
  thumbnail: string
}

interface UseYouTubePlayerOptions {
  onEnded: () => void
  onNext: () => void
  onPrev: () => void
}

let apiPromise: Promise<YTNamespace> | null = null

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT)
  }
  if (apiPromise) return apiPromise

  apiPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.()
      if (window.YT) resolve(window.YT)
    }

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      document.head.appendChild(script)
    }
  })

  return apiPromise
}

export function useYouTubePlayer({ onEnded, onNext, onPrev }: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<YTPlayerInstance | null>(null)
  const pendingActionRef = useRef<((player: YTPlayerInstance) => void) | null>(null)
  const onEndedRef = useRef(onEnded)
  const onNextRef = useRef(onNext)
  const onPrevRef = useRef(onPrev)

  onEndedRef.current = onEnded
  onNextRef.current = onNext
  onPrevRef.current = onPrev

  const [isReady, setIsReady] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [nativeMeta, setNativeMeta] = useState<NativeVideoMeta | null>(null)

  const syncMetaFromPlayer = useCallback((player: YTPlayerInstance) => {
    try {
      const data = player.getVideoData?.()
      if (data?.video_id && data?.title) {
        setNativeMeta({
          videoId: data.video_id,
          title: data.title,
          artist: (data.author || 'YouTube Music').replace(/\s*-\s*Topic$/i, ''),
          thumbnail: getThumbnailUrl(data.video_id),
        })
      }
    } catch {
      // ignore player metadata errors while loading
    }
  }, [])

  useEffect(() => {
    let mounted = true

    loadYouTubeIframeApi().then((YT) => {
      if (!mounted || !containerRef.current || playerRef.current) return

      playerRef.current = new YT.Player(containerRef.current, {
        width: '100%',
        height: '100%',
        playerVars: {
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (!mounted) return
            setIsReady(true)
            if (pendingActionRef.current) {
              const fn = pendingActionRef.current
              pendingActionRef.current = null
              fn(event.target)
            }
          },
          onStateChange: (event) => {
            if (!mounted) return
            const state = event.data
            if (state === YT.PlayerState.PLAYING) {
              setIsPlaying(true)
              syncMetaFromPlayer(event.target)
              setDuration(event.target.getDuration?.() || 0)
            } else if (state === YT.PlayerState.PAUSED) {
              setIsPlaying(false)
            } else if (state === YT.PlayerState.ENDED) {
              setIsPlaying(false)
              onEndedRef.current()
            } else if (state === YT.PlayerState.CUED) {
              syncMetaFromPlayer(event.target)
            }
          },
        },
      })
    })

    return () => {
      mounted = false
      playerRef.current?.destroy()
      playerRef.current = null
    }
  }, [syncMetaFromPlayer])

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setInterval(() => {
      const player = playerRef.current
      if (!player) return
      try {
        setCurrentTime(player.getCurrentTime?.() || 0)
        const dur = player.getDuration?.() || 0
        if (dur > 0) setDuration(dur)
        syncMetaFromPlayer(player)
      } catch {
        // ignore transient errors
      }
    }, 500)
    return () => window.clearInterval(timer)
  }, [isPlaying, syncMetaFromPlayer])

  const runWhenReady = useCallback((fn: (player: YTPlayerInstance) => void) => {
    if (playerRef.current && isReady) {
      fn(playerRef.current)
    } else {
      pendingActionRef.current = fn
    }
  }, [isReady])

  const loadVideo = useCallback(
    (videoId: string) => {
      setCurrentTime(0)
      setDuration(0)
      runWhenReady((p) => p.loadVideoById(videoId))
    },
    [runWhenReady],
  )

  const loadNativePlaylist = useCallback(
    (playlistId: string) => {
      setCurrentTime(0)
      setDuration(0)
      runWhenReady((p) =>
        p.loadPlaylist({
          list: playlistId,
          listType: 'playlist',
          index: 0,
        }),
      )
    },
    [runWhenReady],
  )

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      playerRef.current?.pauseVideo()
    } else {
      playerRef.current?.playVideo()
    }
  }, [isPlaying])

  const seekTo = useCallback((seconds: number) => {
    setCurrentTime(seconds)
    playerRef.current?.seekTo(seconds, true)
  }, [])

  const nextNative = useCallback(() => {
    playerRef.current?.nextVideo()
  }, [])

  const prevNative = useCallback(() => {
    playerRef.current?.previousVideo()
  }, [])

  const updateMediaSession = useCallback(
    (meta: { title: string; artist: string; thumbnail: string } | null) => {
      if (!('mediaSession' in navigator) || !meta) return
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: meta.title,
          artist: meta.artist,
          album: 'Meloop',
          artwork: [{ src: meta.thumbnail, sizes: '480x360', type: 'image/jpeg' }],
        })
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
        navigator.mediaSession.setActionHandler('play', () => playerRef.current?.playVideo())
        navigator.mediaSession.setActionHandler('pause', () => playerRef.current?.pauseVideo())
        navigator.mediaSession.setActionHandler('nexttrack', () => onNextRef.current())
        navigator.mediaSession.setActionHandler('previoustrack', () => onPrevRef.current())
      } catch {
        // ignore unsupported handlers
      }
    },
    [isPlaying],
  )

  return {
    containerRef,
    isReady,
    isPlaying,
    currentTime,
    duration,
    nativeMeta,
    loadVideo,
    loadNativePlaylist,
    togglePlay,
    seekTo,
    nextNative,
    prevNative,
    updateMediaSession,
  }
}
