export interface Track {
  id: string
  videoId: string
  title: string
  artist: string
  thumbnail: string
}

export interface PlaylistCollection {
  id: string
  title: string
  subtitle: string
  category: 'Santai' | 'Retro Mix' | 'YT Music'
  cover: string
  youtubePlaylistId?: string
  tracks: Track[]
}

export type ActiveTab = 'beranda' | 'player' | 'pengaturan'
