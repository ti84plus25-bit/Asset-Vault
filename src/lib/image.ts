import type { NewPhoto } from '../db/repo'

export const PHOTO_MAX = 1600
export const THUMB_MAX = 320

async function toJpeg(bitmap: ImageBitmap, max: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas niet beschikbaar')
  ctx.fillStyle = '#fff' // transparante PNG's krijgen een witte achtergrond
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality))
  if (!blob) throw new Error('Foto kon niet verkleind worden')
  return { blob, width, height }
}

/** Verkleint een camerafoto tot max. 1600 px (JPEG) plus een miniatuur van 320 px. */
export async function processPhoto(file: Blob): Promise<NewPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const main = await toJpeg(bitmap, PHOTO_MAX, 0.82)
    const thumb = await toJpeg(bitmap, THUMB_MAX, 0.75)
    return { blob: main.blob, thumb: thumb.blob, width: main.width, height: main.height }
  } finally {
    bitmap.close()
  }
}
