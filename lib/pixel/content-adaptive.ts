// 移植自 Rust `src/algorithms/content_adaptive.rs`:基于高斯核的内容自适应降采样
// (Kopf et al. 风格),在 Lab 空间迭代更新核的位置/方差/颜色。
import { RgbaImage } from './image'
import { labToRgb, rgbToLab } from './lab'

type Kernel = {
  muX: number
  muY: number
  sigmaX2: number
  sigmaY2: number
  lab: [number, number, number]
}

export function contentAdaptiveDownscale(
  image: RgbaImage,
  outWIn: number,
  outHIn: number,
): RgbaImage {
  const outW = Math.max(outWIn, 1)
  const outH = Math.max(outHIn, 1)

  const rx = image.width / outW
  const ry = image.height / outH
  const rAvg = (rx + ry) * 0.5

  const inputLabs = rgbToLabArray(image)
  let alphaResized: RgbaImage
  try {
    alphaResized = image.resize(outW, outH)
  } catch {
    alphaResized = image.clone()
  }

  let kernels: Kernel[] = new Array(outW * outH)
  let k = 0
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      kernels[k++] = {
        muX: (x + 0.5) * rx,
        muY: (y + 0.5) * ry,
        sigmaX2: Math.max((rx * rx) / 9.0, 0.5),
        sigmaY2: Math.max((ry * ry) / 9.0, 0.5),
        lab: [50.0, 0.0, 0.0],
      }
    }
  }

  for (let iter = 0; iter < 5; iter++) {
    kernels = kernels.map((kern) =>
      updateKernel(kern, image, inputLabs, rx, ry, rAvg),
    )
  }

  const out = new Uint8Array(outW * outH * 4)
  for (let i = 0; i < kernels.length; i++) {
    const rgb = labToRgb(kernels[i].lab[0], kernels[i].lab[1], kernels[i].lab[2])
    const p = i * 4
    out[p] = rgb[0]
    out[p + 1] = rgb[1]
    out[p + 2] = rgb[2]
    out[p + 3] = alphaResized.data[p + 3]
  }

  return new RgbaImage(outW, outH, out)
}

function updateKernel(
  kernel: Kernel,
  image: RgbaImage,
  inputLabs: Float32Array,
  rx: number,
  ry: number,
  rAvg: number,
): Kernel {
  let sumW = 0
  let sumX = 0
  let sumY = 0
  let sumL = 0
  let sumA = 0
  let sumB = 0

  const x0 = Math.max(Math.floor(kernel.muX - 2.0 * rx), 0)
  const y0 = Math.max(Math.floor(kernel.muY - 2.0 * ry), 0)
  const x1 = Math.min(Math.ceil(kernel.muX + 2.0 * rx), image.width - 1)
  const y1 = Math.min(Math.ceil(kernel.muY + 2.0 * ry), image.height - 1)
  const d = image.data

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = image.idx(x, y)
      const alphaW = d[p + 3] / 255.0
      if (alphaW < 0.01) continue
      const dx = x - kernel.muX
      const dy = y - kernel.muY
      const exponent = (dx * dx) / kernel.sigmaX2 + (dy * dy) / kernel.sigmaY2
      const w = Math.exp(-0.5 * exponent) * alphaW

      sumW += w
      sumX += x * w
      sumY += y * w

      const li = (y * image.width + x) * 3
      sumL += inputLabs[li] * w
      sumA += inputLabs[li + 1] * w
      sumB += inputLabs[li + 2] * w
    }
  }

  if (sumW <= 1e-6) return kernel

  const newMuX = sumX / sumW
  const newMuY = sumY / sumW
  const newLab: [number, number, number] = [sumL / sumW, sumA / sumW, sumB / sumW]

  let varX = 0
  let varY = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = image.idx(x, y)
      const alphaW = d[p + 3] / 255.0
      if (alphaW < 0.01) continue
      const dx = x - newMuX
      const dy = y - newMuY
      const exponent = (dx * dx) / kernel.sigmaX2 + (dy * dy) / kernel.sigmaY2
      const w = Math.exp(-0.5 * exponent) * alphaW
      varX += w * dx * dx
      varY += w * dy * dy
    }
  }

  const minSv = 0.5
  const maxSv = Math.max(0.5 * rAvg, 1.0)

  return {
    muX: newMuX,
    muY: newMuY,
    sigmaX2: clamp(varX / sumW, minSv, maxSv),
    sigmaY2: clamp(varY / sumW, minSv, maxSv),
    lab: newLab,
  }
}

// 每像素 Lab,扁平存为 [L,a,b, L,a,b, ...](长度 width*height*3)。
function rgbToLabArray(image: RgbaImage): Float32Array {
  const n = image.width * image.height
  const out = new Float32Array(n * 3)
  const d = image.data
  for (let i = 0; i < n; i++) {
    const p = i * 4
    const lab = rgbToLab(d[p], d[p + 1], d[p + 2])
    const o = i * 3
    out[o] = lab[0]
    out[o + 1] = lab[1]
    out[o + 2] = lab[2]
  }
  return out
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
