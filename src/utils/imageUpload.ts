import { uploadImageToStorage, deleteImageFromStorage } from './imageStorage'
import { getAnonymousUserId, isSupabaseEnabled } from '../hooks/useSupabase'

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_INPUT_MB = 10
const MAX_WIDTH = 1600
const JPEG_QUALITY = 0.8
const MAX_IMAGES_PER_SECTION = 20

// Magic bytes for file type validation
const FILE_SIGNATURES: Record<string, number[][]> = {
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/png': [[0x89, 0x50, 0x4e, 0x47]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]], // RIFF
  'image/gif': [[0x47, 0x49, 0x46, 0x38]], // GIF8
}

async function verifyFileSignature(file: File): Promise<boolean> {
  const signatures = FILE_SIGNATURES[file.type]
  if (!signatures) return false

  try {
    const buffer = await file.slice(0, 12).arrayBuffer()
    const bytes = new Uint8Array(buffer)

    return signatures.some((signature) =>
      signature.every((byte, i) => bytes[i] === byte)
    )
  } catch {
    return false
  }
}

export function isAcceptedImage(file: File) {
  return ACCEPTED_TYPES.includes(file.type)
}

export function canAddMoreImages(currentCount: number): boolean {
  return currentCount < MAX_IMAGES_PER_SECTION
}

async function compressImage(file: File, maxWidth = MAX_WIDTH): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxWidth / bitmap.width)
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('ไม่สามารถประมวลผลรูปได้')

    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob)
          else reject(new Error('Failed to compress image'))
        },
        file.type === 'image/png' ? 'image/png' : 'image/jpeg',
        JPEG_QUALITY
      )
    })
  } catch (err) {
    throw new Error(`Image compression failed: ${err instanceof Error ? err.message : 'Unknown error'}`)
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่ได้'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Process and upload image to Supabase Storage
 * Returns public URL (not base64)
 * @param maxWidth Smaller for thumbnails-style photos (instruments), so a local fallback stays small
 */
export async function processImageFile(file: File, maxWidth = MAX_WIDTH): Promise<string> {
  try {
    if (!isAcceptedImage(file)) {
      throw new Error('รองรับเฉพาะไฟล์ JPG, PNG, WebP หรือ GIF')
    }
    if (file.size > MAX_INPUT_MB * 1024 * 1024) {
      throw new Error(`ไฟล์ใหญ่เกิน ${MAX_INPUT_MB} MB`)
    }

    // Verify file signature (magic bytes)
    const isValidSignature = await verifyFileSignature(file)
    if (!isValidSignature) {
      throw new Error('ไฟล์ไม่ถูกต้อง — ไม่ใช่ไฟล์รูปภาพจริง')
    }

    // Compress image (the canvas may re-encode as JPEG, so use the blob's real type)
    const compressedBlob = await compressImage(file, maxWidth)
    const type = compressedBlob.type || 'image/jpeg'
    const compressedFile = new File([compressedBlob], file.name, { type })

    // Without cloud sync, or when the upload fails (offline, flaky network), keep the image
    // inside the case. It is moved to Storage automatically the next time the app loads online.
    if (!isSupabaseEnabled()) return blobToDataUrl(compressedBlob)
    try {
      return await uploadImageToStorage(compressedFile, getAnonymousUserId())
    } catch (uploadErr) {
      console.warn('[imageUpload] Upload failed, keeping the image locally for now:', uploadErr)
      return blobToDataUrl(compressedBlob)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการประมวลผลรูป'
    console.error('[imageUpload]', err)
    throw new Error(message)
  }
}

/**
 * Delete image from Supabase Storage
 */
export async function deleteImageFile(imageUrl: string): Promise<void> {
  try {
    await deleteImageFromStorage(imageUrl)
  } catch (err) {
    console.error('[imageUpload] Delete failed:', err)
    // Don't throw - deletion failure shouldn't block the UI
  }
}
