// import { store } from '@/store'
// import { getDownloadFilePath } from '@renderer/utils/music'

import { existsFile } from '@/utils/fs'
import {
  getMusicUrl as getOnlineMusicUrl,
  getPicUrl as getOnlinePicUrl,
  getLyricInfo as getOnlineLyricInfo,
} from './online'
import { buildLyricInfo, getCachedLyricInfo } from './utils'


const resolveFilePath = async(musicInfo: LX.Download.ListItem): Promise<string | null> => {
  const filePath = musicInfo.metadata.filePath
  if (!filePath) return null
  const exists = await existsFile(filePath)
  return exists ? filePath : null
}

export const getMusicUrl = async({ musicInfo, isRefresh, allowToggleSource = true, onToggleSource = () => {} }: {
  musicInfo: LX.Download.ListItem
  isRefresh: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
  allowToggleSource?: boolean
}): Promise<string> => {
  if (!isRefresh) {
    const path = await resolveFilePath(musicInfo)
    if (path) return path
  }

  return getOnlineMusicUrl({ musicInfo: musicInfo.metadata.musicInfo, isRefresh, onToggleSource, allowToggleSource })
}

export const getPicUrl = async({ musicInfo, isRefresh, listId, onToggleSource = () => {} }: {
  musicInfo: LX.Download.ListItem
  isRefresh: boolean
  listId?: string | null
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<string> => {
  if (!isRefresh) {
    const path = await resolveFilePath(musicInfo)
    if (path) {
      try {
        const { readPic } = await import('@/utils/localMediaMetadata')
        const pic = await readPic(path).catch(() => null)
        if (pic) {
          if (pic.startsWith('/')) return `file://${pic}`
          return pic
        }
      } catch {}
    }

    const onlineMusicInfo = musicInfo.metadata.musicInfo
    if (onlineMusicInfo.meta.picUrl) return onlineMusicInfo.meta.picUrl
  }

  return getOnlinePicUrl({ musicInfo: musicInfo.metadata.musicInfo, isRefresh, onToggleSource }).then((url) => {
    // TODO: when listId required save url (update downloadInfo)

    return url
  })
}

export const getLyricInfo = async({ musicInfo, isRefresh, onToggleSource = () => {} }: {
  musicInfo: LX.Download.ListItem
  isRefresh: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<LX.Player.LyricInfo> => {
  if (!isRefresh) {
    const path = await resolveFilePath(musicInfo)
    if (path) {
      try {
        const { readLyric } = await import('@/utils/localMediaMetadata')
        const rawlrc = await readLyric(path).catch(() => null)
        if (rawlrc) {
          const { parseLyric } = await import('./local')
          const lyricInfo = parseLyric(rawlrc)
          if (lyricInfo.lyric) return buildLyricInfo(lyricInfo)
        }
      } catch {}
    }

    const lyricInfo = await getCachedLyricInfo(musicInfo.metadata.musicInfo)
    if (lyricInfo) return buildLyricInfo(lyricInfo)
  }

  return getOnlineLyricInfo({
    musicInfo: musicInfo.metadata.musicInfo,
    isRefresh,
    onToggleSource,
  }).catch(async() => {
    // 尝试读取文件内歌词
    const path = await resolveFilePath(musicInfo)
    if (path) {
      try {
        const { readLyric } = await import('@/utils/localMediaMetadata')
        const rawlrc = await readLyric(path).catch(() => null)
        if (rawlrc) {
          const { parseLyric } = await import('./local')
          const lyricInfo = parseLyric(rawlrc)
          if (lyricInfo.lyric) return buildLyricInfo(lyricInfo)
        }
      } catch {}
    }
    throw new Error('failed')
  })
}
