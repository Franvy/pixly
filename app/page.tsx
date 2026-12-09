'use client'
import React, { useRef, useState, useCallback } from 'react'
import { ControlPanel } from '@/components/control-panel'
import { PixelBoard, type PixelBoardHandle } from '@/components/pixel-board'
import { BrandStats } from '@/components/brand-stats'
import { MetricsRow } from '@/components/metrics-row'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useBrandCatalog } from '@/hooks/use-brand-catalog'
import { DEFAULT_OPTIONS, type RepairOptions, type BrandUsageItem, type ColorCount, type BrandCatalog } from '@/lib/types'
import { createFixedSizeBlob, createBrandPatternSheetBlob } from '@/lib/canvas-utils'
import { repairImage } from '@/lib/pixel/repair'
import { useI18n } from '@/components/i18n-provider'

// 暂时隐藏拼豆功能：关闭后专注于像素修复核心。隐藏时不展示拼豆品牌切换/统计/导出图纸，
// 像素画板改用空目录，颜色统计回退为画板原色。恢复时把该常量改回 true 即可。
const SHOW_BRAND_FEATURES = false
// 拼豆功能隐藏时传给画板的空目录，避免把画板颜色映射到品牌色（保持模块级常量以稳定引用）。
const EMPTY_CATALOG: BrandCatalog = { brands: [], entries: [], byHex: new Map(), exactMap: new Map(), loaded: false }

// Keep in sync with the formats and size limit advertised in the upload zone (i18n `upload.formats`).
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024
const SUPPORTED_MIME = /^image\/(png|jpe?g|webp|gif|bmp|x-ms-bmp)$/i
const SUPPORTED_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i

// Some drag sources report an empty MIME type, so fall back to the file extension.
function isSupportedImage(file: File): boolean {
  return file.type ? SUPPORTED_MIME.test(file.type) : SUPPORTED_EXT.test(file.name)
}

