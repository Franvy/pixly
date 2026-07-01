'use client'
import React, {
  useRef, useEffect, useCallback, useImperativeHandle, forwardRef, useState,
} from 'react'
import { Brush, Eraser, Grid3x3, Maximize, Pipette, Redo2, Undo2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { BoardTool, BrandUsageItem, ColorCount, BrandCatalog } from '@/lib/types'
import { rgbToHex, hexToRgb, normalizeHex } from '@/lib/color-utils'
import { loadImageFromBlob, canvasToPngBlob, countCanvasColors, countBrandUsage } from '@/lib/canvas-utils'
import { useI18n } from '@/components/i18n-provider'

export interface PixelBoardHandle {
  initialize: (blob: Blob) => Promise<{ colors: string }>
  getOutputBlob: () => Promise<Blob | null>
  getModelCanvas: () => HTMLCanvasElement | null
  reset: () => void
  hasImage: () => boolean
  getColorCounts: () => { board: ColorCount[]; brand: BrandUsageItem[] }
}

interface PixelBoardProps {
  catalog: BrandCatalog
  selectedBrand: string
  onBoardChange: (brand: BrandUsageItem[], board: ColorCount[]) => void
}

// 无限画布缩放区间(屏幕像素 / 模型像素)。允许 < 1 以便缩小查看大图。
const MIN_SCALE = 0.1
const MAX_SCALE = 64
// 滑块面向编辑场景的整数倍率区间;滚轮缩放可超出到 MIN_SCALE。
const SLIDER_MIN = 1
const SLIDER_MAX = 48

interface BoardStateRef {
  modelCanvas: HTMLCanvasElement
  modelCtx: CanvasRenderingContext2D | null
  width: number
  height: number
  // 视图变换:scale=每个模型像素占用的屏幕像素;offset=模型原点在舞台中的 CSS 像素位置。
  scale: number
  offsetX: number
  offsetY: number
  showGrid: boolean
  tool: BoardTool
  selectedColor: string
  // 绘制状态
  isDrawing: boolean
  lastPoint: { x: number; y: number } | null
  lastCellKey: string
  // 平移状态(鼠标中键拖动)
  isPanning: boolean
  panStartX: number
  panStartY: number
  panOriginX: number
  panOriginY: number
  dirty: boolean
  history: ImageData[]
  future: ImageData[]
  initialData: ImageData | null
  strokeSnapshot: ImageData | null
  strokeChanged: boolean
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** 倍率展示:< 1 用两位小数,否则取整。 */
function fmtScale(s: number): string {
  return s < 1 ? `${s.toFixed(2)}×` : `${Math.round(s)}×`
}

export const PixelBoard = forwardRef<PixelBoardHandle, PixelBoardProps>(
  function PixelBoard({ catalog, selectedBrand, onBoardChange }, ref) {
    const { t } = useI18n()
    const viewCanvasRef = useRef<HTMLCanvasElement>(null)
    const stageRef = useRef<HTMLDivElement>(null)
    const boardRef = useRef<BoardStateRef>({
      modelCanvas: typeof document !== 'undefined' ? document.createElement('canvas') : {} as HTMLCanvasElement,
      modelCtx: null,
      width: 0, height: 0,
      scale: 12, offsetX: 0, offsetY: 0,
      showGrid: true, tool: 'none', selectedColor: '#E46B12',
      isDrawing: false, lastPoint: null, lastCellKey: '',
      isPanning: false, panStartX: 0, panStartY: 0, panOriginX: 0, panOriginY: 0,
      dirty: false, history: [], future: [],
      initialData: null, strokeSnapshot: null, strokeChanged: false,
    })

    const [zoom, setZoom] = useState(12)
    const [showGrid, setShowGrid] = useState(true)
    const [tool, setTool] = useState<BoardTool>('none')
    const [hasImage, setHasImage] = useState(false)
    const [isPanning, setIsPanning] = useState(false)
    const [historyLen, setHistoryLen] = useState(0)
    const [futureLen, setFutureLen] = useState(0)
    const [selectedColor, setSelectedColor] = useState('#E46B12')
    const [boardColors, setBoardColors] = useState<ColorCount[]>([])
    const [boardInfo, setBoardInfo] = useState('')

    const syncActionButtons = useCallback(() => {
      setHistoryLen(boardRef.current.history.length)
      setFutureLen(boardRef.current.future.length)
    }, [])

    const setInfo = useCallback((cell?: { x: number; y: number } | null) => {
      const b = boardRef.current
      const toolName = b.tool === 'erase' ? t.board.toolEraser : b.tool === 'picker' ? t.board.toolPicker : b.tool === 'brush' ? t.board.toolBrush : t.board.toolNone
      const base = `${toolName} · ${b.width}x${b.height} · ${fmtScale(b.scale)}`
      setBoardInfo(cell ? `${base} · ${cell.x},${cell.y}` : base)
    }, [t])

    // 以变换矩阵把模型画布绘制到铺满舞台的视图画布上(无限画布的核心渲染)。
    const renderBoard = useCallback(() => {
      const b = boardRef.current
      const canvas = viewCanvasRef.current
      const stage = stageRef.current
      if (!canvas || !stage || !b.modelCtx || b.width === 0) return
      const dpr = window.devicePixelRatio || 1
      const cw = stage.clientWidth, ch = stage.clientHeight
      if (cw === 0 || ch === 0) return
      const bw = Math.round(cw * dpr), bh = Math.round(ch * dpr)
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw; canvas.height = bh
      }
      const ctx = canvas.getContext('2d')!
      // 基准变换:把后续所有绘制按 dpr 放大,从而在 CSS 像素坐标系中作图。
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      // 绘制模型像素(关闭平滑,保持像素硬边)。
      ctx.imageSmoothingEnabled = false
      ctx.save()
      ctx.translate(b.offsetX, b.offsetY)
      ctx.scale(b.scale, b.scale)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(b.modelCanvas, 0, 0)
      ctx.restore()
      // 网格(仅在足够放大且开启时绘制,屏幕坐标系下 1px 实线,只画可见范围)。
      if (b.showGrid && b.scale >= 8) {
        const left = b.offsetX, top = b.offsetY
        const right = b.offsetX + b.width * b.scale
        const bottom = b.offsetY + b.height * b.scale
        const clipTop = Math.max(0, top), clipBottom = Math.min(ch, bottom)
        const clipLeft = Math.max(0, left), clipRight = Math.min(cw, right)
        ctx.save()
        ctx.strokeStyle = 'rgba(128,128,128,0.32)'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let x = 0; x <= b.width; x++) {
          const sx = Math.round(left + x * b.scale) + 0.5
          if (sx < clipLeft - 1 || sx > clipRight + 1) continue
          ctx.moveTo(sx, clipTop); ctx.lineTo(sx, clipBottom)
        }
        for (let y = 0; y <= b.height; y++) {
          const sy = Math.round(top + y * b.scale) + 0.5
          if (sy < clipTop - 1 || sy > clipBottom + 1) continue
          ctx.moveTo(clipLeft, sy); ctx.lineTo(clipRight, sy)
        }
        ctx.stroke(); ctx.restore()
      }
    }, [])

    // 把模型按当前 scale 居中到舞台。
    const centerBoard = useCallback(() => {
      const b = boardRef.current
      const stage = stageRef.current
      if (!stage || b.width === 0) return
      const cw = stage.clientWidth, ch = stage.clientHeight
      b.offsetX = Math.round((cw - b.width * b.scale) / 2)
      b.offsetY = Math.round((ch - b.height * b.scale) / 2)
    }, [])

    // 适应视图:按舞台尺寸算出合适的 scale 并居中(用于初始化与“复位视图”)。
    const fitView = useCallback(() => {
      const b = boardRef.current
      const stage = stageRef.current
      if (!stage || b.width === 0) return
      const cw = stage.clientWidth || 600, ch = stage.clientHeight || 480
      const fit = Math.min(cw / b.width, ch / b.height) * 0.92
      let s = clamp(fit, MIN_SCALE, MAX_SCALE)
      if (s >= 1) s = Math.max(1, Math.floor(s)) // 放大时取整,像素更整齐
      b.scale = s
      setZoom(Math.max(SLIDER_MIN, Math.round(s)))
      centerBoard()
      renderBoard()
      setInfo()
    }, [centerBoard, renderBoard, setInfo])

    // 以舞台局部坐标 (anchorX, anchorY) 为锚点缩放:保持锚点下的模型坐标不动。
    const applyZoom = useCallback((rawScale: number, anchorX: number, anchorY: number) => {
      const b = boardRef.current
      if (b.width === 0) return
      const newScale = clamp(rawScale, MIN_SCALE, MAX_SCALE)
      if (newScale === b.scale) return
      const modelX = (anchorX - b.offsetX) / b.scale
      const modelY = (anchorY - b.offsetY) / b.scale
      b.offsetX = anchorX - modelX * newScale
      b.offsetY = anchorY - modelY * newScale
      b.scale = newScale
      setZoom(Math.max(SLIDER_MIN, Math.round(newScale)))
      renderBoard()
      setInfo()
    }, [renderBoard, setInfo])

    const syncOutput = useCallback(async () => {
      const b = boardRef.current
      if (!b.modelCtx || b.width === 0) return
      const board = countCanvasColors(b.modelCanvas)
      const brand = countBrandUsage(b.modelCanvas, catalog.entries, catalog.exactMap, catalog.byHex)
      setBoardColors(board)
      syncActionButtons()
      onBoardChange(brand, board)
      setInfo()
    }, [catalog, onBoardChange, syncActionButtons, setInfo])

    // 把指针事件换算为模型像素坐标(逆变换)。
    const getCell = useCallback((e: React.PointerEvent) => {
      const b = boardRef.current
      const canvas = viewCanvasRef.current
      if (!canvas || !b.modelCtx || b.width === 0) return null
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return null
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      const x = Math.floor((px - b.offsetX) / b.scale)
      const y = Math.floor((py - b.offsetY) / b.scale)
      if (x < 0 || y < 0 || x >= b.width || y >= b.height) return null
      return { x, y }
    }, [])

    const applyTool = useCallback((x: number, y: number) => {
      const b = boardRef.current
      if (!b.modelCtx) return
      const current = b.modelCtx.getImageData(x, y, 1, 1)
      const next = new Uint8ClampedArray(current.data)
      if (b.tool === 'erase') {
        if (current.data[3] === 0) return
        next[0] = 0; next[1] = 0; next[2] = 0; next[3] = 0
      } else {
        const hex = b.selectedColor || '#E46B12'
        const [r, g, bl] = hexToRgb(hex)
        if (current.data[0] === r && current.data[1] === g && current.data[2] === bl && current.data[3] === 255) return
        next[0] = r; next[1] = g; next[2] = bl; next[3] = 255
      }
      if (!b.strokeChanged && b.strokeSnapshot) {
        b.history.push(b.strokeSnapshot)
        if (b.history.length > 40) b.history.shift()
        b.future = []
        b.strokeChanged = true
      }
      current.data.set(next)
      b.modelCtx.putImageData(current, x, y)
    }, [])

    const paintLine = useCallback((from: { x: number; y: number }, to: { x: number; y: number }) => {
      let x0 = from.x, y0 = from.y
      const x1 = to.x, y1 = to.y
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0)
      const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
      let err = dx - dy
      while (true) {
        applyTool(x0, y0)
        if (x0 === x1 && y0 === y1) break
        const e2 = err * 2
        if (e2 > -dy) { err -= dy; x0 += sx }
        if (e2 < dx) { err += dx; y0 += sy }
      }
    }, [applyTool])

    const captureSnapshot = useCallback((): ImageData | null => {
      const b = boardRef.current
      if (!b.modelCtx || b.width === 0) return null
      return b.modelCtx.getImageData(0, 0, b.width, b.height)
    }, [])

    // Keyboard shortcuts (tools)
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
        const t = e.target as Element
        if (t && t.closest('input, textarea, select')) return
        const map: Record<string, BoardTool> = { q: 'erase', w: 'brush', e: 'picker', KeyQ: 'erase', KeyW: 'brush', KeyE: 'picker' }
        const next = map[e.code] || map[e.key?.toLowerCase()]
        if (!next) return
        e.preventDefault()
        boardRef.current.tool = next
        setTool(next)
      }
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    }, [])

    useEffect(() => { boardRef.current.showGrid = showGrid; renderBoard() }, [showGrid, renderBoard])
    useEffect(() => { boardRef.current.tool = tool; setInfo() }, [tool, setInfo])
    useEffect(() => { boardRef.current.selectedColor = selectedColor }, [selectedColor])

    // 原生 wheel 监听(passive:false,可 preventDefault):⌘/Ctrl+滚轮缩放,普通滚轮平移。
    useEffect(() => {
      const stage = stageRef.current
      if (!stage) return
      const onWheel = (e: WheelEvent) => {
        const b = boardRef.current
        if (!b.modelCtx || b.width === 0) return
        e.preventDefault()
        if (e.metaKey || e.ctrlKey) {
          const rect = stage.getBoundingClientRect()
          const factor = Math.exp(-e.deltaY * 0.0015)
          applyZoom(b.scale * factor, e.clientX - rect.left, e.clientY - rect.top)
        } else {
          b.offsetX -= e.deltaX
          b.offsetY -= e.deltaY
          renderBoard()
        }
      }
      stage.addEventListener('wheel', onWheel, { passive: false })
      return () => stage.removeEventListener('wheel', onWheel)
    }, [applyZoom, renderBoard])

    // 舞台尺寸变化时重绘(响应布局/窗口变化)。
    useEffect(() => {
      const stage = stageRef.current
      if (!stage || typeof ResizeObserver === 'undefined') return
      const ro = new ResizeObserver(() => renderBoard())
      ro.observe(stage)
      return () => ro.disconnect()
    }, [renderBoard])

    const handlePointerDown = useCallback((e: React.PointerEvent) => {
      const b = boardRef.current
      if (!b.modelCtx) return
      // 鼠标中键:开始平移(无限画布拖拽)。
      if (e.button === 1) {
        e.preventDefault()
        ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
        b.isPanning = true
        b.panStartX = e.clientX; b.panStartY = e.clientY
        b.panOriginX = b.offsetX; b.panOriginY = b.offsetY
        setIsPanning(true)
        return
      }
      if (e.button !== 0) return
      const cell = getCell(e)
      if (!cell) return
      if (b.tool === 'picker') {
        const pixel = b.modelCtx.getImageData(cell.x, cell.y, 1, 1).data
        if (pixel[3] < 128) return
        const hex = rgbToHex(pixel[0], pixel[1], pixel[2])
        b.selectedColor = hex
        setSelectedColor(hex)
        b.tool = 'brush'
        setTool('brush')
        return
      }
      // 未选择工具时,点击画布不做任何绘制(画笔/橡皮才作图)。
      if (b.tool !== 'brush' && b.tool !== 'erase') return
      e.preventDefault()
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
      b.isDrawing = true
      b.lastPoint = cell
      b.lastCellKey = `${cell.x}:${cell.y}`
      b.strokeSnapshot = captureSnapshot()
      b.strokeChanged = false
      applyTool(cell.x, cell.y)
      renderBoard()
    }, [getCell, applyTool, renderBoard, captureSnapshot])

    const handlePointerMove = useCallback((e: React.PointerEvent) => {
      const b = boardRef.current
      if (b.isPanning) {
        b.offsetX = b.panOriginX + (e.clientX - b.panStartX)
        b.offsetY = b.panOriginY + (e.clientY - b.panStartY)
        renderBoard()
        return
      }
      const cell = getCell(e)
      setInfo(cell)
      if (!b.isDrawing || !cell || b.tool === 'picker') return
      const key = `${cell.x}:${cell.y}`
      if (key === b.lastCellKey) return
      if (b.lastPoint) paintLine(b.lastPoint, cell)
      b.lastPoint = cell
      b.lastCellKey = key
      renderBoard()
    }, [getCell, paintLine, renderBoard, setInfo])

    const handlePointerUp = useCallback(async (e: React.PointerEvent) => {
      const b = boardRef.current
      if (b.isPanning) {
        b.isPanning = false
        ;(e.target as HTMLElement).releasePointerCapture?.(e.pointerId)
        setIsPanning(false)
        return
      }
      if (!b.isDrawing) return
      b.isDrawing = false; b.lastCellKey = ''; b.lastPoint = null
      ;(e.target as HTMLElement).releasePointerCapture?.(e.pointerId)
      if (b.strokeChanged) await syncOutput()
    }, [syncOutput])

    useImperativeHandle(ref, () => ({
      async initialize(blob: Blob) {
        const b = boardRef.current
        const image = await loadImageFromBlob(blob)
        b.modelCanvas.width = Math.max(1, image.naturalWidth)
        b.modelCanvas.height = Math.max(1, image.naturalHeight)
        b.modelCtx = b.modelCanvas.getContext('2d', { willReadFrequently: true })!
        b.modelCtx.imageSmoothingEnabled = false
        b.modelCtx.clearRect(0, 0, b.modelCanvas.width, b.modelCanvas.height)
        b.modelCtx.drawImage(image, 0, 0)
        b.width = b.modelCanvas.width; b.height = b.modelCanvas.height
        b.history = []; b.future = []; b.dirty = false
        b.initialData = b.modelCtx.getImageData(0, 0, b.width, b.height)
        setHasImage(true)
        // 等待画布从隐藏切到显示并完成布局,再测量舞台尺寸做适应+渲染。
        requestAnimationFrame(() => fitView())
        const brand = countBrandUsage(b.modelCanvas, catalog.entries, catalog.exactMap, catalog.byHex)
        const board = countCanvasColors(b.modelCanvas)
        setBoardColors(board)
        onBoardChange(brand, board)
        syncActionButtons()
        return { colors: String(brand.length || board.length) }
      },
      async getOutputBlob() {
        const b = boardRef.current
        if (!b.modelCtx || b.width === 0) return null
        return canvasToPngBlob(b.modelCanvas)
      },
      getModelCanvas() {
        const b = boardRef.current
        if (!b.modelCtx || b.width === 0) return null
        return b.modelCanvas
      },
      reset() {
        const b = boardRef.current
        b.modelCtx = null; b.width = 0; b.height = 0
        b.history = []; b.future = []; b.dirty = false
        b.isDrawing = false; b.lastPoint = null; b.lastCellKey = ''
        b.isPanning = false
        b.strokeSnapshot = null; b.strokeChanged = false; b.initialData = null
        const canvas = viewCanvasRef.current
        if (canvas) { canvas.width = 1; canvas.height = 1 }
        setHasImage(false); setIsPanning(false); syncActionButtons(); setBoardColors([])
        setBoardInfo(t.board.colorInfoDefault)
      },
      hasImage() {
        const b = boardRef.current
        return !!b.modelCtx && b.width > 0
      },
      getColorCounts() {
        const b = boardRef.current
        if (!b.modelCtx) return { board: [], brand: [] }
        return {
          board: countCanvasColors(b.modelCanvas),
          brand: countBrandUsage(b.modelCanvas, catalog.entries, catalog.exactMap, catalog.byHex),
        }
      },
    }), [catalog, onBoardChange, fitView, syncActionButtons, t])

    // Re-render when catalog changes
    useEffect(() => {
      const b = boardRef.current
      if (!b.modelCtx || b.width === 0) return
      const brand = countBrandUsage(b.modelCanvas, catalog.entries, catalog.exactMap, catalog.byHex)
      const board = countCanvasColors(b.modelCanvas)
      onBoardChange(brand, board)
    }, [catalog, onBoardChange])

    const handleUndo = useCallback(async () => {
      const b = boardRef.current
      if (!b.history.length || !b.modelCtx) return
      const current = captureSnapshot()
      if (current) b.future.push(current)
      const snap = b.history.pop()!
      b.modelCtx.putImageData(snap, 0, 0)
      renderBoard(); syncActionButtons()
      await syncOutput()
    }, [captureSnapshot, renderBoard, syncActionButtons, syncOutput])

    const handleRedo = useCallback(async () => {
      const b = boardRef.current
      if (!b.future.length || !b.modelCtx) return
      const current = captureSnapshot()
      if (current) b.history.push(current)
      const snap = b.future.pop()!
      b.modelCtx.putImageData(snap, 0, 0)
      renderBoard(); syncActionButtons()
      await syncOutput()
    }, [captureSnapshot, renderBoard, syncActionButtons, syncOutput])

    // 按键盘物理顺序 Q → W → E 排列,与快捷键一致。
    const toolButtons: { key: BoardTool; label: string; shortcut: string; icon: LucideIcon }[] = [
      { key: 'erase', label: t.board.toolEraser, shortcut: 'Q', icon: Eraser },
      { key: 'brush', label: t.board.toolBrush, shortcut: 'W', icon: Brush },
      { key: 'picker', label: t.board.toolPicker, shortcut: 'E', icon: Pipette },
    ]

    const handleColorChange = useCallback((hex: string) => {
      boardRef.current.selectedColor = hex
      setSelectedColor(hex)
    }, [])

    const handlePaletteClick = useCallback((hex: string) => {
      boardRef.current.selectedColor = hex
      boardRef.current.tool = 'brush'
      setSelectedColor(hex)
      setTool('brush')
    }, [])

    const handleSlider = useCallback((v: number) => {
      const stage = stageRef.current
      const cw = stage?.clientWidth ?? 0, ch = stage?.clientHeight ?? 0
      applyZoom(v, cw / 2, ch / 2)
    }, [applyZoom])

    const cursor = isPanning
      ? 'grabbing'
      : tool === 'none' ? 'default' : tool === 'erase' ? 'cell' : 'crosshair'

    return (
      <section className="geist-panel flex min-h-[640px] flex-col overflow-hidden">
        <header className="geist-panel-header">
          <h2 className="t-heading-14 text-gray-1000">{t.board.title}</h2>
          <span className="t-label-12 text-gray-700">{t.board.subtitle}</span>
        </header>
        <div className="flex flex-1 flex-col gap-4 p-5">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {toolButtons.map(({ key, label, shortcut, icon: Icon }) => (
                <Button
                  key={key}
                  variant={tool === key ? 'active' : 'ghost'}
                  size="pill"
                  onClick={() => { boardRef.current.tool = key; setTool(key) }}
                  title={t.board.toolShortcut(label, shortcut)}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="ghost" size="pill" disabled={historyLen === 0} onClick={handleUndo} title={t.board.undo}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden /> {t.board.undo}
              </Button>
              <Button variant="ghost" size="pill" disabled={futureLen === 0} onClick={handleRedo} title={t.board.redo}>
                <Redo2 className="h-3.5 w-3.5" aria-hidden /> {t.board.redo}
              </Button>
              <Button
                variant={showGrid ? 'active' : 'ghost'}
                size="pill"
                onClick={() => setShowGrid((v) => !v)}
                title={t.board.toggleGridTitle}
                aria-pressed={showGrid}
              >
                <Grid3x3 className="h-3.5 w-3.5" aria-hidden /> {t.board.grid}
              </Button>
              <Button variant="ghost" size="pill" disabled={!hasImage} onClick={() => fitView()} title={t.board.fitViewTitle}>
                <Maximize className="h-3.5 w-3.5" aria-hidden /> {t.board.fitView}
              </Button>
            </div>
          </div>

          {/* Zoom */}
          <div className="flex items-center gap-3">
            <span className="t-label-13 whitespace-nowrap text-gray-900">{t.board.zoom}</span>
            <Slider min={SLIDER_MIN} max={SLIDER_MAX} step={1} value={[clamp(zoom, SLIDER_MIN, SLIDER_MAX)]} onValueChange={([v]) => handleSlider(v)} className="max-w-44 flex-1" />
            <span className="t-mono-13 w-12 text-right text-gray-1000">{fmtScale(boardRef.current.scale)}</span>
          </div>

          {/* Canvas Stage (无限画布:变换渲染 + 中键平移 + ⌘滚轮缩放) */}
          <div
            ref={stageRef}
            className="board-grid-bg relative min-h-[380px] flex-1 overflow-hidden rounded-xl border border-gray-alpha-300"
          >
            {!hasImage && (
              <div className="absolute inset-0 flex items-center justify-center p-5">
                <div className="t-copy-13 max-w-xs text-center text-gray-700">
                  {t.board.emptyStage}
                </div>
              </div>
            )}
            <canvas
              ref={viewCanvasRef}
              className={hasImage ? 'absolute inset-0 h-full w-full touch-none select-none' : 'hidden'}
              style={{ cursor }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onContextMenu={(e) => e.preventDefault()}
            />
            {hasImage && (
              <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-gray-alpha-100 px-2 py-1 t-mono-12 text-gray-700 backdrop-blur-sm">
                {t.board.panHint}
              </div>
            )}
          </div>

          {/* Color row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-alpha-300 bg-background-200 px-3 py-2.5">
            {tool !== 'none' && (
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  value={selectedColor}
                  onChange={(e) => handleColorChange(e.target.value)}
                  className="focus-ring h-8 w-8 cursor-pointer rounded-md border border-gray-alpha-400 bg-transparent p-0"
                  aria-label={t.board.currentColorAria}
                />
                <span className="t-mono-13 text-gray-1000">{normalizeHex(selectedColor)}</span>
              </div>
            )}
            <div className="t-copy-13 text-right text-gray-700">{boardInfo || t.board.colorInfoDefault}</div>
          </div>

          {/* Palette */}
          <div className="flex flex-wrap gap-1.5">
            {boardColors.length === 0 ? (
              <div className="t-copy-13 rounded-md border border-dashed border-gray-alpha-400 px-3 py-2 text-gray-700">
                {t.board.paletteEmpty}
              </div>
            ) : (
              boardColors.slice(0, 32).map((item) => {
                const active = normalizeHex(selectedColor) === normalizeHex(item.hex)
                return (
                  <button
                    key={item.hex}
                    title={item.hex}
                    aria-label={t.board.selectColorAria(item.hex)}
                    aria-pressed={active}
                    className={`focus-ring h-7 w-7 rounded-md border transition-shadow duration-150 ease-geist ${active ? 'border-blue-700 ring-2 ring-blue-700' : 'border-gray-alpha-400 hover:border-gray-alpha-600'}`}
                    style={{ background: item.hex }}
                    onClick={() => handlePaletteClick(item.hex)}
                  />
                )
              })
            )}
          </div>
        </div>
      </section>
    )
  },
)
