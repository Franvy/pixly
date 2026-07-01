// 移植自 Rust `src/algorithms/alpha.rs`
import { RgbaImage } from './image'

/** 透明度二值化:>= 阈值 → 不透明;否则清零 RGBA,避免隐藏的 RGB 噪声污染尺度/裁剪检测。 */
export function alphaBinarization(image: RgbaImage, threshold: number): void {
  const d = image.data
  const pixels = image.width * image.height
  for (let i = 0; i < pixels; i++) {
    const p = i * 4
    if (d[p + 3] >= threshold) {
      d[p + 3] = 255
    } else {
      d[p] = 0
      d[p + 1] = 0
      d[p + 2] = 0
      d[p + 3] = 0
    }
  }
}

/** 缩放后收尾:低于阈值的像素清零,否则 alpha 拉满为 255。 */
export function finalizePixels(image: RgbaImage, threshold: number): void {
  const d = image.data
  const pixels = image.width * image.height
  for (let i = 0; i < pixels; i++) {
    const p = i * 4
    if (d[p + 3] < threshold) {
      d[p] = 0
      d[p + 1] = 0
      d[p + 2] = 0
      d[p + 3] = 0
    } else {
      d[p + 3] = 255
    }
  }
}
