export type DetectMethod = 'auto' | 'runs' | 'edge'
export type EdgeDetectMethod = 'tiled' | 'legacy'
export type DownscaleMethod =
  | 'dominant'
  | 'median'
  | 'mode'
  | 'mean'
  | 'domMean'
  | 'nearest'
  | 'content-adaptive'
export type BoardTool = 'none' | 'brush' | 'erase' | 'picker'

export interface RepairOptions {
  maxColors: number
  autoColorCount: boolean
  manualScale: number
  detectMethod: DetectMethod
  edgeDetectMethod: EdgeDetectMethod
  downscaleMethod: DownscaleMethod
  domMeanThreshold: number
  alphaThreshold: number
  fixedPalette: string
  cleanupMorph: boolean
  cleanupJaggy: boolean
  snapGrid: boolean
}

export const DEFAULT_OPTIONS: RepairOptions = {
  maxColors: 32,
  autoColorCount: false,
  manualScale: 0,
  detectMethod: 'auto',
  edgeDetectMethod: 'tiled',
  downscaleMethod: 'dominant',
  domMeanThreshold: 0.15,
  alphaThreshold: 128,
  fixedPalette: '',
  cleanupMorph: false,
  cleanupJaggy: false,
  snapGrid: true,
}

export interface RepairMeta {
  size: string
  scale: string
  colors: string
  serverMs: string
  e2e: string
  edited: boolean
}

export interface BrandEntry {
  hex: string
  rgb: [number, number, number]
  codes: Record<string, string>
}

export interface BrandCatalog {
  brands: string[]
  entries: BrandEntry[]
  byHex: Map<string, BrandEntry>
  exactMap: Map<number, string>
  loaded: boolean
}

export interface BrandUsageItem {
  hex: string
  count: number
  codes: Record<string, string>
}

export interface ColorCount {
  hex: string
  count: number
}
