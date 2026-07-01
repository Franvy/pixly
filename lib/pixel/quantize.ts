// 移植自 Rust `src/algorithms/quantize.rs`:k-means 调色板量化 + 自动颜色数估计。
import { RgbaImage } from './image'
import {
  rgbToU32,
  roundClampU8,
  roundTiesAwayFromZero,
  truncU8,
} from './util'

type RGB = [number, number, number]

type Bin = { r: number; g: number; b: number; w: number }

/** 把图像量化到 maxColors 色;给定固定调色板时直接吸附,否则用 k-means 生成。 */
export function quantizeImage(
  image: RgbaImage,
  maxColors: number,
  fixedPalette: RGB[] | null,
): void {
  const k = clamp(maxColors, 2, 256)

  const palette = fixedPalette ? fixedPalette.map((c) => [...c] as RGB) : buildPaletteKmeans(image, k)
  if (palette.length === 0) return

  // 5-bit/通道 的 32^3 最近色查找表。
  const lut = new Uint8Array(32 * 32 * 32)
  for (let r = 0; r < 32; r++) {
    for (let g = 0; g < 32; g++) {
      for (let b = 0; b < 32; b++) {
        const rr = (r << 3) & 0xff
        const gg = (g << 3) & 0xff
        const bb = (b << 3) & 0xff
        const idx = (r << 10) | (g << 5) | b
        lut[idx] = nearestPaletteIndex([rr, gg, bb], palette)
      }
    }
  }

  const d = image.data
  const pixels = image.width * image.height
  for (let i = 0; i < pixels; i++) {
    const p = i * 4
    if (d[p + 3] < 128) continue
    const idx = ((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)
    const c = palette[lut[idx]]
    d[p] = c[0]
    d[p + 1] = c[1]
    d[p + 2] = c[2]
  }
}

/** 自动估计「合适的颜色数」:降采样→中值/高斯模糊→48 步量化后统计达阈值的色块数。 */
export function detectOptimalColorCount(
  image: RgbaImage,
  maxColors: number,
): number {
  let sample: RgbaImage
  if (image.width > 64) {
    const newH = Math.max(
      roundTiesAwayFromZero(image.height * (64.0 / image.width)),
      1,
    )
    try {
      sample = image.resize(64, newH)
    } catch {
      sample = image.clone()
    }
  } else {
    sample = image.clone()
  }

  const blurred = gaussianBlurRgb(medianBlurRgb(sample, 5))

  const counts = new Map<number, number>()
  let total = 0

  const pixels = blurred.width * blurred.height
  const bd = blurred.data
  for (let i = 0; i < pixels; i++) {
    const p = i * 4
    if (bd[p + 3] <= 200) continue
    const r = quant48(bd[p])
    const g = quant48(bd[p + 1])
    const b = quant48(bd[p + 2])
    const key = rgbToU32(r, g, b)
    counts.set(key, (counts.get(key) ?? 0) + 1)
    total += 1
  }

  if (total === 0) return clamp(maxColors, 2, 256)

  let minPixels = Math.trunc(total * 0.015)
  minPixels = Math.max(minPixels, 3)

  let estimate = 0
  for (const v of counts.values()) if (v >= minPixels) estimate++

  if (estimate > maxColors) {
    let strictMin = Math.trunc(total * 0.02)
    strictMin = Math.max(strictMin, 3)
    estimate = 0
    for (const v of counts.values()) if (v >= strictMin) estimate++
  }

  return clamp(estimate, 2, clamp(maxColors, 2, 256))
}

function buildPaletteKmeans(image: RgbaImage, maxColors: number): RGB[] {
  const bins = buildBins(image)
  if (bins.length === 0) return [[0, 0, 0]]

  if (bins.length <= maxColors) {
    const out: RGB[] = bins.map((b) => [
      roundTiesAwayFromZero(b.r) & 0xff,
      roundTiesAwayFromZero(b.g) & 0xff,
      roundTiesAwayFromZero(b.b) & 0xff,
    ])
    return sortDedupRgb(out)
  }

  const k = maxColors
  const centroids = initCentroids(bins, k)
  const assignment = new Array<number>(bins.length).fill(0)

  for (let iter = 0; iter < 8; iter++) {
    const sums: number[][] = Array.from({ length: k }, () => [0, 0, 0, 0])

    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i]
      const idx = nearestCentroid(bin, centroids)
      assignment[i] = idx
      sums[idx][0] += bin.r * bin.w
      sums[idx][1] += bin.g * bin.w
      sums[idx][2] += bin.b * bin.w
      sums[idx][3] += bin.w
    }

    for (let i = 0; i < k; i++) {
      if (sums[i][3] > 0) {
        centroids[i][0] = sums[i][0] / sums[i][3]
        centroids[i][1] = sums[i][1] / sums[i][3]
        centroids[i][2] = sums[i][2] / sums[i][3]
      }
    }
  }

  let palette: RGB[] = centroids.map((c) => [
    roundClampU8(c[0]),
    roundClampU8(c[1]),
    roundClampU8(c[2]),
  ])

  palette = sortDedupRgb(palette)
  if (palette.length > maxColors) palette = palette.slice(0, maxColors)
  return palette
}

