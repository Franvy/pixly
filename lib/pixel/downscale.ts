// 移植自 Rust `src/algorithms/downscale.rs`:按像素块降采样的多种策略。
import { RgbaImage } from './image'
import { medianU8, rgbToU32, roundClampU8 } from './util'

export type DownscaleMethod =
  | 'dominant'
  | 'median'
  | 'mode'
  | 'mean'
  | 'domMean'
  | 'nearest'
  | 'content-adaptive'

export function downscaleMethodFromStr(v: string): DownscaleMethod | null {
  switch (v) {
    case 'dominant':
      return 'dominant'
    case 'median':
      return 'median'
    case 'mode':
      return 'mode'
    case 'mean':
      return 'mean'
    case 'domMean':
    case 'dom-mean':
      return 'domMean'
    case 'nearest':
      return 'nearest'
    case 'content-adaptive':
      return 'content-adaptive'
    default:
      return null
  }
}

/** Rust `requires_post_quantize`:除 dominant 外都需要降采样后再量化。 */
export function requiresPostQuantize(method: DownscaleMethod): boolean {
  return method !== 'dominant'
}

/** 主色降采样:块内主色占比 >= 阈值取主色,否则取均值;alpha 取块内中位数二值化。 */
export function downscaleByDominantColor(
  image: RgbaImage,
  scaleIn: number,
  threshold: number,
): RgbaImage {
  const scale = Math.max(scaleIn, 1)
  const outW = Math.max(Math.trunc(image.width / scale), 1)
  const outH = Math.max(Math.trunc(image.height / scale), 1)
  const d = image.data
  const data = new Uint8Array(outW * outH * 4)

  for (let ty = 0; ty < outH; ty++) {
    for (let tx = 0; tx < outW; tx++) {
      const counts = new Map<number, number>()
      const alphaValues: number[] = []
      let total = 0
      let sumR = 0
      let sumG = 0
      let sumB = 0
      let dominant = 0
      let dominantCount = 0

      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const sx = tx * scale + x
          const sy = ty * scale + y
          const p = image.idx(sx, sy)
          const a = d[p + 3]
          alphaValues.push(a)
          if (a <= 128) continue
          const key = rgbToU32(d[p], d[p + 1], d[p + 2])
          const c = (counts.get(key) ?? 0) + 1
          counts.set(key, c)
          if (c > dominantCount) {
            dominantCount = c
            dominant = key
          }
          total += 1
          sumR += d[p]
          sumG += d[p + 1]
          sumB += d[p + 2]
        }
      }

      const outIdx = (ty * outW + tx) * 4
      if (total === 0) {
        // 已初始化为 0,等价于 [0,0,0,0]
        continue
      }

      if (dominantCount / total >= threshold) {
        data[outIdx] = (dominant >> 16) & 0xff
        data[outIdx + 1] = (dominant >> 8) & 0xff
        data[outIdx + 2] = dominant & 0xff
      } else {
        data[outIdx] = roundClampU8(sumR / total)
        data[outIdx + 1] = roundClampU8(sumG / total)
        data[outIdx + 2] = roundClampU8(sumB / total)
      }

      const aMed = medianU8(alphaValues)
      data[outIdx + 3] = aMed > 128 ? 255 : 0
    }
  }

  return new RgbaImage(outW, outH, data)
}

/** 通用块降采样:median / mode / mean / domMean / nearest。 */
export function downscaleBlock(
  image: RgbaImage,
  scaleIn: number,
  method: DownscaleMethod,
  threshold: number,
): RgbaImage {
  const scale = Math.max(scaleIn, 1)
  const outW = Math.max(Math.trunc(image.width / scale), 1)
  const outH = Math.max(Math.trunc(image.height / scale), 1)
  const d = image.data
  const data = new Uint8Array(outW * outH * 4)

  for (let ty = 0; ty < outH; ty++) {
    for (let tx = 0; tx < outW; tx++) {
      const rs: number[] = []
      const gs: number[] = []
      const bs: number[] = []
      const as: number[] = []

      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const sx = tx * scale + x
          const sy = ty * scale + y
          const p = image.idx(sx, sy)
          const a = d[p + 3]
          as.push(a)
          if (a <= 128) continue
          rs.push(d[p])
          gs.push(d[p + 1])
          bs.push(d[p + 2])
        }
      }

      const outIdx = (ty * outW + tx) * 4
      if (rs.length === 0) continue // 0,0,0,0

      let rgb: [number, number, number]
      switch (method) {
        case 'median':
          rgb = [medianSort(rs), medianSort(gs), medianSort(bs)]
          break
        case 'mode':
          rgb = [modeU8(rs), modeU8(gs), modeU8(bs)]
          break
        case 'mean':
          rgb = [meanU8(rs), meanU8(gs), meanU8(bs)]
          break
        case 'domMean':
          rgb = [
            dominantOrMean(rs, threshold),
            dominantOrMean(gs, threshold),
            dominantOrMean(bs, threshold),
          ]
          break
        case 'nearest':
          rgb = nearestBlockPixel(image, tx, ty, scale)
          break
        default:
          // dominant / content-adaptive 落到这个分支时取均值(与 Rust 对齐)
          rgb = [meanU8(rs), meanU8(gs), meanU8(bs)]
          break
      }

      data[outIdx] = rgb[0]
      data[outIdx + 1] = rgb[1]
      data[outIdx + 2] = rgb[2]
      const aMed = medianU8(as)
      data[outIdx + 3] = aMed > 128 ? 255 : 0
    }
  }

  return new RgbaImage(outW, outH, data)
}

function medianSort(values: number[]): number {
  const buf = values.slice().sort((a, b) => a - b)
  return buf[Math.trunc(buf.length / 2)]
}

function meanU8(values: number[]): number {
  let sum = 0
  for (const v of values) sum += v
  return roundClampU8(sum / values.length)
}

function modeU8(values: number[]): number {
  const hist = new Uint16Array(256)
  for (const v of values) hist[v]++
  let best = 0
  let bestCount = 0
  for (let i = 0; i < 256; i++) {
    if (hist[i] > bestCount) {
      bestCount = hist[i]
      best = i
    }
  }
  return best
}

function dominantOrMean(values: number[], threshold: number): number {
  const hist = new Uint16Array(256)
  for (const v of values) hist[v]++
  let best = 0
  let bestCount = 0
  for (let i = 0; i < 256; i++) {
    if (hist[i] > bestCount) {
      bestCount = hist[i]
      best = i
    }
  }
  if (bestCount / values.length >= threshold) return best
  return meanU8(values)
}

function nearestBlockPixel(
  image: RgbaImage,
  tx: number,
  ty: number,
  scale: number,
): [number, number, number] {
  let cx = tx * scale + Math.trunc(scale / 2)
  let cy = ty * scale + Math.trunc(scale / 2)
  cx = Math.min(cx, image.width - 1)
  cy = Math.min(cy, image.height - 1)
  const p = image.idx(cx, cy)
  return [image.data[p], image.data[p + 1], image.data[p + 2]]
}
