// RgbaImage:移植自 Rust `src/algorithms/util.rs` 的同名结构体及其方法。
// data 为 RGBA 连续字节(length = width*height*4)。
// decode/encodePng 依赖浏览器 Canvas,放在 codec.ts;这里只放纯计算方法(含确定性的 resize)。
import { hexFromKey, rgbToU32, roundTiesAwayFromZero } from './util'

export class RgbaImage {
  width: number
  height: number
  data: Uint8Array

  constructor(width: number, height: number, data: Uint8Array) {
    this.width = width
    this.height = height
    this.data = data
  }

  clone(): RgbaImage {
    return new RgbaImage(this.width, this.height, this.data.slice())
  }

  idx(x: number, y: number): number {
    return (y * this.width + x) * 4
  }

  setRgba(x: number, y: number, rgba: [number, number, number, number]): void {
    const i = this.idx(x, y)
    this.data[i] = rgba[0]
    this.data[i + 1] = rgba[1]
    this.data[i + 2] = rgba[2]
    this.data[i + 3] = rgba[3]
  }

  crop(x: number, y: number, w: number, h: number): RgbaImage {
    if (x + w > this.width || y + h > this.height) {
      throw new Error('crop bounds out of range')
    }
    const out = new Uint8Array(w * h * 4)
    for (let row = 0; row < h; row++) {
      const srcStart = ((y + row) * this.width + x) * 4
      const dstStart = row * w * 4
      out.set(this.data.subarray(srcStart, srcStart + w * 4), dstStart)
    }
    return new RgbaImage(w, h, out)
  }

  /** Rust `to_grayscale`:Rec.601 加权,`as u8` 截断(不四舍五入)。 */
  toGrayscale(): Uint8Array {
    const n = this.width * this.height
    const gray = new Uint8Array(n)
    const d = this.data
    for (let i = 0; i < n; i++) {
      const p = i * 4
      const y = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]
      const c = y < 0 ? 0 : y > 255 ? 255 : y
      gray[i] = Math.trunc(c)
    }
    return gray
  }

  countUniqueColors(alphaCutoff: number): number {
    const set = new Set<number>()
    const d = this.data
    const n = this.width * this.height
    for (let i = 0; i < n; i++) {
      const p = i * 4
      if (d[p + 3] < alphaCutoff) continue
      set.add(((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]) >>> 0)
    }
    return set.size
  }

  /** Rust `palette_hex`:按出现次数降序的去重颜色十六进制列表。 */
  paletteHex(alphaCutoff: number): string[] {
    const counts = new Map<number, number>()
    const d = this.data
    const n = this.width * this.height
    for (let i = 0; i < n; i++) {
      const p = i * 4
      if (d[p + 3] < alphaCutoff) continue
      const key = ((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]) >>> 0
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const items = [...counts.entries()]
    items.sort((a, b) => b[1] - a[1])
    return items.map(([k]) => hexFromKey(k))
  }

  /**
   * 确定性的 Triangle(线性)滤波缩放,移植自 `image` crate 的 `imageops::resize`。
   * 两通道可分离:先水平采样(中间结果落回 u8 缓冲),再垂直采样。
   * 替代 Canvas 缩放以避免不同浏览器结果不一致。
   */
  resize(newWidth: number, newHeight: number): RgbaImage {
    const horizontal = sampleAxis(
      this.data,
      this.width,
      this.height,
      newWidth,
      true,
    )
    const final = sampleAxis(horizontal, newWidth, this.height, newHeight, false)
    return new RgbaImage(newWidth, newHeight, final)
  }
}

// Triangle 核函数,support = 1.0(与 image crate 一致)。
function triangleKernel(x: number): number {
  const a = Math.abs(x)
  return a < 1.0 ? 1.0 - a : 0.0
}

/**
 * 单轴重采样。horizontal=true 时改变宽度(高度不变);false 时改变高度。
 * src 为 RGBA u8 缓冲,尺寸 srcMain×fixed(horizontal 时 main=宽);输出同样为 u8。
 */
function sampleAxis(
  src: Uint8Array,
  srcWidth: number,
  srcHeight: number,
  newMain: number,
  horizontal: boolean,
): Uint8Array {
  const srcMain = horizontal ? srcWidth : srcHeight
  const fixed = horizontal ? srcHeight : srcWidth
  const SUPPORT = 1.0

  const ratio = srcMain / newMain
  const sratio = ratio < 1.0 ? 1.0 : ratio
  const srcSupport = SUPPORT * sratio

  const outWidth = horizontal ? newMain : srcWidth
  const out = new Uint8Array(
    (horizontal ? newMain : srcWidth) * (horizontal ? srcHeight : newMain) * 4,
  )

  for (let outPos = 0; outPos < newMain; outPos++) {
    const inputCenter = (outPos + 0.5) * ratio

    let left = Math.floor(inputCenter - srcSupport)
    if (left < 0) left = 0
    else if (left > srcMain - 1) left = srcMain - 1

    let right = Math.ceil(inputCenter + srcSupport)
    if (right < left + 1) right = left + 1
    else if (right > srcMain) right = srcMain

    const ws: number[] = []
    let sum = 0
    for (let i = left; i < right; i++) {
      const w = triangleKernel((i + 0.5 - inputCenter) / sratio)
      ws.push(w)
      sum += w
    }
    for (let i = 0; i < ws.length; i++) ws[i] /= sum

    for (let f = 0; f < fixed; f++) {
      let t0 = 0
      let t1 = 0
      let t2 = 0
      let t3 = 0
      for (let i = 0; i < ws.length; i++) {
        const mainIdx = left + i
        // src 中像素 (main, fixed) 的线性下标
        const sx = horizontal ? mainIdx : f
        const sy = horizontal ? f : mainIdx
        const p = (sy * srcWidth + sx) * 4
        const w = ws[i]
        t0 += src[p] * w
        t1 += src[p + 1] * w
        t2 += src[p + 2] * w
        t3 += src[p + 3] * w
      }
      const ox = horizontal ? outPos : f
      const oy = horizontal ? f : outPos
      const dp = (oy * outWidth + ox) * 4
      out[dp] = clampRoundU8(t0)
      out[dp + 1] = clampRoundU8(t1)
      out[dp + 2] = clampRoundU8(t2)
      out[dp + 3] = clampRoundU8(t3)
    }
  }
  return out
}

// image crate 在重采样后:夹取到 [0,255] 再四舍五入(.5 远离零)。
function clampRoundU8(x: number): number {
  const c = x < 0 ? 0 : x > 255 ? 255 : x
  return roundTiesAwayFromZero(c)
}