function buildBins(image: RgbaImage): Bin[] {
  const hist = new Uint32Array(32 * 32 * 32)
  const d = image.data
  const pixels = image.width * image.height
  for (let i = 0; i < pixels; i++) {
    const p = i * 4
    if (d[p + 3] < 128) continue
    const idx = ((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3)
    hist[idx]++
  }

  const bins: Bin[] = []
  for (let idx = 0; idx < hist.length; idx++) {
    const w = hist[idx]
    if (w === 0) continue
    const r = ((idx >> 10) & 31) * 8 + 4
    const g = ((idx >> 5) & 31) * 8 + 4
    const b = (idx & 31) * 8 + 4
    bins.push({ r, g, b, w })
  }

  // 按权重降序(JS sort 稳定,与 Rust stable sort_by 一致)。
  bins.sort((a, b) => b.w - a.w)
  return bins
}

function initCentroids(bins: Bin[], k: number): number[][] {
  const centroids: number[][] = []
  centroids.push([bins[0].r, bins[0].g, bins[0].b])

  while (centroids.length < k) {
    let bestIdx = 0
    let bestScore = -1.0
    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i]
      let dMin = Infinity
      for (const c of centroids) {
        const dr = bin.r - c[0]
        const dg = bin.g - c[1]
        const db = bin.b - c[2]
        const dist = dr * dr + dg * dg + db * db
        if (dist < dMin) dMin = dist
      }
      const score = dMin * bin.w
      if (score > bestScore) {
        bestScore = score
        bestIdx = i
      }
    }
    centroids.push([bins[bestIdx].r, bins[bestIdx].g, bins[bestIdx].b])
  }

  return centroids
}

function nearestCentroid(bin: Bin, centroids: number[][]): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < centroids.length; i++) {
    const c = centroids[i]
    const dr = bin.r - c[0]
    const dg = bin.g - c[1]
    const db = bin.b - c[2]
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

function nearestPaletteIndex(color: RGB, palette: RGB[]): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < palette.length; i++) {
    const c = palette[i]
    const dr = color[0] - c[0]
    const dg = color[1] - c[1]
    const db = color[2] - c[2]
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

function quant48(v: number): number {
  return truncU8(roundTiesAwayFromZero(v / 48.0) * 48.0)
}

function medianBlurRgb(image: RgbaImage, kernel: number): RgbaImage {
  const out = image.clone()
  const radius = Math.trunc(kernel / 2)
  const d = image.data

  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const rs: number[] = []
      const gs: number[] = []
      const bs: number[] = []
      const as: number[] = []

      const y0 = Math.max(0, y - radius)
      const y1 = Math.min(y + radius, image.height - 1)
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(x + radius, image.width - 1)

      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const p = image.idx(xx, yy)
          rs.push(d[p])
          gs.push(d[p + 1])
          bs.push(d[p + 2])
          as.push(d[p + 3])
        }
      }
      rs.sort((a, b) => a - b)
      gs.sort((a, b) => a - b)
      bs.sort((a, b) => a - b)
      as.sort((a, b) => a - b)
      const mid = Math.trunc(rs.length / 2)
      out.setRgba(x, y, [rs[mid], gs[mid], bs[mid], as[mid]])
    }
  }
  return out
}

function gaussianBlurRgb(image: RgbaImage): RgbaImage {
  const kernel = [1.0, 4.0, 6.0, 4.0, 1.0]
  const norm = 16.0

  const tmp = image.clone()
  const out = image.clone()
  const id = image.data
  const td = tmp.data

  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const acc = [0, 0, 0, 0]
      for (let k = 0; k < kernel.length; k++) {
        const w = kernel[k]
        let xx = x + k - 2
        if (xx < 0) xx = 0
        else if (xx > image.width - 1) xx = image.width - 1
        const p = image.idx(xx, y)
        acc[0] += id[p] * w
        acc[1] += id[p + 1] * w
        acc[2] += id[p + 2] * w
        acc[3] += id[p + 3] * w
      }
      tmp.setRgba(x, y, [
        roundClampU8(acc[0] / norm),
        roundClampU8(acc[1] / norm),
        roundClampU8(acc[2] / norm),
        roundClampU8(acc[3] / norm),
      ])
    }
  }

  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const acc = [0, 0, 0, 0]
      for (let k = 0; k < kernel.length; k++) {
        const w = kernel[k]
        let yy = y + k - 2
        if (yy < 0) yy = 0
        else if (yy > image.height - 1) yy = image.height - 1
        const p = tmp.idx(x, yy)
        acc[0] += td[p] * w
        acc[1] += td[p + 1] * w
        acc[2] += td[p + 2] * w
        acc[3] += td[p + 3] * w
      }
      out.setRgba(x, y, [
        roundClampU8(acc[0] / norm),
        roundClampU8(acc[1] / norm),
        roundClampU8(acc[2] / norm),
        roundClampU8(acc[3] / norm),
      ])
    }
  }

  return out
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

// Rust `palette.sort_unstable(); palette.dedup();`:按 [r,g,b] 字典序排序并去重。
function sortDedupRgb(items: RGB[]): RGB[] {
  items.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
  const out: RGB[] = []
  for (const c of items) {
    const last = out[out.length - 1]
    if (!last || last[0] !== c[0] || last[1] !== c[1] || last[2] !== c[2]) {
      out.push(c)
    }
  }
  return out
}
