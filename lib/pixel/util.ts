// 纯数值 / 工具函数:忠实移植自 Rust 端 `src/algorithms/util.rs` 以及散落在各模块的小工具。
// 关键:Rust 的 `f32::round()` 是「四舍五入、.5 远离零」,JS 的 `Math.round` 在负数 .5 上行为不同,
// 因此统一用 `roundTiesAwayFromZero`;`as u8` 是「截断向零取整」,用 `truncU8`。

export type Rect = { x: number; y: number; w: number; h: number }

/** Rust `f32::round()` 语义:四舍五入,.5 远离零。 */
export function roundTiesAwayFromZero(x: number): number {
  return x >= 0 ? Math.floor(x + 0.5) : Math.ceil(x - 0.5)
}

/** Rust `value.round().clamp(0,255) as u8`:先四舍五入,再夹取 [0,255]。 */
export function roundClampU8(x: number): number {
  const r = roundTiesAwayFromZero(x)
  return r < 0 ? 0 : r > 255 ? 255 : r
}

/** Rust `value.clamp(0,255) as u8`:夹取后 `as u8` 截断(向零取整)。用于灰度等不四舍五入的场景。 */
export function truncU8(x: number): number {
  const c = x < 0 ? 0 : x > 255 ? 255 : x
  return Math.trunc(c)
}

export function rgbToU32(r: number, g: number, b: number): number {
  // 与 Rust `rgb_to_u32` 一致:0x00RRGGBB,作为 Map 数字键使用。
  return ((r << 16) | (g << 8) | b) >>> 0
}

export function gcd(a: number, b: number): number {
  while (b !== 0) {
    const t = b
    b = a % b
    a = t
  }
  return a
}

/** Rust `median_u8`:基于 256 桶直方图取中位数(第 len/2 个,向上取的那一侧)。 */
export function medianU8(values: ArrayLike<number> & { length: number }): number {
  if (values.length === 0) return 0
  const hist = new Uint32Array(256)
  for (let i = 0; i < values.length; i++) hist[values[i]]++
  const target = Math.floor(values.length / 2)
  let acc = 0
  for (let i = 0; i < 256; i++) {
    acc += hist[i]
    if (acc > target) return i
  }
  return 255
}

/** Rust `mode_i32`:出现次数最多的值(并列时保留先达到峰值的那个,遍历顺序敏感)。 */
export function modeI32(values: number[]): number | null {
  if (values.length === 0) return null
  const counts = new Map<number, number>()
  let best = values[0]
  let bestCount = 0
  for (const v of values) {
    const c = (counts.get(v) ?? 0) + 1
    counts.set(v, c)
    if (c > bestCount) {
      best = v
      bestCount = c
    }
  }
  return best
}

/** Rust `mode_u32`,语义同 `mode_i32`。 */
export function modeU32(values: number[]): number | null {
  return modeI32(values)
}

/** Rust `mean_stddev_u8`:在灰度图的矩形区域上求均值与标准差(f64 精度)。 */
export function meanStddevU8(
  gray: Uint8Array,
  width: number,
  rect: Rect,
): [number, number] {
  let sum = 0
  let sumSq = 0
  const n = rect.w * rect.h
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    const row = y * width
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const v = gray[row + x]
      sum += v
      sumSq += v * v
    }
  }
  const denom = Math.max(n, 1)
  const mean = sum / denom
  const variance = Math.max(sumSq / denom - mean * mean, 0)
  return [mean, Math.sqrt(variance)]
}

/**
 * Rust `sobel_profiles`:对矩形区域做 Sobel,累积每列/每行的梯度绝对值。
 * 返回 [profileX(长度 rect.w), profileY(长度 rect.h)]。
 */
export function sobelProfiles(
  gray: Uint8Array,
  width: number,
  _height: number,
  rect: Rect,
): [Float32Array, Float32Array] {
  const profileX = new Float32Array(rect.w)
  const profileY = new Float32Array(rect.h)

  if (rect.w < 3 || rect.h < 3) return [profileX, profileY]

  const xStart = rect.x + 1
  const xEnd = rect.x + rect.w - 1
  const yStart = rect.y + 1
  const yEnd = rect.y + rect.h - 1

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const tl = gray[(y - 1) * width + (x - 1)]
      const tc = gray[(y - 1) * width + x]
      const tr = gray[(y - 1) * width + (x + 1)]
      const ml = gray[y * width + (x - 1)]
      const mr = gray[y * width + (x + 1)]
      const bl = gray[(y + 1) * width + (x - 1)]
      const bc = gray[(y + 1) * width + x]
      const br = gray[(y + 1) * width + (x + 1)]

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br

      profileX[x - rect.x] += Math.abs(gx)
      profileY[y - rect.y] += Math.abs(gy)
    }
  }

  return [profileX, profileY]
}

/** Rust `parse_hex_palette`:逗号分隔的 #RRGGBB 列表 → [[r,g,b], ...]。失败抛错。 */
export function parseHexPalette(input: string): [number, number, number][] {
  const out: [number, number, number][] = []
  for (const tokenRaw of input.split(',')) {
    const token = tokenRaw.trim()
    if (token.length === 0) continue
    const c = token.replace(/^#+/, '')
    if (c.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(c)) {
      throw new Error(`invalid palette color: ${token}`)
    }
    out.push([
      parseInt(c.slice(0, 2), 16),
      parseInt(c.slice(2, 4), 16),
      parseInt(c.slice(4, 6), 16),
    ])
  }
  if (out.length === 0) throw new Error('fixedPalette is empty')
  return out
}

/** 与 Rust `format!("#{:06X}", key)` 一致:6 位大写十六进制。 */
export function hexFromKey(key: number): string {
  return '#' + (key & 0x00ffffff).toString(16).toUpperCase().padStart(6, '0')
}