export default function Home() {
  const { t } = useI18n()
  const loadedCatalog = useBrandCatalog()
  const catalog = SHOW_BRAND_FEATURES ? loadedCatalog : EMPTY_CATALOG
  const boardRef = useRef<PixelBoardHandle>(null)

  const [options, setOptions] = useState<RepairOptions>(DEFAULT_OPTIONS)
  const [sourceSrc, setSourceSrc] = useState('')
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [canDownload, setCanDownload] = useState(false)
  const [statusText, setStatusText] = useState('')
  const [statusKind, setStatusKind] = useState<'' | 'ok' | 'error'>('')
  const [isDragging, setIsDragging] = useState(false)
  const [metrics, setMetrics] = useState({ size: '-', scale: '-', colors: '-', ms: '-' })
  const [brandUsage, setBrandUsage] = useState<BrandUsageItem[]>([])
  const [boardColors, setBoardColors] = useState<ColorCount[]>([])
  const [selectedBrand, setSelectedBrand] = useState('')
  const [meta, setMeta] = useState('')

  const setStatus = useCallback((text: string, kind: '' | 'ok' | 'error' = '') => {
    setStatusText(text); setStatusKind(kind)
  }, [])

  // Press "D" to toggle light/dark theme (ignored while typing in a field)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as Element | null
      if (t && t.closest('input, textarea, select')) return
      if (e.code !== 'KeyD' && e.key.toLowerCase() !== 'd') return
      e.preventDefault()
      const next = !document.documentElement.classList.contains('dark')
      document.documentElement.classList.toggle('dark', next)
      try { localStorage.setItem('theme', next ? 'dark' : 'light') } catch { /* ignore */ }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Initialize selectedBrand from the async-loaded catalog (inert while brand features are hidden).
  React.useEffect(() => {
    if (!catalog.brands.length) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initializing from data that only exists after async load
    setSelectedBrand((prev) => {
      if (prev && catalog.brands.includes(prev)) return prev
      return catalog.brands.includes('COCO') ? 'COCO' : catalog.brands[0]
    })
  }, [catalog.brands])

  const previewUrlRef = useRef('')
  React.useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
  }, [])

  const handleFile = useCallback((file: File) => {
    if (!isSupportedImage(file)) { setStatus(t.status.unsupportedType, 'error'); return }
    if (file.size > MAX_UPLOAD_BYTES) { setStatus(t.status.tooLarge, 'error'); return }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    const previewUrl = URL.createObjectURL(file)
    previewUrlRef.current = previewUrl
    setSourceFile(file)
    setSourceSrc(previewUrl)
    boardRef.current?.reset()
    setCanDownload(false)
    setBrandUsage([]); setBoardColors([]); setMeta('')
    setMetrics({ size: '-', scale: '-', colors: '-', ms: '-' })
    setStatus(t.status.loaded, 'ok')
  }, [setStatus, t])

  const handleBoardChange = useCallback((brand: BrandUsageItem[], board: ColorCount[]) => {
    setBrandUsage(brand); setBoardColors(board)
    setMetrics((m) => ({ ...m, colors: String(brand.length || board.length) }))
  }, [])

  const handleSubmit = useCallback(async () => {
    if (!sourceFile) { setStatus(t.status.selectFirst, 'error'); return }
    boardRef.current?.reset()
    setCanDownload(false); setIsLoading(true)
    setStatus(t.status.repairing, '')
    const started = performance.now()
    try {
      // 全程在浏览器内完成像素修复(算法移植自原 Rust 服务),不再依赖任何后端。
      const { blob, size, scale, colors, ms: processMs } = await repairImage(sourceFile, options)
      const e2e = (performance.now() - started).toFixed(1)
      const result = await boardRef.current?.initialize(blob)
      setMetrics({ size, scale, colors: result?.colors || colors, ms: `${processMs} ms` })
      setMeta([
        t.meta.outputSize(size),
        t.meta.detectScale(scale),
        t.meta.colors(result?.colors || colors),
        t.meta.processMs(processMs),
        t.meta.e2eMs(e2e),
      ].join('\n'))
      setCanDownload(true)
      setStatus(t.status.repairDone, 'ok')
    } catch (err) {
      // createImageBitmap rejects with a DOMException when the bytes are not a decodable image.
      if (err instanceof DOMException) setStatus(t.status.decodeFailed, 'error')
      else setStatus((err as Error)?.message || t.status.repairFailed, 'error')
    } finally {
      setIsLoading(false)
    }
  }, [sourceFile, options, setStatus, t])

  const handleDownload = useCallback(async () => {
    const blob = await boardRef.current?.getOutputBlob()
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'pixel-repaired.png'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }, [])

  const handleDownload1024 = useCallback(async () => {
    const blob = await boardRef.current?.getOutputBlob()
    if (!blob) return
    setStatus(t.status.gen1024, '')
    try {
      const scaled = await createFixedSizeBlob(blob, 1024)
      const url = URL.createObjectURL(scaled)
      const a = document.createElement('a'); a.href = url; a.download = 'pixel-repaired-1024.png'
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      setStatus(t.status.gen1024Done, 'ok')
    } catch (err) {
      setStatus((err as Error)?.message || t.status.genFailed, 'error')
    }
  }, [setStatus, t])

  const handleReset = useCallback(() => {
    setOptions(DEFAULT_OPTIONS)
    boardRef.current?.reset()
    setCanDownload(false)
    setBrandUsage([]); setBoardColors([]); setMeta('')
    setMetrics({ size: '-', scale: '-', colors: '-', ms: '-' })
    setStatus(t.status.reset, 'ok')
  }, [setStatus, t])

  const handleExportPattern = useCallback(async () => {
    const board = boardRef.current
    if (!board?.hasImage() || !selectedBrand) { setStatus(t.status.noPattern, 'error'); return }
    const modelCanvas = board.getModelCanvas()
    if (!modelCanvas) { setStatus(t.status.noPattern, 'error'); return }
    const counts = board.getColorCounts()
    setStatus(t.status.patternGenerating(selectedBrand), '')
    try {
      const usageData = counts.brand.length
        ? counts.brand
        : counts.board.map((b) => ({ ...b, codes: {} }))
      const blob = await createBrandPatternSheetBlob(modelCanvas, usageData, selectedBrand)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `pixel-pattern-${selectedBrand}.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      setStatus(t.status.patternDone(selectedBrand), 'ok')
    } catch (err) {
      setStatus((err as Error)?.message || t.status.patternFailed, 'error')
    }
  }, [selectedBrand, setStatus, t])

  // canExport needs to read hasImage() — use canDownload as a proxy
  const canExport = canDownload && catalog.loaded && !!selectedBrand

  // suppress unused warning for boardColors
  void boardColors

  return (
    <div className="min-h-screen bg-background-200 text-gray-1000">
      <main className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-8 sm:px-6">
        {/* Workspace */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(340px,380px)_minmax(0,1fr)]">
          {/* Left column: controls (with inline source preview) */}
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>{t.consoleTitle}</CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                <ControlPanel
                  options={options}
                  onChange={(patch) => setOptions((o) => ({ ...o, ...patch }))}
                  onSubmit={handleSubmit}
                  onDownload={handleDownload}
                  onDownload1024={handleDownload1024}
                  onReset={handleReset}
                  isLoading={isLoading}
                  canDownload={canDownload}
                  statusText={statusText}
                  statusKind={statusKind}
                  onFile={handleFile}
                  isDragging={isDragging}
                  setIsDragging={setIsDragging}
                  previewSrc={sourceSrc}
                  previewName={sourceFile?.name}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right column: board + metrics + brand stats */}
          <div className="flex flex-col gap-6">
            <PixelBoard
              ref={boardRef}
              catalog={catalog}
              selectedBrand={selectedBrand}
              onBoardChange={handleBoardChange}
            />

            <MetricsRow size={metrics.size} scale={metrics.scale} colors={metrics.colors} ms={metrics.ms} />

            {/* Brand stats（拼豆功能暂时隐藏） */}
            {SHOW_BRAND_FEATURES && (
              <BrandStats
                brands={catalog.brands}
                selectedBrand={selectedBrand}
                onSelectBrand={setSelectedBrand}
                usage={brandUsage}
                onExport={handleExportPattern}
                canExport={canExport}
                meta={meta}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
