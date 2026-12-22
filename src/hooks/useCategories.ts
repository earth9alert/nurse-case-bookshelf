import { useCallback, useState } from 'react'
import type { Category } from '../types/case'
import {
  ROOMS_DOC_KEY, ROOMS_STORAGE_KEY, mergeRooms, migrateLegacyRooms, moveRoom, parseRooms, putRoom, removeRoom,
} from '../utils/rooms'
import { useCloudDoc } from './useCloudDoc'

/** The rooms: on this device, and synced with the account */
export function useCategories() {
  useState(migrateLegacyRooms) // before the first read below, once
  const { value, update } = useCloudDoc(ROOMS_DOC_KEY, ROOMS_STORAGE_KEY, parseRooms, true, mergeRooms)

  const upsertCategory = useCallback((cat: Category) => update((prev) => putRoom(prev, cat, Date.now())), [update])
  const deleteCategory = useCallback((id: string) => update((prev) => removeRoom(prev, id, Date.now())), [update])
  const reorderCategories = useCallback(
    (from: number, to: number) => update((prev) => moveRoom(prev, from, to, Date.now())),
    [update],
  )

  return { categories: value.rooms as Category[], upsertCategory, deleteCategory, reorderCategories }
}
