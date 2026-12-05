import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Disc3,
  Heart,
  Home,
  KeyRound,
  Link2,
  ListMusic,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Tv,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useYouTubePlayer } from './hooks/useYouTubePlayer'
import type { ActiveTab, PlaylistCollection, Track } from './types/music'
import { fetchPlaylistFromApi, formatTime, getThumbnailUrl, parseYouTubeUrl } from './utils/youtube'

const STORAGE_API_KEY = 'meloop_yt_api_key'
const STORAGE_PLAYLISTS = 'meloop_saved_playlists'
const STORAGE_FAVORITES = 'meloop_favorites'
const STORAGE_ACTIVE_PLAYLIST = 'meloop_active_playlist_id'
const STORAGE_TRACK_INDEX = 'meloop_current_track_index'
const STORAGE_SHUFFLE_MODE = 'meloop_shuffle_mode'

type ShuffleMode = 'off' | 'playlist' | 'all'

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('beranda')
  const [savedApiKey, setSavedApiKey] = useState<string>(
    () => localStorage.getItem(STORAGE_API_KEY) || '',
  )
  const [apiKeyInput, setApiKeyInput] = useState<string>(
    () => localStorage.getItem(STORAGE_API_KEY) || '',
  )
  const [showDeleteApiConfirm, setShowDeleteApiConfirm] = useState<boolean>(false)
  const [showAllPlaylistsView, setShowAllPlaylistsView] = useState<boolean>(false)
  const [savedPlaylists, setSavedPlaylists] = useState<PlaylistCollection[]>(() =>
    loadStoredJson<PlaylistCollection[]>(STORAGE_PLAYLISTS, []),
  )
  const [favorites, setFavorites] = useState<string[]>(() =>
    loadStoredJson<string[]>(STORAGE_FAVORITES, []),
  )

  const [selectedCategory, setSelectedCategory] = useState<string>('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [playlistUrlInput, setPlaylistUrlInput] = useState('')
  const [isLoadingPlaylist, setIsLoadingPlaylist] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(() => {
    const savedId = localStorage.getItem(STORAGE_ACTIVE_PLAYLIST)
    if (savedId && savedPlaylists.some((p) => p.id === savedId)) return savedId
    return savedPlaylists[0]?.id ?? null
  })
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(() => {
    const raw = Number(localStorage.getItem(STORAGE_TRACK_INDEX))
    return Number.isFinite(raw) && raw >= 0 ? raw : 0
  })
  const [nativePlaylistMode, setNativePlaylistMode] = useState<boolean>(false)
  const [shuffleMode, setShuffleMode] = useState<ShuffleMode>(() => {
    const saved = localStorage.getItem(STORAGE_SHUFFLE_MODE)
    return saved === 'playlist' || saved === 'all' ? saved : 'off'
  })
  const [isRepeat, setIsRepeat] = useState<boolean>(false)
  const [showVideoMode, setShowVideoMode] = useState<boolean>(false)
  const [isSyncing, setIsSyncing] = useState<boolean>(false)
  const [pullDistance, setPullDistance] = useState<number>(0)

  const contentRef = useRef<HTMLElement | null>(null)
  const pullStartYRef = useRef<number | null>(null)
  const didInitialSyncRef = useRef<boolean>(false)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev))
    }, 3200)
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(savedPlaylists))
  }, [savedPlaylists])

  useEffect(() => {
    localStorage.setItem(STORAGE_FAVORITES, JSON.stringify(favorites))
  }, [favorites])

  useEffect(() => {
    if (activePlaylistId) {
      localStorage.setItem(STORAGE_ACTIVE_PLAYLIST, activePlaylistId)
    } else {
      localStorage.removeItem(STORAGE_ACTIVE_PLAYLIST)
    }
  }, [activePlaylistId])

  useEffect(() => {
    localStorage.setItem(STORAGE_TRACK_INDEX, String(currentTrackIndex))
  }, [currentTrackIndex])

  useEffect(() => {
    localStorage.setItem(STORAGE_SHUFFLE_MODE, shuffleMode)
  }, [shuffleMode])

  const activePlaylist = useMemo(
    () => savedPlaylists.find((p) => p.id === activePlaylistId) ?? savedPlaylists[0] ?? null,
    [savedPlaylists, activePlaylistId],
  )

  const currentTrack: Track | null = activePlaylist
    ? activePlaylist.tracks[currentTrackIndex] ?? activePlaylist.tracks[0] ?? null
    : null

  const hasConnectedMedia = Boolean(activePlaylist)

  const handleNextRef = { current: () => {} }
  const handlePrevRef = { current: () => {} }

  const player = useYouTubePlayer({
    onEnded: () => {
      if (nativePlaylistMode) return
      if (isRepeat && currentTrack) {
        player.loadVideo(currentTrack.videoId)
        return
      }
      handleNextRef.current()
    },
    onNext: () => handleNextRef.current(),
    onPrev: () => handlePrevRef.current(),
  })

  const playTrackAt = useCallback(
    (playlist: PlaylistCollection, index: number) => {
      setActivePlaylistId(playlist.id)
      const track = playlist.tracks[index]
      if (!track) return
      setNativePlaylistMode(false)
      setCurrentTrackIndex(index)
      player.loadVideo(track.videoId)
    },
    [player],
  )

  const allTrackEntries = useMemo(
    () =>
      savedPlaylists.flatMap((playlist) =>
        playlist.tracks.map((track, trackIndex) => ({ playlist, trackIndex, track })),
      ),
    [savedPlaylists],
  )

  const handleNext = useCallback(() => {
    if (nativePlaylistMode) {
      player.nextNative()
      return
    }
    if (!activePlaylist) return

    // Mode 1: Shuffle across ALL saved playlists
    if (shuffleMode === 'all' && allTrackEntries.length > 0) {
      const candidates =
        allTrackEntries.length > 1 && currentTrack
          ? allTrackEntries.filter((e) => e.track.videoId !== currentTrack.videoId)
          : allTrackEntries
      const picked = candidates[Math.floor(Math.random() * candidates.length)]
      if (picked) {
        setActivePlaylistId(picked.playlist.id)
        setCurrentTrackIndex(picked.trackIndex)
        player.loadVideo(picked.track.videoId)
      }
      return
    }

    const list = activePlaylist.tracks
    if (list.length === 0) return

    // Mode 2: Shuffle within current playlist
    if (shuffleMode === 'playlist') {
      let nextIdx = Math.floor(Math.random() * list.length)
      if (list.length > 1 && nextIdx === currentTrackIndex) {
        nextIdx = (nextIdx + 1) % list.length
      }
      setCurrentTrackIndex(nextIdx)
      player.loadVideo(list[nextIdx].videoId)
      return
    }

    // Mode 3: Sequential with automatic cross-playlist continuation
    if (currentTrackIndex + 1 < list.length) {
      const nextIdx = currentTrackIndex + 1
      setCurrentTrackIndex(nextIdx)
      player.loadVideo(list[nextIdx].videoId)
      return
    }

    // Reached end of current playlist -> move to the next saved playlist
    if (savedPlaylists.length > 1) {
      const currentPlIdx = savedPlaylists.findIndex((p) => p.id === activePlaylist.id)
      for (let offset = 1; offset <= savedPlaylists.length; offset++) {
        const nextPl = savedPlaylists[(currentPlIdx + offset) % savedPlaylists.length]
        if (nextPl.tracks.length > 0) {
          setActivePlaylistId(nextPl.id)
          setCurrentTrackIndex(0)
          player.loadVideo(nextPl.tracks[0].videoId)
          if (nextPl.id !== activePlaylist.id) {
            showToast(`Lanjut ke playlist "${nextPl.title}"`)
          }
          return
        }
        if (nextPl.youtubePlaylistId) {
          setActivePlaylistId(nextPl.id)
          setNativePlaylistMode(true)
          player.loadNativePlaylist(nextPl.youtubePlaylistId)
          showToast(`Lanjut ke playlist "${nextPl.title}"`)
          return
        }
      }
    }

    // Only 1 playlist -> loop back to first track
    setCurrentTrackIndex(0)
    player.loadVideo(list[0].videoId)
  }, [
    activePlaylist,
    allTrackEntries,
    currentTrack,
    currentTrackIndex,
    nativePlaylistMode,
    player,
    savedPlaylists,
    showToast,
    shuffleMode,
  ])

  const handlePrev = useCallback(() => {
    if (nativePlaylistMode) {
      player.prevNative()
      return
    }
    if (!activePlaylist || activePlaylist.tracks.length === 0) return
    const list = activePlaylist.tracks

    if (currentTrackIndex > 0) {
      const prevIdx = currentTrackIndex - 1
      setCurrentTrackIndex(prevIdx)
      player.loadVideo(list[prevIdx].videoId)
      return
    }

    // At first track -> go to last track of previous playlist if multiple exist
    if (savedPlaylists.length > 1) {
      const currentPlIdx = savedPlaylists.findIndex((p) => p.id === activePlaylist.id)
      for (let offset = 1; offset <= savedPlaylists.length; offset++) {
        const prevPl =
          savedPlaylists[(currentPlIdx - offset + savedPlaylists.length) % savedPlaylists.length]
        if (prevPl.tracks.length > 0) {
          const lastIdx = prevPl.tracks.length - 1
          setActivePlaylistId(prevPl.id)
          setCurrentTrackIndex(lastIdx)
          player.loadVideo(prevPl.tracks[lastIdx].videoId)
          return
        }
      }
    }

    const lastIdx = list.length - 1
    setCurrentTrackIndex(lastIdx)
    player.loadVideo(list[lastIdx].videoId)
  }, [activePlaylist, currentTrackIndex, nativePlaylistMode, player, savedPlaylists])

  const cycleShuffleMode = useCallback(() => {
    setShuffleMode((prev) => {
      const next: ShuffleMode = prev === 'off' ? 'playlist' : prev === 'playlist' ? 'all' : 'off'
      if (next === 'off') showToast('Mode Urut (otomatis lanjut playlist berikutnya)')
      else if (next === 'playlist') showToast('Acak: Playlist ini')
      else showToast('Acak: Semua Playlist (lintas playlist)')
      return next
    })
  }, [showToast])

  const startRandomAllPlaylists = useCallback(() => {
    if (allTrackEntries.length === 0) {
      showToast('Tambahkan playlist dengan API Key agar bisa acak lintas playlist.')
      return
    }
    const picked = allTrackEntries[Math.floor(Math.random() * allTrackEntries.length)]
    setShuffleMode('all')
    setNativePlaylistMode(false)
    setActivePlaylistId(picked.playlist.id)
    setCurrentTrackIndex(picked.trackIndex)
    player.loadVideo(picked.track.videoId)
    setActiveTab('player')
    showToast(`Acak Lintas Playlist: "${picked.track.title}"`)
  }, [allTrackEntries, player, showToast])

  handleNextRef.current = handleNext
  handlePrevRef.current = handlePrev

  const displayedMeta = useMemo(() => {
    if (!hasConnectedMedia) return null
    if (nativePlaylistMode && player.nativeMeta) {
      return player.nativeMeta
    }
    if (currentTrack) {
      return {
        videoId: currentTrack.videoId,
        title: currentTrack.title,
        artist: currentTrack.artist,
        thumbnail: currentTrack.thumbnail,
      }
    }
    if (activePlaylist) {
      return {
        videoId: '',
        title: activePlaylist.title,
        artist: activePlaylist.subtitle,
        thumbnail: activePlaylist.cover,
      }
    }
    return null
  }, [activePlaylist, currentTrack, hasConnectedMedia, nativePlaylistMode, player.nativeMeta])

  useEffect(() => {
    player.updateMediaSession(displayedMeta)
  }, [displayedMeta, player])

  const handleConnectPlaylist = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = parseYouTubeUrl(playlistUrlInput)

    if (!parsed.playlistId && !parsed.videoId) {
      showToast('Link tidak valid. Tempel link playlist atau lagu YouTube Music.')
      return
    }

    if (!parsed.playlistId && parsed.videoId) {
      const singleTrack: Track = {
        id: `single-${parsed.videoId}-${Date.now()}`,
        videoId: parsed.videoId,
        title: `Lagu YouTube (${parsed.videoId})`,
        artist: 'YouTube Music',
        thumbnail: getThumbnailUrl(parsed.videoId),
      }
      const newPl: PlaylistCollection = {
        id: `yt-single-${Date.now()}`,
        title: 'Lagu Cepat YT',
        subtitle: '1 Lagu • YT Music',
        category: 'YT Music',
        cover: singleTrack.thumbnail,
        tracks: [singleTrack],
      }
      setSavedPlaylists((prev) => [newPl, ...prev])
      setPlaylistUrlInput('')
      playTrackAt(newPl, 0)
      setActiveTab('player')
      showToast('Lagu YouTube Music tersambung!')
      return
    }

    const ytPlaylistId = parsed.playlistId!

    if (savedApiKey.trim()) {
      setIsLoadingPlaylist(true)
      try {
        const result = await fetchPlaylistFromApi(ytPlaylistId, savedApiKey)
        const newPl: PlaylistCollection = {
          id: `yt-${ytPlaylistId}`,
          title: result.title,
          subtitle: `${result.tracks.length} Lagu • YT Music`,
          category: 'YT Music',
          cover: result.cover,
          youtubePlaylistId: ytPlaylistId,
          tracks: result.tracks,
        }
        setSavedPlaylists((prev) => [newPl, ...prev.filter((p) => p.id !== newPl.id)])
        setPlaylistUrlInput('')
        playTrackAt(newPl, 0)
        setActiveTab('player')
        showToast(`Playlist "${result.title}" (${result.tracks.length} lagu) tersambung!`)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat playlist.'
        showToast(msg)
      } finally {
        setIsLoadingPlaylist(false)
      }
      return
    }

    const nativePl: PlaylistCollection = {
      id: `yt-native-${ytPlaylistId}`,
      title: 'Playlist YT Music',
      subtitle: `Mode Langsung • ${ytPlaylistId.slice(0, 10)}...`,
      category: 'YT Music',
      cover: parsed.videoId ? getThumbnailUrl(parsed.videoId) : '/meloop-logo.png',
      youtubePlaylistId: ytPlaylistId,
      tracks: [],
    }
    setSavedPlaylists((prev) => [nativePl, ...prev.filter((p) => p.id !== nativePl.id)])
    setActivePlaylistId(nativePl.id)
    setNativePlaylistMode(true)
    setPlaylistUrlInput('')
    player.loadNativePlaylist(ytPlaylistId)
    setActiveTab('player')
    showToast('Playlist YT Music tersambung & langsung diputar!')
  }

  const toggleFavorite = (videoId: string) => {
    if (!videoId) return
    setFavorites((prev) =>
      prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [...prev, videoId],
    )
  }

  const syncAllPlaylists = useCallback(
    async (silent = false) => {
      if (isSyncing) return
      const ytPlaylists = savedPlaylists.filter((p) => Boolean(p.youtubePlaylistId))
      if (ytPlaylists.length === 0) {
        if (!silent) showToast('Belum ada playlist YT Music untuk disinkronkan.')
        return
      }

      if (!savedApiKey.trim()) {
        if (activePlaylist?.youtubePlaylistId) {
          player.loadNativePlaylist(activePlaylist.youtubePlaylistId)
        }
        if (!silent) showToast('Playlist disegarkan (Mode Langsung).')
        return
      }

      setIsSyncing(true)
      try {
        const updatedMap = new Map<string, PlaylistCollection>()
        await Promise.all(
          ytPlaylists.map(async (pl) => {
            try {
              const result = await fetchPlaylistFromApi(pl.youtubePlaylistId!, savedApiKey)
              updatedMap.set(pl.id, {
                ...pl,
                title: result.title,
                subtitle: `${result.tracks.length} Lagu • YT Music`,
                cover: result.cover,
                tracks: result.tracks,
              })
            } catch {
              // keep existing playlist if one fails
            }
          }),
        )

        if (updatedMap.size > 0) {
          setSavedPlaylists((prev) => prev.map((pl) => updatedMap.get(pl.id) ?? pl))
          if (!silent) showToast(`${updatedMap.size} playlist YT Music berhasil disinkronkan!`)
        } else if (!silent) {
          showToast('Gagal menyinkronkan playlist. Periksa koneksi atau API Key.')
        }
      } finally {
        setIsSyncing(false)
      }
    },
    [activePlaylist, isSyncing, player, savedApiKey, savedPlaylists, showToast],
  )

  // Auto-sync saved YT Music playlists silently when the app opens
  useEffect(() => {
    if (didInitialSyncRef.current) return
    didInitialSyncRef.current = true
    if (savedApiKey.trim() && savedPlaylists.some((p) => Boolean(p.youtubePlaylistId))) {
      void syncAllPlaylists(true)
    }
  }, [savedApiKey, savedPlaylists, syncAllPlaylists])

  const PULL_THRESHOLD = 62

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (isSyncing) return
    const el = contentRef.current
    if (el && el.scrollTop <= 0) {
      pullStartYRef.current = e.touches[0].clientY
    } else {
      pullStartYRef.current = null
    }
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (pullStartYRef.current === null || isSyncing) return
    const el = contentRef.current
    if (!el || el.scrollTop > 0) {
      pullStartYRef.current = null
      setPullDistance(0)
      return
    }
    const delta = e.touches[0].clientY - pullStartYRef.current
    if (delta > 0) {
      setPullDistance(Math.min(88, delta * 0.45))
    } else {
      setPullDistance(0)
    }
  }

  const handleTouchEnd = () => {
    if (pullStartYRef.current === null) return
    const shouldRefresh = pullDistance >= PULL_THRESHOLD
    pullStartYRef.current = null
    setPullDistance(0)
    if (shouldRefresh) {
      void syncAllPlaylists(false)
    }
  }

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = apiKeyInput.trim()
    if (!trimmed) {
      showToast('Masukkan YouTube Data API v3 Key terlebih dahulu.')
      return
    }
    localStorage.setItem(STORAGE_API_KEY, trimmed)
    setSavedApiKey(trimmed)
    setApiKeyInput(trimmed)
    showToast('YouTube API Key berhasil tersambung!')
  }

  const handleConfirmDeleteApiKey = () => {
    localStorage.removeItem(STORAGE_API_KEY)
    setSavedApiKey('')
    setApiKeyInput('')
    setShowDeleteApiConfirm(false)
    showToast('YouTube API Key telah dihapus.')
  }

  const handleDeletePlaylist = (id: string) => {
    setSavedPlaylists((prev) => {
      const next = prev.filter((p) => p.id !== id)
      if (activePlaylistId === id) {
        setActivePlaylistId(next[0]?.id ?? null)
        setCurrentTrackIndex(0)
        setNativePlaylistMode(false)
      }
      return next
    })
    showToast('Playlist dihapus.')
  }

  const filteredPlaylists = useMemo(() => {
    return savedPlaylists.filter((pl) => {
      if (selectedCategory === 'Favorit') {
        return pl.tracks.some((t) => favorites.includes(t.videoId))
      }
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      return (
        pl.title.toLowerCase().includes(q) ||
        pl.tracks.some(
          (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q),
        )
      )
    })
  }, [savedPlaylists, selectedCategory, searchQuery, favorites])

  const displayedTracks = useMemo(() => {
    if (!activePlaylist) return []
    const base =
      selectedCategory === 'Favorit'
        ? savedPlaylists.flatMap((p) => p.tracks).filter((t) => favorites.includes(t.videoId))
        : activePlaylist.tracks

    if (!searchQuery.trim()) return base
    const q = searchQuery.toLowerCase()
    return base.filter(
      (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q),
    )
  }, [activePlaylist, favorites, savedPlaylists, searchQuery, selectedCategory])

  return (
    <div className="app-shell">
      {/* Top Retro 3-Color Stripe */}
      <header className="retro-top-stripes">
        <div className="retro-stripe-bar" aria-hidden="true">
          <span className="s-gold" />
          <span className="s-orange" />
          <span className="s-red" />
        </div>
      </header>

      {/* Main Scrollable Content with Pull-to-Refresh */}
      <main
        ref={contentRef}
        className="app-content"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Pull-to-Refresh Retro Indicator */}
        <div
          className={`ptr-indicator ${pullDistance > 0 ? 'pulling' : ''}`}
          style={{
            height: isSyncing ? 46 : pullDistance > 6 ? pullDistance : 0,
            opacity: isSyncing ? 1 : Math.min(1, pullDistance / PULL_THRESHOLD),
            marginBottom: isSyncing || pullDistance > 6 ? 10 : 0,
          }}
          aria-live="polite"
        >
          <span className="ptr-pill">
            <RefreshCw
              size={14}
              className={isSyncing ? 'spin-icon' : undefined}
              style={
                !isSyncing
                  ? { transform: `rotate(${Math.min(180, pullDistance * 3)}deg)` }
                  : undefined
              }
            />
            {isSyncing
              ? 'Menyinkronkan playlist...'
              : pullDistance >= PULL_THRESHOLD
                ? 'Lepas untuk refresh'
                : 'Tarik untuk refresh'}
          </span>
        </div>
        {/* Persistent YouTube IFrame Mount: stays mounted cleanly; visible only if user enables Video mode */}
        <div
          className={
            activeTab === 'player' && hasConnectedMedia && showVideoMode
              ? 'yt-persistent-slot yt-frame-card'
              : 'yt-persistent-slot hidden-slot'
          }
          style={activeTab === 'player' && hasConnectedMedia && showVideoMode ? { marginBottom: 16 } : undefined}
        >
          <div ref={player.containerRef} className="yt-mount-host" />
          {activeTab === 'player' && hasConnectedMedia && showVideoMode && (
            <button
              type="button"
              className="cover-mode-toggle"
              onClick={() => setShowVideoMode(false)}
            >
              <Disc3 size={13} />
              Cover
            </button>
          )}
        </div>

        {activeTab === 'beranda' && showAllPlaylistsView && (
          <div>
            <div className="subpage-header">
              <button
                type="button"
                className="back-pill-btn"
                onClick={() => setShowAllPlaylistsView(false)}
              >
                <ArrowLeft size={16} />
                <span>Kembali</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Sinkronkan playlist"
                onClick={() => void syncAllPlaylists(false)}
                disabled={isSyncing}
              >
                <RefreshCw size={18} className={isSyncing ? 'spin-icon' : undefined} />
              </button>
            </div>

            <div className="section-header" style={{ marginBottom: 14 }}>
              <h2 className="section-title">Semua Playlist</h2>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#7a563e' }}>
                {savedPlaylists.length} playlist
              </span>
            </div>

            <div className="all-playlists-grid">
              {savedPlaylists.map((pl) => {
                const isSelected = activePlaylist?.id === pl.id
                return (
                  <button
                    key={pl.id}
                    type="button"
                    className={`all-playlist-card ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      setActivePlaylistId(pl.id)
                      setShowAllPlaylistsView(false)
                      if (pl.tracks.length > 0) {
                        playTrackAt(pl, 0)
                      } else if (pl.youtubePlaylistId) {
                        setNativePlaylistMode(true)
                        player.loadNativePlaylist(pl.youtubePlaylistId)
                        setActiveTab('player')
                      }
                    }}
                  >
                    <div className="all-playlist-cover-wrap">
                      <img src={pl.cover} alt={pl.title} loading="lazy" />
                      <span className="playlist-cover-badge">
                        {pl.tracks.length > 0 ? `${pl.tracks.length} Lagu` : 'YT Playlist'}
                      </span>
                    </div>
                    <p className="playlist-poster-title">{pl.title}</p>
                    <p className="playlist-poster-sub">{pl.subtitle}</p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {activeTab === 'beranda' && !showAllPlaylistsView && (
          <>
            {/* Brand Logo + Search Pill & Top Icons */}
            <div className="top-bar">
              <img src="/meloop-logo.png" alt="Meloop" className="brand-logo-badge" />
              <div className="search-pill">
                <Search size={18} color="#7a563e" />
                <input
                  type="search"
                  enterKeyHint="search"
                  placeholder="Cari di Meloop"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Pengaturan API"
                onClick={() => setActiveTab('pengaturan')}
              >
                <KeyRound size={20} />
              </button>
            </div>

            {/* Source Indicator Row */}
            <div className="source-row">
              <button
                type="button"
                className="source-badge"
                onClick={() => setActiveTab(hasConnectedMedia ? 'player' : 'beranda')}
              >
                <ListMusic size={17} />
                <span>{activePlaylist ? activePlaylist.title : 'Meloop'}</span>
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {hasConnectedMedia && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 32, height: 32 }}
                    aria-label="Sinkronkan playlist"
                    onClick={() => void syncAllPlaylists(false)}
                    disabled={isSyncing}
                  >
                    <RefreshCw size={16} className={isSyncing ? 'spin-icon' : undefined} />
                  </button>
                )}
                <span className={`status-pill ${player.isPlaying ? 'live' : ''}`}>
                  {!hasConnectedMedia
                    ? 'Belum tersambung'
                    : isSyncing
                      ? 'Menyinkron...'
                      : player.isPlaying
                        ? '● Memutar'
                        : 'Tersambung'}
                </span>
              </div>
            </div>

            {/* Now Playing Mini Card — only shown when a playlist is connected */}
            {hasConnectedMedia && displayedMeta && (
              <div className="now-playing-card">
                <img
                  src={displayedMeta.thumbnail}
                  alt={displayedMeta.title}
                  className="now-playing-thumb"
                  onClick={() => setActiveTab('player')}
                />
                <div className="now-playing-meta" onClick={() => setActiveTab('player')}>
                  <p className="now-playing-eyebrow">
                    {player.isPlaying ? 'Sedang diputar' : 'Siap diputar'}
                  </p>
                  <p className="now-playing-title">{displayedMeta.title}</p>
                  <p className="now-playing-sub">
                    {displayedMeta.artist} • {formatTime(player.currentTime)}
                  </p>
                </div>
                <button
                  type="button"
                  className="retro-circle-btn"
                  aria-label={player.isPlaying ? 'Jeda' : 'Putar'}
                  onClick={player.togglePlay}
                >
                  {player.isPlaying ? <Pause size={20} fill="#3b2114" /> : <Play size={20} fill="#3b2114" />}
                </button>
              </div>
            )}

            {/* Retro Mahogany Hero Card with Concentric 70s Arcs */}
            <section className="hero-card">
              <svg className="hero-arcs" viewBox="0 0 160 160" aria-hidden="true">
                <circle cx="130" cy="30" r="95" fill="none" stroke="#B8381C" strokeWidth="18" />
                <circle cx="130" cy="30" r="73" fill="none" stroke="#DF5F23" strokeWidth="18" />
                <circle cx="130" cy="30" r="51" fill="none" stroke="#EFA623" strokeWidth="18" />
              </svg>
              <p className="hero-eyebrow">Meloop × YT Music</p>
              <h2 className="hero-title">Sambungkan playlist YT Music kamu</h2>
              <p className="hero-desc">
                Tempel tautan playlist YouTube Music Anda di bawah ini untuk langsung mulai mendengarkan.
              </p>
              <form className="hero-input-row" onSubmit={handleConnectPlaylist}>
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  enterKeyHint="go"
                  className="hero-input"
                  placeholder="https://music.youtube.com/playlist?list=..."
                  value={playlistUrlInput}
                  onChange={(e) => setPlaylistUrlInput(e.target.value)}
                />
                <button type="submit" className="hero-submit" disabled={isLoadingPlaylist}>
                  {isLoadingPlaylist ? '...' : 'Putar'}
                </button>
              </form>
            </section>

            {/* Clean Empty State when no playlist connected yet */}
            {!hasConnectedMedia ? (
              <div className="settings-card" style={{ textAlign: 'center', padding: '28px 20px' }}>
                <img
                  src="/meloop-logo.png"
                  alt="Meloop"
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 18,
                    border: '1.5px solid #3b2114',
                    objectFit: 'cover',
                    marginBottom: 12,
                  }}
                />
                <h3 style={{ margin: '0 0 6px', fontSize: 18 }}>Belum ada playlist tersambung</h3>
                <p style={{ margin: 0 }}>
                  Salin tautan playlist dari YouTube Music (status <strong>Public</strong> atau{' '}
                  <strong>Unlisted</strong>), lalu tempel pada kolom di atas.
                </p>
              </div>
            ) : (
              <>
                <div className="section-header">
                  <h2 className="section-title">Koleksi Playlist</h2>
                  <button
                    type="button"
                    className="section-link"
                    onClick={() => setShowAllPlaylistsView(true)}
                  >
                    Semua &gt;
                  </button>
                </div>

                <div className="chip-row">
                  {['Semua', 'Favorit'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`chip ${selectedCategory === cat ? 'active' : ''}`}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      {cat === 'Favorit' && <Heart size={13} />}
                      <span>{cat}</span>
                    </button>
                  ))}
                  {allTrackEntries.length > 1 && (
                    <button
                      type="button"
                      className={`chip ${shuffleMode === 'all' ? 'active' : ''}`}
                      onClick={startRandomAllPlaylists}
                    >
                      <Shuffle size={13} />
                      <span>Acak Semua</span>
                    </button>
                  )}
                </div>

                <div className="playlist-carousel">
                  {filteredPlaylists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      className="playlist-poster"
                      onClick={() => {
                        setActivePlaylistId(pl.id)
                        if (pl.tracks.length > 0) {
                          playTrackAt(pl, 0)
                        } else if (pl.youtubePlaylistId) {
                          setNativePlaylistMode(true)
                          player.loadNativePlaylist(pl.youtubePlaylistId)
                          setActiveTab('player')
                        }
                      }}
                    >
                      <div className="playlist-cover-wrap">
                        <img src={pl.cover} alt={pl.title} loading="lazy" />
                        <span className="playlist-cover-badge">
                          {pl.tracks.length > 0 ? `${pl.tracks.length} Lagu` : 'YT Playlist'}
                        </span>
                      </div>
                      <p className="playlist-poster-title">{pl.title}</p>
                      <p className="playlist-poster-sub">{pl.subtitle}</p>
                    </button>
                  ))}
                </div>

                <div className="section-header">
                  <h2 className="section-title">
                    {selectedCategory === 'Favorit' ? 'Lagu Favorit' : 'Daftar Lagu'}
                  </h2>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#7a563e' }}>
                    {displayedTracks.length} track
                  </span>
                </div>

                {displayedTracks.length === 0 ? (
                  <div className="settings-card">
                    <p style={{ margin: 0 }}>
                      {nativePlaylistMode
                        ? 'Playlist sedang diputar langsung lewat YouTube Player. Buka tab Player untuk kontrol Next/Prev, atau tambahkan YouTube API Key di Pengaturan untuk menampilkan seluruh daftar judul lagu di sini.'
                        : 'Belum ada lagu di daftar ini.'}
                    </p>
                  </div>
                ) : (
                  <div className="track-list">
                    {displayedTracks.map((track, idx) => {
                      const isCurrent = displayedMeta?.videoId === track.videoId
                      const isFav = favorites.includes(track.videoId)
                      return (
                        <div key={track.id} className={`track-row ${isCurrent ? 'active' : ''}`}>
                          <button
                            type="button"
                            className="track-main-btn"
                            onClick={() => {
                              if (selectedCategory === 'Favorit') {
                                setNativePlaylistMode(false)
                                player.loadVideo(track.videoId)
                              } else if (activePlaylist) {
                                playTrackAt(activePlaylist, idx)
                              }
                            }}
                          >
                            <img src={track.thumbnail} alt={track.title} className="track-thumb" loading="lazy" />
                            <div className="track-info">
                              <p className="track-title">{track.title}</p>
                              <p className="track-artist">{track.artist}</p>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Simpan ke favorit"
                            onClick={() => toggleFavorite(track.videoId)}
                          >
                            <Heart
                              size={18}
                              color={isFav ? '#b8381c' : '#7a563e'}
                              fill={isFav ? '#b8381c' : 'none'}
                            />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'player' && (
          <div className="player-stage">
            {!hasConnectedMedia || !displayedMeta ? (
              <div className="settings-card" style={{ textAlign: 'center', padding: '36px 20px' }}>
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    background: '#f6e6c2',
                    border: '1.5px solid #3b2114',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 14,
                  }}
                >
                  <Disc3 size={30} color="#6e3820" />
                </div>
                <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>Player masih kosong</h2>
                <p style={{ margin: '0 0 18px' }}>
                  Sambungkan link playlist YouTube Music di Beranda untuk mulai memutar lagu di Meloop.
                </p>
                <button
                  type="button"
                  className="retro-btn"
                  onClick={() => setActiveTab('beranda')}
                >
                  <Link2 size={16} />
                  Sambungkan Playlist
                </button>
              </div>
            ) : (
              <>
                {!showVideoMode && (
                  <div className="cover-stage">
                    <img
                      src={displayedMeta.thumbnail}
                      alt={displayedMeta.title}
                      className="cover-stage-img"
                      onClick={player.togglePlay}
                    />
                    <button
                      type="button"
                      className="cover-mode-toggle"
                      onClick={() => setShowVideoMode(true)}
                    >
                      <Tv size={13} />
                      Video
                    </button>
                  </div>
                )}

                <div className="player-controls-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <p className="now-playing-eyebrow" style={{ marginBottom: 4 }}>
                        {nativePlaylistMode ? 'YT Music Mode Langsung' : activePlaylist?.title}
                      </p>
                      <h1 className="player-track-title">{displayedMeta.title}</h1>
                      <p className="player-track-artist">{displayedMeta.artist}</p>
                    </div>
                    {displayedMeta.videoId && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Favorit"
                        onClick={() => toggleFavorite(displayedMeta.videoId)}
                      >
                        <Heart
                          size={22}
                          color={favorites.includes(displayedMeta.videoId) ? '#b8381c' : '#3b2114'}
                          fill={favorites.includes(displayedMeta.videoId) ? '#b8381c' : 'none'}
                        />
                      </button>
                    )}
                  </div>

                  <input
                    type="range"
                    className="retro-slider"
                    min={0}
                    max={Math.max(1, Math.floor(player.duration))}
                    value={Math.min(Math.floor(player.currentTime), Math.max(1, Math.floor(player.duration)))}
                    onChange={(e) => player.seekTo(Number(e.target.value))}
                    aria-label="Posisi lagu"
                  />
                  <div className="time-row">
                    <span>{formatTime(player.currentTime)}</span>
                    <span>{formatTime(player.duration)}</span>
                  </div>

                  <div className="transport-row">
                    <button
                      type="button"
                      className={`transport-btn ${shuffleMode !== 'off' ? 'active' : ''}`}
                      aria-label="Mode Acak"
                      title={
                        shuffleMode === 'all'
                          ? 'Acak Semua Playlist'
                          : shuffleMode === 'playlist'
                            ? 'Acak Playlist Ini'
                            : 'Urut (Lanjut Playlist)'
                      }
                      onClick={cycleShuffleMode}
                      style={{ position: 'relative' }}
                    >
                      <Shuffle size={18} />
                      {shuffleMode === 'all' && (
                        <span
                          style={{
                            position: 'absolute',
                            top: -4,
                            right: -4,
                            fontSize: 9,
                            fontWeight: 800,
                            background: '#efa623',
                            color: '#3b2114',
                            border: '1.5px solid #3b2114',
                            borderRadius: 999,
                            padding: '1px 4px',
                            lineHeight: 1.1,
                          }}
                        >
                          ALL
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="transport-btn"
                      aria-label="Lagu sebelumnya"
                      onClick={handlePrev}
                    >
                      <SkipBack size={20} />
                    </button>
                    <button
                      type="button"
                      className="play-main-btn"
                      aria-label={player.isPlaying ? 'Jeda' : 'Putar'}
                      onClick={player.togglePlay}
                    >
                      {player.isPlaying ? <Pause size={26} fill="#3b2114" /> : <Play size={26} fill="#3b2114" />}
                    </button>
                    <button
                      type="button"
                      className="transport-btn"
                      aria-label="Lagu berikutnya"
                      onClick={handleNext}
                    >
                      <SkipForward size={20} />
                    </button>
                    <button
                      type="button"
                      className={`transport-btn ${isRepeat ? 'active' : ''}`}
                      aria-label="Ulangi lagu"
                      onClick={() => setIsRepeat((v) => !v)}
                    >
                      <Repeat size={18} />
                    </button>
                  </div>

                  {/* Web UI Volume Control */}
                  <div className="volume-row">
                    <button
                      type="button"
                      className="volume-btn"
                      aria-label={player.isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
                      onClick={player.toggleMute}
                    >
                      {player.isMuted || player.volume === 0 ? (
                        <VolumeX size={17} />
                      ) : player.volume < 50 ? (
                        <Volume1 size={17} />
                      ) : (
                        <Volume2 size={17} />
                      )}
                    </button>
                    <input
                      type="range"
                      className="retro-slider"
                      min={0}
                      max={100}
                      value={player.isMuted ? 0 : player.volume}
                      onChange={(e) => player.setVolume(Number(e.target.value))}
                      aria-label="Volume suara"
                    />
                    <span className="volume-value">
                      {player.isMuted ? '0%' : `${player.volume}%`}
                    </span>
                  </div>
                </div>

                {activePlaylist && activePlaylist.tracks.length > 0 && (
                  <div>
                    <div className="section-header">
                      <h2 className="section-title">Antrean Berikutnya</h2>
                    </div>
                    <div className="track-list">
                      {activePlaylist.tracks.map((track, idx) => (
                        <div
                          key={track.id}
                          className={`track-row ${displayedMeta.videoId === track.videoId ? 'active' : ''}`}
                        >
                          <button
                            type="button"
                            className="track-main-btn"
                            onClick={() => playTrackAt(activePlaylist, idx)}
                          >
                            <img src={track.thumbnail} alt={track.title} className="track-thumb" />
                            <div className="track-info">
                              <p className="track-title">{track.title}</p>
                              <p className="track-artist">{track.artist}</p>
                            </div>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'pengaturan' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">Pengaturan Meloop</h2>
              <SlidersHorizontal size={18} />
            </div>

            <div className="settings-card">
              <div className="card-title-row">
                <h3>YouTube Data API v3 Key</h3>
                {savedApiKey && (
                  <span className="api-connected-badge">
                    <CheckCircle2 size={14} />
                    Tersambung
                  </span>
                )}
              </div>
              <p>
                Tanpa API Key, tautan playlist YouTube Music tetap dapat diputar langsung melalui tab
                Player. Hubungkan API Key dari Google Cloud untuk menampilkan daftar judul, artis, dan
                sampul album secara lengkap di Beranda.
              </p>
              <form onSubmit={handleSaveApiKey} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="api-input-wrap">
                  <input
                    type="password"
                    className="hero-input"
                    placeholder="AIzaSy..."
                    value={apiKeyInput}
                    disabled={Boolean(savedApiKey)}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                  />
                  {savedApiKey && (
                    <span className="api-input-check" aria-label="API Key tersambung">
                      <CheckCircle2 size={20} />
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="submit"
                    className="retro-btn"
                    disabled={Boolean(savedApiKey) || !apiKeyInput.trim()}
                  >
                    <KeyRound size={15} />
                    {savedApiKey ? 'API Key Tersambung' : 'Simpan API Key'}
                  </button>
                  {savedApiKey && (
                    <button
                      type="button"
                      className="retro-btn secondary"
                      onClick={() => setShowDeleteApiConfirm(true)}
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="settings-card">
              <h3>Panduan Penggunaan &amp; Optimalisasi</h3>
              <ol>
                <li>
                  <strong>Integrasi YouTube Premium:</strong> Akses Meloop melalui browser Android (Chrome
                  atau Firefox) yang telah masuk ke akun Google berlangganan YouTube Premium untuk
                  pemutaran bebas iklan.
                </li>
                <li>
                  <strong>Instalasi Aplikasi (PWA):</strong> Ketuk menu browser lalu pilih{' '}
                  <strong>Install App / Tambahkan ke Layar Utama</strong> agar Meloop tampil layar penuh
                  dengan ikon aplikasi khusus.
                </li>
                <li>
                  <strong>Visibilitas Playlist:</strong> Pastikan playlist YouTube Music Anda berstatus{' '}
                  <strong>Public</strong> atau <strong>Unlisted</strong> agar tautan dapat dimuat dan
                  disinkronkan.
                </li>
                <li>
                  <strong>Pembaruan Daftar Lagu:</strong> Tarik layar dari bagian atas ke bawah untuk
                  menyinkronkan ulang lagu terbaru yang Anda tambahkan di YouTube Music.
                </li>
              </ol>
            </div>

            <div className="settings-card">
              <h3>Playlist Tersimpan ({savedPlaylists.length})</h3>
              {savedPlaylists.length === 0 ? (
                <p style={{ margin: '6px 0 0' }}>Belum ada playlist yang tersimpan.</p>
              ) : (
                <div className="track-list" style={{ marginTop: 10 }}>
                  {savedPlaylists.map((pl) => (
                    <div key={pl.id} className="track-row">
                      <div className="track-main-btn">
                        <Link2 size={18} color="#7a563e" />
                        <div className="track-info">
                          <p className="track-title">{pl.title}</p>
                          <p className="track-artist">{pl.subtitle}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Hapus ${pl.title}`}
                        onClick={() => handleDeletePlaylist(pl.id)}
                      >
                        <Trash2 size={17} color="#b8381c" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="settings-card">
              <h3>Tentang Pembuat</h3>
              <div className="creator-row" style={{ marginTop: 10 }}>
                <div className="creator-brand">
                  <img src="/meloop-logo.png" alt="Meloop" className="creator-logo" />
                  <div className="track-info">
                    <p className="track-title">Meloop</p>
                    <p className="track-artist">Dibuat oleh @ach13_</p>
                  </div>
                </div>
                <a
                  href="https://www.instagram.com/ach13_"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="instagram-link"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>@ach13_</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </main>

      {toast && <div className="retro-toast">{toast}</div>}

      {/* Confirmation Modal for Deleting API Key */}
      {showDeleteApiConfirm && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-api-title"
          onClick={() => setShowDeleteApiConfirm(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 id="delete-api-title">Hapus YouTube API Key?</h3>
            <p>
              API Key akan dihapus dari perangkat ini. Anda perlu memasukkannya kembali jika ingin
              memuat daftar lengkap lagu dari playlist baru.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="retro-btn secondary"
                onClick={() => setShowDeleteApiConfirm(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="retro-btn danger"
                onClick={handleConfirmDeleteApiKey}
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar */}
      <nav className="bottom-nav" aria-label="Navigasi utama">
        <button
          type="button"
          className={`nav-item ${activeTab === 'beranda' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('beranda')
            setShowAllPlaylistsView(false)
          }}
        >
          <Home size={22} />
          <span>Beranda</span>
        </button>
        <button
          type="button"
          className={`nav-item ${activeTab === 'player' ? 'active' : ''}`}
          onClick={() => setActiveTab('player')}
        >
          <Disc3 size={22} />
          <span>Player</span>
        </button>
        <button
          type="button"
          className={`nav-item ${activeTab === 'pengaturan' ? 'active' : ''}`}
          onClick={() => setActiveTab('pengaturan')}
        >
          <Settings size={22} />
          <span>Pengaturan</span>
        </button>
      </nav>
    </div>
  )
}

export default App
