import { getData, saveData } from '@/plugins/storage'
import { existsFile, stat } from '@/utils/fs'
import { storageDataPrefix } from '@/config/constant'
import { toast } from '@/utils/tools'


let downloadList: LX.Download.ListItem[] = []
let downloadListDirty = false

const downloadListKey = storageDataPrefix.downloadList

export const getDownloadList = (): LX.Download.ListItem[] => {
  return downloadList
}

const persistDownloadList = async() => {
  if (!downloadListDirty) return
  downloadListDirty = false
  await saveData(downloadListKey, downloadList)
}

export const loadDownloadList = async(): Promise<LX.Download.ListItem[]> => {
  const list = await getData<LX.Download.ListItem[]>(downloadListKey)
  downloadList = list ?? []
  downloadListDirty = false
  return downloadList
}

export const saveDownloadList = async(list: LX.Download.ListItem[]) => {
  downloadList = list
  downloadListDirty = true
  await persistDownloadList()
}

const setDownloadListItem = (index: number, item: LX.Download.ListItem) => {
  downloadList[index] = item
  downloadListDirty = true
}

const updateDownloadListItem = (index: number, update: Partial<LX.Download.ListItem>) => {
  downloadList[index] = { ...downloadList[index], ...update }
  downloadListDirty = true
}


export const verifyDownloadItem = async(item: LX.Download.ListItem): Promise<{
  isValid: boolean
  needsRepair: boolean
  repairedItem?: LX.Download.ListItem
}> => {
  const filePath = item.metadata.filePath
  if (!filePath) {
    if (item.isComplate || item.status === 'completed') {
      return {
        isValid: false,
        needsRepair: true,
        repairedItem: {
          ...item,
          isComplate: false,
          status: 'error',
          statusText: 'File missing',
          progress: 0,
          downloaded: 0,
          speed: '',
        },
      }
    }
    return { isValid: true, needsRepair: false }
  }

  const fileExists = await existsFile(filePath)

  if (item.isComplate || item.status === 'completed') {
    if (!fileExists) {
      return {
        isValid: false,
        needsRepair: true,
        repairedItem: {
          ...item,
          isComplate: false,
          status: 'error',
          statusText: 'Downloaded file missing',
          progress: 0,
          downloaded: 0,
          speed: '',
        },
      }
    }
    return { isValid: true, needsRepair: false }
  }

  if (fileExists) {
    const fileStat = await stat(filePath).catch(() => null)
    if (fileStat && fileStat.size > 0) {
      const total = item.total || fileStat.size
      const downloaded = fileStat.size
      const progress = total > 0 ? downloaded / total : 0

      if (progress >= 0.99 || downloaded >= total) {
        return {
          isValid: true,
          needsRepair: true,
          repairedItem: {
            ...item,
            isComplate: true,
            status: 'completed',
            statusText: '',
            progress: 1,
            downloaded: fileStat.size,
            total: fileStat.size,
            speed: '',
          },
        }
      }

      if (item.progress !== progress || item.downloaded !== downloaded) {
        return {
          isValid: true,
          needsRepair: true,
          repairedItem: {
            ...item,
            progress,
            downloaded,
            total: total,
          },
        }
      }
    }
  } else if (item.status === 'run' || item.status === 'waiting') {
    return {
      isValid: true,
      needsRepair: true,
      repairedItem: {
        ...item,
        status: 'error',
        statusText: 'Download interrupted',
        progress: 0,
        downloaded: 0,
        speed: '',
      },
    }
  }

  return { isValid: true, needsRepair: false }
}


export const verifyAndRepairDownloadList = async(): Promise<number> => {
  const list = downloadList
  if (!list.length) return 0

  let repairCount = 0
  const repairedItems: { index: number, item: LX.Download.ListItem }[] = []

  for (let i = 0; i < list.length; i++) {
    const result = await verifyDownloadItem(list[i])
    if (result.needsRepair && result.repairedItem) {
      repairedItems.push({ index: i, item: result.repairedItem })
      repairCount++
    }
  }

  if (repairCount > 0) {
    for (const { index, item } of repairedItems) {
      setDownloadListItem(index, item)
    }
    await persistDownloadList()
    global.app_event.downloadListUpdate()
  }

  return repairCount
}


export const addDownloadTask = async(item: LX.Download.ListItem) => {
  const existingIndex = downloadList.findIndex(d => d.id === item.id)
  if (existingIndex >= 0) {
    updateDownloadListItem(existingIndex, item)
  } else {
    downloadList.push(item)
  }
  downloadListDirty = true
  await persistDownloadList()
  global.app_event.downloadListUpdate()
}

export const removeDownloadTask = async(id: string) => {
  const index = downloadList.findIndex(d => d.id === id)
  if (index < 0) return
  downloadList.splice(index, 1)
  downloadListDirty = true
  await persistDownloadList()
  global.app_event.downloadListUpdate()
}

export const updateDownloadTask = async(id: string, update: Partial<LX.Download.ListItem>) => {
  const index = downloadList.findIndex(d => d.id === id)
  if (index < 0) return
  updateDownloadListItem(index, update)
  await persistDownloadList()
  global.app_event.downloadListUpdate()
}

export const getDownloadTask = (id: string): LX.Download.ListItem | undefined => {
  return downloadList.find(d => d.id === id)
}
