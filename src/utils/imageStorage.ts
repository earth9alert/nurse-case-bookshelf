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
