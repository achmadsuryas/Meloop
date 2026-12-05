import type { Track } from '../types/music'

export interface ParsedYouTubeLink {
  playlistId: string | null
  videoId: string | null
}

export function getThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
}

export function parseYouTubeUrl(raw: string): ParsedYouTubeLink {
  const input = raw.trim()
  if (!input) return { playlistId: null, videoId: null }

  // Allow pasting a raw YouTube / YT Music playlist ID directly
  if (/^(PL|OLAK5uy_|RDCLAK5uy_|UU|LL|FL)[A-Za-z0-9_-]{8,}$/.test(input)) {
    return { playlistId: input, videoId: null }
  }

  try {
    const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`
    const url = new URL(normalized)
    const playlistId = url.searchParams.get('list')
    let videoId = url.searchParams.get('v')

    if (!videoId && url.hostname.includes('youtu.be')) {
      videoId = url.pathname.replace(/^\//, '').split('/')[0] || null
    }

    return { playlistId, videoId }
  } catch {
    return { playlistId: null, videoId: null }
  }
}

export async function fetchPlaylistFromApi(
  playlistId: string,
  apiKey: string,
): Promise<{ title: string; cover: string; tracks: Track[] }> {
  const cleanKey = apiKey.trim()
  if (!cleanKey) {
    throw new Error('API Key belum diisi.')
  }

  const [metaRes, itemsRes] = await Promise.all([
    fetch(
      `https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(cleanKey)}`,
    ),
    fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(cleanKey)}`,
    ),
  ])

  if (!itemsRes.ok) {
    const errJson = await itemsRes.json().catch(() => null)
    const reason = errJson?.error?.message || `HTTP ${itemsRes.status}`
    throw new Error(`Gagal memuat playlist dari API: ${reason}`)
  }

  const metaJson = metaRes.ok ? await metaRes.json() : null
  const itemsJson = await itemsRes.json()

  const playlistSnippet = metaJson?.items?.[0]?.snippet
  const playlistTitle: string =
    playlistSnippet?.title || `Playlist YT Music (${playlistId.slice(0, 8)})`

  const playlistThumb: string | undefined =
    playlistSnippet?.thumbnails?.maxres?.url ||
    playlistSnippet?.thumbnails?.standard?.url ||
    playlistSnippet?.thumbnails?.high?.url ||
    playlistSnippet?.thumbnails?.medium?.url ||
    playlistSnippet?.thumbnails?.default?.url

  const rawItems: Array<{
    snippet?: {
      title?: string
      videoOwnerChannelTitle?: string
      channelTitle?: string
      resourceId?: { videoId?: string }
      thumbnails?: {
        high?: { url?: string }
        medium?: { url?: string }
        default?: { url?: string }
      }
    }
  }> = itemsJson?.items || []

  const tracks: Track[] = rawItems
    .filter((item) => {
      const vid = item.snippet?.resourceId?.videoId
      const title = item.snippet?.title
      return Boolean(vid && title && title !== 'Private video' && title !== 'Deleted video')
    })
    .map((item, idx) => {
      const videoId = item.snippet!.resourceId!.videoId!
      const thumb =
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        getThumbnailUrl(videoId)

      return {
        id: `${playlistId}-${videoId}-${idx}`,
        videoId,
        title: item.snippet?.title || 'Tanpa Judul',
        artist:
          (item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle || 'YouTube Music')
            .replace(/\s*-\s*Topic$/i, ''),
        thumbnail: thumb,
      }
    })

  if (tracks.length === 0) {
    throw new Error('Playlist kosong atau bersifat Private (ubah ke Unlisted/Public).')
  }

  const cover = playlistThumb || tracks[0].thumbnail

  return { title: playlistTitle, cover, tracks }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}
