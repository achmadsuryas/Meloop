import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Disc3,
  Heart,
  Home,
  KeyRound,
  Link2,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { DEMO_PLAYLISTS } from './data/demoPlaylists'
import { useYouTubePlayer } from './hooks/useYouTubePlayer'
import type { ActiveTab, PlaylistCollection, Track } from './types/music'
import { fetchPlaylistFromApi, formatTime, getThumbnailUrl, parseYouTubeUrl } from './utils/youtube'

const STORAGE_API_KEY = 'groovebox_yt_api_key'
const STORAGE_PLAYLISTS = 'groovebox_saved_playlists'
const STORAGE_FAVORITES = 'groovebox_favorites'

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
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(STORAGE_API_KEY) || '')
  const [savedPlaylists, setSavedPlaylists] = useState<PlaylistCollection[]>(() =>
    loadStoredJson<PlaylistCollection[]>(STORAGE_PLAYLISTS, DEMO_PLAYLISTS),
  )
  const [favorites, setFavorites] = useState<string[]>(() =>
    loadStoredJson<string[]>(STORAGE_FAVORITES, []),
  )

  const [selectedCategory, setSelectedCategory] = useState<string>('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [playlistUrlInput, setPlaylistUrlInput] = useState('')
  const [isLoadingPlaylist, setIsLoadingPlaylist] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Active playback state
  const [activePlaylistId, setActivePlaylistId] = useState<string>(
    () => savedPlaylists[0]?.id || DEMO_PLAYLISTS[0].id,
  )
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(0)
  const [nativePlaylistMode, setNativePlaylistMode] = useState<boolean>(false)
  const [isShuffle, setIsShuffle] = useState<boolean>(false)
  const [isRepeat, setIsRepeat] = useState<boolean>(false)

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

  const activePlaylist = useMemo(
    () => savedPlaylists.find((p) => p.id === activePlaylistId) || savedPlaylists[0] || DEMO_PLAYLISTS[0],
    [savedPlaylists, activePlaylistId],
  )

  const currentTrack: Track | undefined = activePlaylist.tracks[currentTrackIndex] || activePlaylist.tracks[0]

  const initialVideoId = useMemo(() => DEMO_PLAYLISTS[0].tracks[0].videoId, [])

  const handleNextRef = { current: () => {} }
  const handlePrevRef = { current: () => {} }

  const player = useYouTubePlayer({
    initialVideoId,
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

  const handleNext = useCallback(() => {
    if (nativePlaylistMode) {
      player.nextNative()
      return
    }
    const list = activePlaylist.tracks
    if (list.length === 0) return
    const nextIdx = isShuffle
      ? Math.floor(Math.random() * list.length)
      : (currentTrackIndex + 1) % list.length
    setCurrentTrackIndex(nextIdx)
    player.loadVideo(list[nextIdx].videoId)
  }, [activePlaylist.tracks, currentTrackIndex, isShuffle, nativePlaylistMode, player])

  const handlePrev = useCallback(() => {
    if (nativePlaylistMode) {
      player.prevNative()
      return
    }
    const list = activePlaylist.tracks
    if (list.length === 0) return
    const prevIdx = (currentTrackIndex - 1 + list.length) % list.length
    setCurrentTrackIndex(prevIdx)
    player.loadVideo(list[prevIdx].videoId)
  }, [activePlaylist.tracks, currentTrackIndex, nativePlaylistMode, player])

  handleNextRef.current = handleNext
  handlePrevRef.current = handlePrev

  // Displayed track metadata (prefers live IFrame metadata when in native playlist mode)
  const displayedMeta = useMemo(() => {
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
    return {
      videoId: initialVideoId,
      title: 'Pilih lagu untuk mulai',
      artist: 'GrooveBox Retro',
      thumbnail: getThumbnailUrl(initialVideoId),
    }
  }, [currentTrack, initialVideoId, nativePlaylistMode, player.nativeMeta])

  useEffect(() => {
    player.updateMediaSession(displayedMeta)
  }, [displayedMeta, player])

  // Connect YT Music Playlist or Single Video Link
  const handleConnectPlaylist = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = parseYouTubeUrl(playlistUrlInput)

    if (!parsed.playlistId && !parsed.videoId) {
      showToast('Link tidak valid. Tempel link playlist atau lagu YouTube Music.')
      return
    }

    // Single video link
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
        subtitle: '1 Lagu',
        category: 'YT Music',
        cover: singleTrack.thumbnail,
        tracks: [singleTrack],
      }
      setSavedPlaylists((prev) => [newPl, ...prev])
      setPlaylistUrlInput('')
      playTrackAt(newPl, 0)
      setActiveTab('player')
      showToast('Lagu YouTube Music dimuat!')
      return
    }

    const ytPlaylistId = parsed.playlistId!

    // If user has API Key -> fetch full playlist metadata
    if (apiKey.trim()) {
      setIsLoadingPlaylist(true)
      try {
        const result = await fetchPlaylistFromApi(ytPlaylistId, apiKey)
        const newPl: PlaylistCollection = {
          id: `yt-${ytPlaylistId}`,
          title: result.title,
          subtitle: `${result.tracks.length} Lagu • YT Music`,
          category: 'YT Music',
          cover: result.tracks[0].thumbnail,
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

    // Without API Key -> play directly via YouTube IFrame Native Playlist!
    const nativePl: PlaylistCollection = {
      id: `yt-native-${ytPlaylistId}`,
      title: `YT Music Playlist`,
      subtitle: `Mode Langsung • ${ytPlaylistId.slice(0, 10)}...`,
      category: 'YT Music',
      cover: getThumbnailUrl(parsed.videoId || initialVideoId),
      youtubePlaylistId: ytPlaylistId,
      tracks: [],
    }
    setSavedPlaylists((prev) => [nativePl, ...prev.filter((p) => p.id !== nativePl.id)])
    setActivePlaylistId(nativePl.id)
    setNativePlaylistMode(true)
    setPlaylistUrlInput('')
    player.loadNativePlaylist(ytPlaylistId)
    setActiveTab('player')
    showToast('Playlist YT Music langsung diputar! Tambah API Key di Pengaturan untuk lihat daftar lengkap.')
  }

  const toggleFavorite = (videoId: string) => {
    setFavorites((prev) =>
      prev.includes(videoId) ? prev.filter((id) => id !== videoId) : [...prev, videoId],
    )
  }

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault()
    localStorage.setItem(STORAGE_API_KEY, apiKey.trim())
    showToast(apiKey.trim() ? 'YouTube API Key disimpan!' : 'API Key dihapus.')
  }

  const handleDeletePlaylist = (id: string) => {
    if (savedPlaylists.length <= 1) {
      showToast('Minimal harus ada 1 playlist tersimpan.')
      return
    }
    setSavedPlaylists((prev) => prev.filter((p) => p.id !== id))
    showToast('Playlist dihapus.')
  }

  const filteredPlaylists = useMemo(() => {
    return savedPlaylists.filter((pl) => {
      if (selectedCategory === 'Favorit') {
        return pl.tracks.some((t) => favorites.includes(t.videoId))
      }
      if (selectedCategory !== 'Semua' && pl.category !== selectedCategory) {
        return false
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
    const base =
      selectedCategory === 'Favorit'
        ? savedPlaylists.flatMap((p) => p.tracks).filter((t) => favorites.includes(t.videoId))
        : activePlaylist.tracks

    if (!searchQuery.trim()) return base
    const q = searchQuery.toLowerCase()
    return base.filter(
      (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q),
    )
  }, [activePlaylist.tracks, favorites, savedPlaylists, searchQuery, selectedCategory])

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

      {/* Main Scrollable Content */}
      <main className="app-content">
        {/* Persistent YouTube IFrame Mount: stays mounted across tabs so music never stops */}
        <div
          className={
            activeTab === 'player'
              ? 'yt-persistent-slot yt-frame-card'
              : 'yt-persistent-slot hidden-slot'
          }
          style={activeTab === 'player' ? { marginBottom: 16 } : undefined}
        >
          <div ref={containerRefFallback(player.containerRef)} className="yt-mount-host" />
        </div>

        {activeTab === 'beranda' && (
          <>
            {/* Search Pill & Top Icons */}
            <div className="top-bar">
              <div className="search-pill">
                <Search size={18} color="#7a563e" />
                <input
                  type="search"
                  enterKeyHint="search"
                  placeholder="Cari di GrooveBox"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Buka Pengaturan API"
                onClick={() => setActiveTab('pengaturan')}
              >
                <KeyRound size={20} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Buka Player"
                onClick={() => setActiveTab('player')}
              >
                <Disc3 size={20} />
              </button>
            </div>

            {/* Source Indicator Row */}
            <div className="source-row">
              <button
                type="button"
                className="source-badge"
                onClick={() => setActiveTab('player')}
              >
                <ListMusic size={17} />
                <span>{activePlaylist.title}</span>
              </button>
              <span className={`status-pill ${player.isPlaying ? 'live' : ''}`}>
                {player.isPlaying ? '● Memutar' : apiKey ? 'API Aktif' : 'Mode Langsung'}
              </span>
            </div>

            {/* Now Playing Mini Card (matches "Tiket aktif" card) */}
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

            {/* Retro Mahogany Hero Card with Concentric 70s Arcs */}
            <section className="hero-card">
              <svg className="hero-arcs" viewBox="0 0 160 160" aria-hidden="true">
                <circle cx="130" cy="30" r="95" fill="none" stroke="#B8381C" strokeWidth="18" />
                <circle cx="130" cy="30" r="73" fill="none" stroke="#DF5F23" strokeWidth="18" />
                <circle cx="130" cy="30" r="51" fill="none" stroke="#EFA623" strokeWidth="18" />
              </svg>
              <p className="hero-eyebrow">Sambungkan YT Music</p>
              <h2 className="hero-title">Putar playlist favorit, gaya retro 70-an</h2>
              <p className="hero-desc">
                Tempel link playlist YouTube Music kamu. Langsung putar sekarang tanpa perlu setup rumit!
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

            {/* Playlist Carousel Section */}
            <div className="section-header">
              <h2 className="section-title">Sedang diputar & Koleksi</h2>
              <button
                type="button"
                className="section-link"
                onClick={() => setSelectedCategory('Semua')}
              >
                Semua &gt;
              </button>
            </div>

            {/* Retro Filter Chips */}
            <div className="chip-row">
              {['Semua', 'YT Music', 'Santai', 'Retro Mix', 'Favorit'].map((cat) => (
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
            </div>

            {/* Horizontal Playlist Poster Cards */}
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

            {/* Track List */}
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
                    ? 'Playlist sedang diputar langsung lewat YouTube Player. Buka tab Player untuk kontrol Next/Prev, atau masukkan YouTube API Key di Pengaturan untuk melihat seluruh daftar lagu di sini.'
                    : 'Belum ada lagu di kategori ini. Coba tempel link playlist YT Music di atas!'}
                </p>
              </div>
            ) : (
              <div className="track-list">
                {displayedTracks.map((track, idx) => {
                  const isCurrent = displayedMeta.videoId === track.videoId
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
                          } else {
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

        {activeTab === 'player' && (
          <div className="player-stage">
            <div className="player-controls-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <p className="now-playing-eyebrow" style={{ marginBottom: 4 }}>
                    <Sparkles size={13} />
                    {nativePlaylistMode ? 'YouTube Music Native Playlist' : activePlaylist.title}
                  </p>
                  <h1 className="player-track-title">{displayedMeta.title}</h1>
                  <p className="player-track-artist">{displayedMeta.artist}</p>
                </div>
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
                  className={`transport-btn ${isShuffle ? 'active' : ''}`}
                  aria-label="Acak"
                  onClick={() => setIsShuffle((v) => !v)}
                >
                  <Shuffle size={18} />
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
            </div>

            {activePlaylist.tracks.length > 0 && (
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
          </div>
        )}

        {activeTab === 'pengaturan' && (
          <div>
            <div className="section-header">
              <h2 className="section-title">Pengaturan & Android PWA</h2>
              <SlidersHorizontal size={18} />
            </div>

            <div className="settings-card">
              <h3>YouTube Data API v3 Key (Opsional)</h3>
              <p>
                Tanpa API Key, link playlist YT Music tetap bisa diputar langsung di tab Player.
                Tambahkan API Key gratis dari Google Cloud jika ingin menampilkan seluruh daftar judul &amp;
                cover lagu di Beranda.
              </p>
              <form onSubmit={handleSaveApiKey} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <input
                  type="password"
                  className="hero-input"
                  placeholder="AIzaSy..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="retro-btn">
                    <KeyRound size={15} />
                    Simpan API Key
                  </button>
                  <button
                    type="button"
                    className="retro-btn secondary"
                    onClick={() => {
                      setApiKey('')
                      localStorage.removeItem(STORAGE_API_KEY)
                      showToast('API Key dihapus.')
                    }}
                  >
                    Hapus
                  </button>
                </div>
              </form>
            </div>

            <div className="settings-card">
              <h3>Tips Akun YT Premium + Layar Mati di Android</h3>
              <ol>
                <li>
                  Deploy aplikasi ini (misal ke Vercel / Netlify) atau buka lewat IP Wi-Fi lokal.
                </li>
                <li>
                  Buka di <strong>Chrome Android</strong> atau <strong>Firefox Android</strong> yang sudah
                  login akun Gmail <strong>YouTube Premium</strong> kamu agar pemutar bebas iklan.
                </li>
                <li>
                  Ketuk menu browser → <strong>Add to Home Screen / Install App</strong> agar tampil
                  fullscreen seperti aplikasi Android native.
                </li>
                <li>
                  Untuk playlist pribadi di YT Music, ubah visibilitas playlist ke <strong>Unlisted</strong>{' '}
                  supaya bisa dibaca langsung dari link.
                </li>
              </ol>
            </div>

            <div className="settings-card">
              <h3>Playlist Tersimpan ({savedPlaylists.length})</h3>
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
            </div>
          </div>
        )}
      </main>

      {toast && <div className="retro-toast">{toast}</div>}

      {/* Bottom Navigation Bar (3 tabs matching reference) */}
      <nav className="bottom-nav" aria-label="Navigasi utama">
        <button
          type="button"
          className={`nav-item ${activeTab === 'beranda' ? 'active' : ''}`}
          onClick={() => setActiveTab('beranda')}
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

function containerRefFallback(ref: React.RefObject<HTMLDivElement | null>) {
  return ref
}

export default App
