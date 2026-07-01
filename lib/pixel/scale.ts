// 移植自 Rust `src/algorithms/scale.rs`:像素块尺度检测(runs / edge / auto)。
import { RgbaImage } from './image'
import {
  gcd,
  meanStddevU8,
  modeI32,
  Rect,
  roundTiesAwayFromZero,
  sobelProfiles,
} from './util'

export type DetectMethod = 'auto' | 'runs' | 'edge'
export type EdgeDetectMethod = 'tiled' | 'legacy'

function pushRun(runs: number[], run: number): void {
  if (run > 1) runs.push(run)
}

/** 基于游程长度的尺度检测:横纵向收集等色游程,取其最大公约数。 */
export function runsBasedDetect(image: RgbaImage): number {
  const runs: number[] = []
  const d = image.data

  for (let y = 0; y < image.height; y++) {
    let run = 0
    let pr = 0
    let pg = 0
    let pb = 0
    for (let x = 0; x < image.width; x++) {
      const p = image.idx(x, y)
      if (d[p + 3] <= 128) {
        pushRun(runs, run)
        run = 0
        continue
      }
      const r = d[p]
      const g = d[p + 1]
      const b = d[p + 2]
      if (run === 0) {
        run = 1
        pr = r
        pg = g
        pb = b
        continue
      }
      if (r === pr && g === pg && b === pb) {
        run += 1
      } else {
        pushRun(runs, run)
        run = 1
        pr = r
        pg = g
        pb = b
      }
    }
    pushRun(runs, run)
  }

  for (let x = 0; x < image.width; x++) {
    let run = 0
    let pr = 0
    let pg = 0
    let pb = 0
    for (let y = 0; y < image.height; y++) {
      const p = image.idx(x, y)
      if (d[p + 3] <= 128) {
        pushRun(runs, run)
        run = 0
        continue
      }
      const r = d[p]
      const g = d[p + 1]
      const b = d[p + 2]
      if (run === 0) {
        run = 1
        pr = r
        pg = g
        pb = b
        continue
      }
      if (r === pr && g === pg && b === pb) {
        run += 1
      } else {
        pushRun(runs, run)
        run = 1
        pr = r
        pg = g
        pb = b
      }
    }
    pushRun(runs, run)
  }

  if (runs.length < 10) return 1

  let g = runs[0]
  for (let i = 1; i < runs.length; i++) {
    g = gcd(g, runs[i])
    if (g <= 1) return 1
  }
  return Math.max(g, 1)
}

export function edgeAwareDetect(
  image: RgbaImage,
  edgeMethod: EdgeDetectMethod,
): number {
  if (image.width * image.height > 8_000_000) return runsBasedDetect(image)

  const gray = image.toGrayscale()
  if (edgeMethod === 'legacy') {
    return singleRegionEdgeDetect(gray, image.width, image.height)
  }
  const tiled = tiledEdgeDetect(gray, image.width, image.height)
  return tiled ?? singleRegionEdgeDetect(gray, image.width, image.height)
}

export function detectScale(
  image: RgbaImage,
  detectMethod: DetectMethod,
  edgeMethod: EdgeDetectMethod,
): number {
  switch (detectMethod) {
    case 'runs':
      return runsBasedDetect(image)
    case 'edge':
      return edgeAwareDetect(image, edgeMethod)
    case 'auto': {
      const runs = runsBasedDetect(image)
      return runs > 1 ? runs : edgeAwareDetect(image, edgeMethod)
    }
  }
}

function tiledEdgeDetect(
  gray: Uint8Array,
  width: number,
  height: number,
): number | null {
  const TILE_COUNT = 3
  const tileW = Math.trunc(width / TILE_COUNT)
  const tileH = Math.trunc(height / TILE_COUNT)
  if (tileW < 50 || tileH < 50) return null

  const overlapW = roundTiesAwayFromZero(tileW * 0.25)
  const overlapH = roundTiesAwayFromZero(tileH * 0.25)

  const estimates: number[] = []

  for (let ty = 0; ty < TILE_COUNT; ty++) {
    for (let tx = 0; tx < TILE_COUNT; tx++) {
      const baseX = tx * tileW
      const baseY = ty * tileH
      const roiX = Math.max(0, baseX - overlapW)
      const roiY = Math.max(0, baseY - overlapH)
      const roiW = Math.min(tileW + 2 * overlapW, Math.max(0, width - roiX))
      const roiH = Math.min(tileH + 2 * overlapH, Math.max(0, height - roiY))

      if (roiW < 3 || roiH < 3) continue

      const rect: Rect = { x: roiX, y: roiY, w: roiW, h: roiH }

      const [, stddev] = meanStddevU8(gray, width, rect)
      if (stddev < 5.0) continue

      const [hProfile, vProfile] = sobelProfiles(gray, width, height, rect)
      const hScale = detectScaleSignal(hProfile)
      const vScale = detectScaleSignal(vProfile)

      if (hScale > 1) estimates.push(hScale)
      if (vScale > 1) estimates.push(vScale)
    }
  }

  const m = modeI32(estimates)
  return m === null ? null : Math.max(m, 1)
}

function singleRegionEdgeDetect(
  gray: Uint8Array,
  width: number,
  height: number,
): number {
  const mx = Math.trunc(width * 0.125)
  const my = Math.trunc(height * 0.125)
  const rw = Math.min(Math.max(Math.trunc(width * 0.75), 3), Math.max(0, width - mx))
  const rh = Math.min(
    Math.max(Math.trunc(height * 0.75), 3),
    Math.max(0, height - my),
  )

  const rect: Rect = { x: mx, y: my, w: rw, h: rh }
  const [hProfile, vProfile] = sobelProfiles(gray, width, height, rect)
  const h = detectScaleSignal(hProfile)
  const v = detectScaleSignal(vProfile)

  if (h > 1 && v > 1 && Math.abs(h - v) <= 2) {
    return Math.max(roundTiesAwayFromZero((h + v) / 2.0), 1)
  }
  return Math.max(h, v, 1)
}

/** 从梯度剖面里找周期性峰值,推断像素块尺度。 */
export function detectScaleSignal(signal: ArrayLike<number>): number {
  if (signal.length < 8) return 1

  const n = signal.length
  let sum = 0
  for (let i = 0; i < n; i++) sum += signal[i]
  const mean = sum / n
  let varSum = 0
  for (let i = 0; i < n; i++) {
    const dd = signal[i] - mean
    varSum += dd * dd
  }
  const std = Math.sqrt(varSum / n)
  const threshold = mean + 1.5 * std

  const peaks: number[] = []
  for (let i = 1; i < n - 1; i++) {
    const v = signal[i]
    if (v <= threshold || v <= signal[i - 1] || v <= signal[i + 1]) continue
    if (peaks.length > 0) {
      const last = peaks[peaks.length - 1]
      if (i - last <= 2) {
        if (signal[last] < v) {
          peaks.pop()
          peaks.push(i)
        }
        continue
      }
    }
    peaks.push(i)
  }

  if (peaks.length <= 2) return 1

  const spacings: number[] = []
  for (let i = 0; i + 1 < peaks.length; i++) {
    spacings.push(peaks[i + 1] - peaks[i])
  }
  if (spacings.length === 0) return 1

  const sorted = spacings.slice().sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  let consistent = 0
  for (const s of spacings) {
    if (Math.abs(s - median) <= 2.0) consistent++
  }

  if (consistent / spacings.length >= 0.7) {
    return Math.max(roundTiesAwayFromZero(median), 1)
  }

  return Math.max(modeI32(spacings) ?? 1, 1)
}
