// 移植自 Rust `src/pipeline.rs`:图像修复主流程编排。
// 注意:解码/编码(依赖 Canvas)放在 codec.ts;这里只做纯像素处理,入参为已解码的 RgbaImage。
import { alphaBinarization, finalizePixels } from './alpha'
import { jaggyCleaner, morphologicalCleanup } from './cleanup'
import { contentAdaptiveDownscale } from './content-adaptive'
import { findOptimalCrop, snapCropImage } from './crop'
import {
  DownscaleMethod,
  downscaleBlock,
  downscaleByDominantColor,
  requiresPostQuantize,
} from './downscale'
import { RgbaImage } from './image'
import { detectOptimalColorCount, quantizeImage } from './quantize'
import { DetectMethod, EdgeDetectMethod, detectScale } from './scale'

type RGB = [number, number, number]

export interface ProcessOptions {
  maxColors: number
  autoColorCount: boolean
  manualScale: number | null
  detectMethod: DetectMethod
  edgeDetectMethod: EdgeDetectMethod
  downscaleMethod: DownscaleMethod
  domMeanThreshold: number
  cleanupMorph: boolean
  cleanupJaggy: boolean
  fixedPalette: RGB[] | null
  alphaThreshold: number | null
  snapGrid: boolean
}

export const DEFAULT_PROCESS_OPTIONS: ProcessOptions = {
  maxColors: 32,
  autoColorCount: false,
  manualScale: null,
  detectMethod: 'auto',
  edgeDetectMethod: 'tiled',
  downscaleMethod: 'dominant',
  domMeanThreshold: 0.15,
  cleanupMorph: false,
  cleanupJaggy: false,
  fixedPalette: null,
  alphaThreshold: 128,
  snapGrid: true,
}

export interface PipelineLimits {
  maxImageDimension: number
  maxImagePixels: number
}

export const DEFAULT_LIMITS: PipelineLimits = {
  maxImageDimension: 8000,
  maxImagePixels: 10_000_000,
}

export interface ProcessManifest {
  originalWidth: number
  originalHeight: number
  outputWidth: number
  outputHeight: number
  detectedScale: number
  effectiveMaxColors: number
  initialColorCount: number
  finalColorCount: number
  cropOffsetX: number
  cropOffsetY: number
  downscaleMethod: DownscaleMethod
}

export interface ProcessCoreResult {
  image: RgbaImage
  palette: string[]
  manifest: ProcessManifest
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export function processImage(
  input: RgbaImage,
  options: ProcessOptions,
  limits: PipelineLimits,
): ProcessCoreResult {
  let current = input
  validateDimensions(current, limits)

  const originalW = current.width
  const originalH = current.height

  if (options.alphaThreshold !== null) {
    alphaBinarization(current, options.alphaThreshold)
  }

  const scale =
    options.manualScale !== null
      ? Math.max(options.manualScale, 1)
      : Math.max(
          detectScale(current, options.detectMethod, options.edgeDetectMethod),
          1,
        )

  let cropX = 0
  let cropY = 0
  if (options.snapGrid && scale > 1) {
    const gray = current.toGrayscale()
    const offset = findOptimalCrop(gray, current.width, current.height, scale)
    const cropped = snapCropImage(current, scale, offset)
    if (cropped) {
      cropX = offset.x
      cropY = offset.y
      current = cropped
    }
  }

  if (options.cleanupMorph) {
    morphologicalCleanup(current)
  }

  validateScale(scale, current.width, current.height, options.manualScale !== null)

  const initialColors = current.countUniqueColors(128)
  let effectiveMaxColors = clamp(options.maxColors, 2, 256)
  if (options.autoColorCount && initialColors > 2) {
    effectiveMaxColors = detectOptimalColorCount(current, effectiveMaxColors)
  }

  let quantizeAfter = false

  if (options.downscaleMethod !== 'content-adaptive') {
    if (effectiveMaxColors < 256 && initialColors > effectiveMaxColors) {
      quantizeImage(current, effectiveMaxColors, options.fixedPalette)
    }
  }

  if (scale > 1) {
    switch (options.downscaleMethod) {
      case 'dominant':
        current = downscaleByDominantColor(current, scale, options.domMeanThreshold)
        break
      case 'content-adaptive': {
        const targetW = Math.max(Math.trunc(current.width / scale), 1)
        const targetH = Math.max(Math.trunc(current.height / scale), 1)
        if (current.width * current.height > 2_000_000) {
          throw new Error(
            'content-adaptive mode is limited to <= 2MP input for stability',
          )
        }
        quantizeAfter = true
        current = contentAdaptiveDownscale(current, targetW, targetH)
        break
      }
      default: {
        quantizeAfter = requiresPostQuantize(options.downscaleMethod)
        current = downscaleBlock(
          current,
          scale,
          options.downscaleMethod,
          options.domMeanThreshold,
        )
        break
      }
    }

    finalizePixels(current, 128)
  }

  if (quantizeAfter && effectiveMaxColors < 256) {
    quantizeImage(current, effectiveMaxColors, options.fixedPalette)
  }

  if (options.cleanupJaggy) {
    jaggyCleaner(current)
  }

  const finalColors = current.countUniqueColors(128)
  const palette = current.paletteHex(128)

  const manifest: ProcessManifest = {
    originalWidth: originalW,
    originalHeight: originalH,
    outputWidth: current.width,
    outputHeight: current.height,
    detectedScale: scale,
    effectiveMaxColors,
    initialColorCount: initialColors,
    finalColorCount: finalColors,
    cropOffsetX: cropX,
    cropOffsetY: cropY,
    downscaleMethod: options.downscaleMethod,
  }

  return { image: current, palette, manifest }
}

function validateDimensions(image: RgbaImage, limits: PipelineLimits): void {
  if (
    image.width > limits.maxImageDimension ||
    image.height > limits.maxImageDimension
  ) {
    throw new Error(`image exceeds max dimension ${limits.maxImageDimension}`)
  }
  if (image.width * image.height > limits.maxImagePixels) {
    throw new Error(`image exceeds max pixel count ${limits.maxImagePixels}`)
  }
}

function validateScale(
  scale: number,
  width: number,
  height: number,
  manualScale: boolean,
): void {
  if (scale <= 1) return
  const maxScale = Math.max(Math.min(width, height), 1)
  if (scale <= maxScale) return
  const message = `scale ${scale} exceeds image bounds ${width}x${height}`
  throw new Error(manualScale ? `manual ${message}` : `detected ${message}`)
}
