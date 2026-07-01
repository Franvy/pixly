// CIELAB 转换,常量与算法逐一对齐 Rust `lab` crate v0.11(D65、归一化 XYZ)。
import { roundTiesAwayFromZero } from './util'

const KAPPA = 24389.0 / 27.0
const EPSILON = 216.0 / 24389.0
const CBRT_EPSILON = 6.0 / 29.0
const S_0 = 0.003130668442500564
const E_0_255 = 3294.6 * S_0
const WHITE_X = 0.9504492182750991
const WHITE_Z = 1.0889166484304715

function rgbToXyzMap(c: number): number {
  if (c > E_0_255) {
    const A = 0.055 * 255.0
    const D = 1.055 * 255.0
    return Math.pow((c + A) / D, 2.4)
  }
  return c / (12.92 * 255.0)
}

function xyzToLabMap(c: number): number {
  return c > EPSILON ? Math.cbrt(c) : (KAPPA * c + 16.0) / 116.0
}

/** Lab::from_rgb([r,g,b]) → [L, a, b]。 */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const rr = rgbToXyzMap(r)
  const gg = rgbToXyzMap(g)
  const bb = rgbToXyzMap(b)

  const x = rr * 0.4124108464885388 + gg * 0.3575845678529519 + bb * 0.18045380393360833
  const y = rr * 0.21264934272065283 + gg * 0.7151691357059038 + bb * 0.07218152157344333
  const z = rr * 0.019331758429150258 + gg * 0.11919485595098397 + bb * 0.9503900340503373

  const fx = xyzToLabMap(x / WHITE_X)
  const fy = xyzToLabMap(y)
  const fz = xyzToLabMap(z / WHITE_Z)

  return [116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz)]
}

function xyzToRgbMap(c: number): number {
  const v = c > S_0 ? 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055 : 12.92 * c
  return Math.min(1.0, Math.max(0.0, v))
}

/** Lab.to_rgb() → [r,g,b](u8)。 */
export function labToRgb(l: number, a: number, b: number): [number, number, number] {
  const fy = (l + 16.0) / 116.0
  const fx = a / 500.0 + fy
  const fz = fy - b / 200.0

  const xr = fx > CBRT_EPSILON ? fx * fx * fx : (fx * 116.0 - 16.0) / KAPPA
  const yr = l > EPSILON * KAPPA ? fy * fy * fy : l / KAPPA
  const zr = fz > CBRT_EPSILON ? fz * fz * fz : (fz * 116.0 - 16.0) / KAPPA

  const x = xr * WHITE_X
  const y = yr
  const z = zr * WHITE_Z

  const r = x * 3.240812398895283 + y * -1.5373084456298136 + z * -0.4985865229069666
  const g = x * -0.9692430170086407 + y * 1.8759663029085742 + z * 0.04155503085668564
  const bb = x * 0.055638398436112804 + y * -0.20400746093241362 + z * 1.0571295702861434

  return [
    roundTiesAwayFromZero(xyzToRgbMap(r) * 255.0),
    roundTiesAwayFromZero(xyzToRgbMap(g) * 255.0),
    roundTiesAwayFromZero(xyzToRgbMap(bb) * 255.0),
  ]
}
