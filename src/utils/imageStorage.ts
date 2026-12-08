import { getSupabase } from '../hooks/useSupabase'

const BUCKET_NAME = 'case-images'

/**
 * Check if Storage bucket exists and is accessible
 */
export async function checkBucketStatus(): Promise<{ exists: boolean; accessible: boolean; error?: string }> {
  const client = getSupabase()
  if (!client) return { exists: false, accessible: false, error: 'Supabase not initialized' }

  try {
    // Try to list files in bucket (minimal operation to check access)
    const { error } = await client.storage
      .from(BUCKET_NAME)
      .list('', { limit: 1 })

    if (error?.message.includes('not found') || error?.message.includes('404')) {
      console.warn(`[imageStorage] Bucket "${BUCKET_NAME}" does not exist`)
      return { exists: false, accessible: false, error: 'Bucket not found' }
    }

    if (error?.message.includes('permission') || error?.message.includes('403')) {
      console.warn(`[imageStorage] Bucket "${BUCKET_NAME}" exists but not accessible (permission denied)`)
      return { exists: true, accessible: false, error: 'Permission denied - check RLS policies' }
    }

    if (error) {
      console.warn(`[imageStorage] Error checking bucket:`, error)
      return { exists: false, accessible: false, error: error.message }
    }

    console.log(`[imageStorage] ✓ Bucket "${BUCKET_NAME}" exists and is accessible`)
    return { exists: true, accessible: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    console.error('[imageStorage] Check failed:', message)
    return { exists: false, accessible: false, error: message }
  }
}

/**
 * Upload image to Supabase Storage and return public URL
 */
export async function uploadImageToStorage(file: File, userId: string): Promise<string> {
  const client = getSupabase()
  if (!client) throw new Error('Supabase not initialized')

  try {
    // Generate unique filename
    const timestamp = Date.now()
    const random = Math.random().toString(36).substring(7)
    // Storage rejects some characters (Thai, spaces, emoji) in keys — keep only a safe extension
    const ext = (file.type.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'jpg'
    const filename = `${userId}/${timestamp}-${random}.${ext}`

    console.log(`[imageStorage] Uploading ${file.name} (${(file.size / 1024).toFixed(1)}KB) to bucket "${BUCKET_NAME}"...`)

    // Upload to storage
    const { data, error } = await client.storage
      .from(BUCKET_NAME)
      .upload(filename, file, { upsert: false, contentType: file.type || 'image/jpeg' })

    if (error) {
      console.error('[imageStorage] Upload error:', error)
      
      // Check if bucket doesn't exist
      if (error.message.includes('not found') || error.message.includes('404')) {
        throw new Error(
          `❌ Storage bucket "${BUCKET_NAME}" ไม่มี\n\n` +
          `ให้สร้างใหม่ใน Supabase Dashboard:\n` +
          `1. Storage → Create a new bucket\n` +
          `2. ชื่อ: case-images\n` +
          `3. Enable Public ✅\n` +
          `4. Add policies for SELECT/INSERT/UPDATE/DELETE`
        )
      }
      
      // Check if permission denied
      if (error.message.includes('permission') || error.message.includes('403')) {
        throw new Error(
          `❌ Permission denied\n\n` +
          `Policies ไม่ถูกต้องหรือยังไม่ได้ตั้ง\n` +
          `ให้ไปเพิ่ม RLS policies ใน Storage > Policies`
        )
      }
      
      throw new Error(`Upload failed: ${error.message}`)
    }

    // Get public URL
    const { data: publicUrl } = client.storage
      .from(BUCKET_NAME)
      .getPublicUrl(data.path)

    console.log(`[imageStorage] ✓ Uploaded ${file.name} (${(file.size / 1024).toFixed(1)}KB) → ${publicUrl.publicUrl}`)
    return publicUrl.publicUrl
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Image upload failed'
    console.error('[imageStorage]', message)
    throw new Error(message)
  }
}

/**
 * Delete image from Supabase Storage
 */
export async function deleteImageFromStorage(imageUrl: string): Promise<void> {
  const client = getSupabase()
  if (!client) return

  try {
    // Extract path from URL
    const urlParts = imageUrl.split(`/${BUCKET_NAME}/`)
    if (urlParts.length < 2) return

    const filepath = urlParts[1]
    const { error } = await client.storage
      .from(BUCKET_NAME)
      .remove([filepath])

    if (error) {
      console.warn('[imageStorage] Delete failed:', error)
    } else {
      console.log(`[imageStorage] Deleted ${filepath}`)
    }
  } catch (err) {
    console.error('[imageStorage] Delete error:', err)
  }
}

// ── Private bucket: photos are shown through short-lived signed links ─────────
// Cases keep the photo's plain Storage address (…/object/public/case-images/<path>) as its id; the
// bucket itself is private, so the address alone opens nothing. Signed links are made for
// signed-in members and kept for a while so the photo cache (vite.config.ts) can reuse them.

const SIGNED_KEY = 'nurse-bookshelf-signed-urls'
const SIGN_SECONDS = 7 * 24 * 3600
/** Make a new link when less than this is left */
const RENEW_MS = 24 * 3600 * 1000
const MAX_SIGNED = 600

type SignedCache = Record<string, { url: string; exp: number }>

const pathRe = new RegExp(`/storage/v1/object/(?:public|sign|authenticated)/${BUCKET_NAME}/([^?#]+)`)

/** The object path inside the bucket, or null for anything else (data: URLs, other sites) */
export function storagePath(url: string): string | null {
  const m = pathRe.exec(url)
  if (!m) return null
  try {
    return decodeURIComponent(m[1])
  } catch {
    return m[1]
  }
}

function readSigned(): SignedCache {
  try {
    const v = JSON.parse(localStorage.getItem(SIGNED_KEY) ?? '{}') as unknown
    return v && typeof v === 'object' ? (v as SignedCache) : {}
  } catch {
    return {}
  }
}

function writeSigned(cache: SignedCache) {
  const now = Date.now()
  const entries = Object.entries(cache).filter(([, v]) => v.exp > now).sort((a, b) => b[1].exp - a[1].exp).slice(0, MAX_SIGNED)
  try {
    localStorage.setItem(SIGNED_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch { /* full: links are made again when needed */ }
}

const inflight = new Map<string, Promise<string>>()

/** Something an <img> can show for a stored photo address */
export function cachedImageUrl(url: string): string | null {
  const path = storagePath(url)
  if (!path) return url
  const hit = readSigned()[path]
  return hit && hit.exp > Date.now() ? hit.url : null
}

export async function resolveImageUrl(url: string): Promise<string> {
  const path = storagePath(url)
  if (!path) return url
  const hit = readSigned()[path]
  if (hit && hit.exp - Date.now() > RENEW_MS) return hit.url
  const pending = inflight.get(path)
  if (pending) return pending
  const job = (async () => {
    const client = getSupabase()
    if (!client) return hit?.url ?? url
    const { data, error } = await client.storage.from(BUCKET_NAME).createSignedUrl(path, SIGN_SECONDS)
    if (error || !data?.signedUrl) return hit && hit.exp > Date.now() ? hit.url : url
    const cache = readSigned()
    cache[path] = { url: data.signedUrl, exp: Date.now() + SIGN_SECONDS * 1000 }
    writeSigned(cache)
    return data.signedUrl
  })().finally(() => inflight.delete(path))
  inflight.set(path, job)
  return job
}
