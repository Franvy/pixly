// 移植自 Rust `src/algorithms/crop.rs`:把图像对齐到检测出的像素网格。
import { RgbaImage } from './image'
import { Rect, sobelProfiles } from './util'

export type CropOffset = { x: number; y: number }

export function findOptimalCrop(
  gray: Uint8Array,
  width: number,
  height: number,
  scale: number,
): CropOffset {
  const s = Math.max(scale, 1)
  if (s <= 1 || width < 3 || height < 3) return { x: 0, y: 0 }

  const rect: Rect = { x: 0, y: 0, w: width, h: height }
  const [profileX, profileY] = sobelProfiles(gray, width, height, rect)

  return { x: bestOffset(profileX, s), y: bestOffset(profileY, s) }
}

export function snapCropImage(
  image: RgbaImage,
  scale: number,
  offset: CropOffset,
): RgbaImage | null {
  const s = scale
  if (s <= 1) return image.clone()

  const newW = Math.trunc(Math.max(0, image.width - offset.x) / s) * s
  const newH = Math.trunc(Math.max(0, image.height - offset.y) / s) * s

  if (newW < s || newH < s) return null

  try {
    return image.crop(offset.x, offset.y, newW, newH)
  } catch {
    return null
  }
}

function bestOffset(profile: Float32Array, step: number): number {
  if (step === 0) return 0

  let bestOff = 0
  let bestScore = -Infinity
  for (let offset = 0; offset < step; offset++) {
    let score = 0
    for (let i = offset; i < profile.length; i += step) {
      score += profile[i]
    }
    if (score > bestScore) {
      bestScore = score
      bestOff = offset
    }
  }
  return bestOff
}
