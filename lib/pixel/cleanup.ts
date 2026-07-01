// 移植自 Rust `src/algorithms/cleanup.rs`:形态学开闭运算清理 + 去毛刺。
import { RgbaImage } from './image'

/** 形态学清理:对 alpha 掩码做开运算(腐蚀→膨胀)再闭运算(膨胀→腐蚀),回填颜色。 */
export function morphologicalCleanup(image: RgbaImage): void {
  const w = image.width
  const h = image.height
  const original = image.clone()
  const od = original.data
  const d = image.data

  const mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = image.idx(x, y)
      mask[y * w + x] = d[p + 3] > 128 ? 1 : 0
    }
  }

  const opened = dilate(erode(mask, w, h), w, h)
  const closed = erode(dilate(opened, w, h), w, h)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const keep = closed[y * w + x] === 1
      const p = image.idx(x, y)
      if (keep) {
        if (od[p + 3] > 128) {
          d[p] = od[p]
          d[p + 1] = od[p + 1]
          d[p + 2] = od[p + 2]
          d[p + 3] = 255
        } else {
          const fill = sampleNeighborColor(original, x, y) ?? [0, 0, 0]
          d[p] = fill[0]
          d[p + 1] = fill[1]
          d[p + 2] = fill[2]
          d[p + 3] = 255
        }
      } else {
        d[p] = 0
        d[p + 1] = 0
        d[p + 2] = 0
        d[p + 3] = 0
      }
    }
  }
}

/** 去毛刺:孤立的、仅靠一个对角邻居相连的不透明像素清零。 */
export function jaggyCleaner(image: RgbaImage): void {
  const w = image.width
  const h = image.height
  if (w < 3 || h < 3) return

  const src = image.data.slice()
  const d = image.data

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) * 4
      if (src[p + 3] === 0) continue

      const orth =
        (src[((y - 1) * w + x) * 4 + 3] > 0 ? 1 : 0) +
        (src[((y + 1) * w + x) * 4 + 3] > 0 ? 1 : 0) +
        (src[(y * w + (x - 1)) * 4 + 3] > 0 ? 1 : 0) +
        (src[(y * w + (x + 1)) * 4 + 3] > 0 ? 1 : 0)

      const diag =
        (src[((y - 1) * w + (x - 1)) * 4 + 3] > 0 ? 1 : 0) +
        (src[((y - 1) * w + (x + 1)) * 4 + 3] > 0 ? 1 : 0) +
        (src[((y + 1) * w + (x - 1)) * 4 + 3] > 0 ? 1 : 0) +
        (src[((y + 1) * w + (x + 1)) * 4 + 3] > 0 ? 1 : 0)

      if (orth === 0 && diag === 1) {
        d[p] = 0
        d[p + 1] = 0
        d[p + 2] = 0
        d[p + 3] = 0
      }
    }
  }
}

// 2x2 结构元腐蚀:窗口 [y..=min(y+1,h-1)] × [x..=min(x+1,w-1)] 全为 1 才保留。
function erode(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const yMax = Math.min(y + 1, h - 1)
    for (let x = 0; x < w; x++) {
      const xMax = Math.min(x + 1, w - 1)
      let keep = 1
      outer: for (let yy = y; yy <= yMax; yy++) {
        for (let xx = x; xx <= xMax; xx++) {
          if (mask[yy * w + xx] === 0) {
            keep = 0
            break outer
          }
        }
      }
      out[y * w + x] = keep
    }
  }
  return out
}

// 3x3 结构元膨胀:邻域内任意为 1 即置 1。
function dilate(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1)
    const y1 = Math.min(y + 1, h - 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 1)
      const x1 = Math.min(x + 1, w - 1)
      let hit = 0
      outer: for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          if (mask[yy * w + xx] === 1) {
            hit = 1
            break outer
          }
        }
      }
      out[y * w + x] = hit
    }
  }
  return out
}

function sampleNeighborColor(
  image: RgbaImage,
  x: number,
  y: number,
): [number, number, number] | null {
  const y0 = Math.max(0, y - 1)
  const y1 = Math.min(y + 1, image.height - 1)
  const x0 = Math.max(0, x - 1)
  const x1 = Math.min(x + 1, image.width - 1)
  const d = image.data

  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const p = image.idx(xx, yy)
      if (d[p + 3] > 128) return [d[p], d[p + 1], d[p + 2]]
    }
  }
  return null
}
