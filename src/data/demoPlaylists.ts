import type { PlaylistCollection } from '../types/music'
import { getThumbnailUrl } from '../utils/youtube'

export const DEMO_PLAYLISTS: PlaylistCollection[] = [
  {
    id: 'retro-lofi',
    title: 'Vinyl & Kopi',
    subtitle: 'Lo-Fi Retro Beats',
    category: 'Santai',
    cover: getThumbnailUrl('jfKfPfyJRdk'),
    tracks: [
      {
        id: 'demo-1',
        videoId: 'jfKfPfyJRdk',
        title: 'lofi hip hop radio - beats to relax/study to',
        artist: 'Lofi Girl',
        thumbnail: getThumbnailUrl('jfKfPfyJRdk'),
      },
      {
        id: 'demo-2',
        videoId: '4xDzrJKXOOY',
        title: 'synthwave radio - beats to chill/game to',
        artist: 'Lofi Girl Synthwave',
        thumbnail: getThumbnailUrl('4xDzrJKXOOY'),
      },
      {
        id: 'demo-3',
        videoId: '5yx6BWlEVcY',
        title: 'Chillhop Radio - jazzy & lofi hip hop beats',
        artist: 'Chillhop Music',
        thumbnail: getThumbnailUrl('5yx6BWlEVcY'),
      },
    ],
  },
  {
    id: 'retro-groove',
    title: '70s Soul & Funk',
    subtitle: 'Groove Klasik',
    category: 'Retro Mix',
    cover: getThumbnailUrl('y6Sxv-sUYtM'),
    tracks: [
      {
        id: 'demo-4',
        videoId: 'Gs069dndIYk',
        title: 'September',
        artist: 'Earth, Wind & Fire',
        thumbnail: getThumbnailUrl('Gs069dndIYk'),
      },
      {
        id: 'demo-5',
        videoId: '0CFuCYNx-1g',
        title: 'Superstition',
        artist: 'Stevie Wonder',
        thumbnail: getThumbnailUrl('0CFuCYNx-1g'),
      },
      {
        id: 'demo-6',
        videoId: 'fNFzfwLM72c',
        title: 'Stayin Alive',
        artist: 'Bee Gees',
        thumbnail: getThumbnailUrl('fNFzfwLM72c'),
      },
    ],
  },
  {
    id: 'retro-night',
    title: 'City Pop Malam',
    subtitle: 'Nuansa Kaset 80s',
    category: 'Retro Mix',
    cover: getThumbnailUrl('9Gj47G2e1Jc'),
    tracks: [
      {
        id: 'demo-7',
        videoId: '9Gj47G2e1Jc',
        title: 'Plastic Love',
        artist: 'Mariya Takeuchi',
        thumbnail: getThumbnailUrl('9Gj47G2e1Jc'),
      },
      {
        id: 'demo-8',
        videoId: 'T_lC2O1oIew',
        title: 'Stay With Me',
        artist: 'Miki Matsubara',
        thumbnail: getThumbnailUrl('T_lC2O1oIew'),
      },
    ],
  },
]
