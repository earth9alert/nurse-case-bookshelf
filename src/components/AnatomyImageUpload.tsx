import { useRef, useState } from 'react'
import type { AnatomyImage } from '../types/case'
import { processImageFile, canAddMoreImages } from '../utils/imageUpload'
import { Icon } from './Icon'
import { CloudImg } from './CloudImg'

interface AnatomyImageUploadProps {
  images: AnatomyImage[]
  label?: string
  onChange: (images: AnatomyImage[]) => void
  /** Tells the editor an upload is running, so it can wait before saving */
  onBusyChange?: (busy: boolean) => void
}

export function AnatomyImageUpload({ images, label = 'อัปโหลดรูป', onChange, onBusyChange }: AnatomyImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    
    // Check image limit
    if (!canAddMoreImages(images.length)) {
      setError('เพิ่มรูปได้สูงสุด 20 รูปต่อหัวข้อ')
      return
    }

    setError(null)
    setLoading(true)
    onBusyChange?.(true)

    const next = [...images]
    try {
      const fileArray = Array.from(files)
      
      for (const file of fileArray) {
        if (!canAddMoreImages(next.length)) {
          setError(`เพิ่มได้แค่ ${fileArray.indexOf(file)} รูป — เกินขีดจำกัด 20 รูป`)
          break
        }
        
        const dataUrl = await processImageFile(file)
        next.push({
          id: crypto.randomUUID(),
          caption: file.name.replace(/\.[^.]+$/, ''),
          imageUrl: dataUrl,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ')
    } finally {
      // Keep every image that did upload, even if a later file in the batch failed
      if (next.length > images.length) onChange(next)
      setLoading(false)
      onBusyChange?.(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const updateCaption = (id: string, caption: string) => {
    onChange(images.map((img) => (img.id === id ? { ...img, caption } : img)))
  }

  const removeImage = (id: string) => {
    // Only drop it from the case. The stored file is left alone: the edit may still be
    // cancelled, and deleting it now would break the saved case (and other devices).
    onChange(images.filter((img) => img.id !== id))
  }

  return (
    <div className="anatomy-upload">
      <div className="anatomy-upload__toolbar">
        <button
          type="button"
          className="btn-upload"
          disabled={loading || !canAddMoreImages(images.length)}
          onClick={() => inputRef.current?.click()}
        >
          <Icon name={loading ? 'sync' : 'camera'} size={18} className={loading ? 'icon--spin' : undefined} />
          {loading ? 'กำลังอัปโหลด...' : label}
        </button>
        <span className="anatomy-upload__hint">
          JPG, PNG, WebP, GIF · ลดขนาดไฟล์โดยคงความละเอียดสูง
          {images.length > 0 && ` · ${images.length}/20 รูป`}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {error && <p className="anatomy-upload__error">{error}</p>}

      {images.length > 0 && (
        <ul className="anatomy-upload__list">
          {images.map((img) => (
            <li key={img.id} className="anatomy-upload__item">
              <CloudImg src={img.imageUrl} alt={img.caption || 'รูป'} />
              <input
                type="text"
                value={img.caption}
                onChange={(e) => updateCaption(img.id, e.target.value)}
                placeholder="คำอธิบายรูป"
              />
              <button type="button" className="btn-remove-image" onClick={() => removeImage(img.id)}>
                ลบรูป
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
