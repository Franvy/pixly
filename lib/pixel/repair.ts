// 客户端图像修复入口:替代原先 POST /api/repair 的网络调用。
// 解码 → 处理(忠实移植自 Rust 流水线)→ 编码 PNG,并返回与原 x-pixel-* 头等价的元信息。
import { decodeImageFile, encodePngBlob } from './codec'
import { DownscaleMethod } from './downscale'
import {
  DEFAULT_LIMITS,
  PipelineLimits,
  ProcessOptions,
  processImage,
} from './pipeline'
import { DetectMethod, EdgeDetectMethod } from './scale'
import { parseHexPalette } from './util'
import type { RepairOptions } from '../types'

export interface RepairResult {
  blob: Blob
  size: string
  scale: string
  colors: string
  ms: string
}

/** 把前端 RepairOptions 映射为流水线的 ProcessOptions(对齐 Rust `apply_option_field` 的校验/夹取)。 */
function toProcessOptions(o: RepairOptions): ProcessOptions {
  const fixed = o.fixedPalette.trim()
  return {
    maxColors: clamp(Math.trunc(o.maxColors), 2, 256),
    autoColorCount: o.autoColorCount,
    manualScale: o.manualScale > 0 ? Math.trunc(o.manualScale) : null,
    detectMethod: o.detectMethod as DetectMethod,
    edgeDetectMethod: o.edgeDetectMethod as EdgeDetectMethod,
    downscaleMethod: o.downscaleMethod as DownscaleMethod,
    domMeanThreshold: clamp(o.domMeanThreshold, 0, 1),
    cleanupMorph: o.cleanupMorph,
    cleanupJaggy: o.cleanupJaggy,
    fixedPalette: fixed ? parseHexPalette(fixed) : null,
    // 表单总会发送 alphaThreshold;Rust 中 >255 截到 255,否则按 u8 取值。
    alphaThreshold: o.alphaThreshold > 255 ? 255 : Math.trunc(o.alphaThreshold),
    snapGrid: o.snapGrid,
  }
}

export async function repairImage(
  file: Blob,
  options: RepairOptions,
  limits: PipelineLimits = DEFAULT_LIMITS,
): Promise<RepairResult> {
  const started = performance.now()

  const decoded = await decodeImageFile(file)
  const { image, manifest } = processImage(decoded, toProcessOptions(options), limits)
  const blob = await encodePngBlob(image)

  const ms = Math.round(performance.now() - started)

  return {
    blob,
    size: `${manifest.outputWidth}x${manifest.outputHeight}`,
    scale: String(manifest.detectedScale),
    colors: String(manifest.finalColorCount),
    ms: String(ms),
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
