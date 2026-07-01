import type { BrandEntry, BrandUsageItem, ColorCount } from './types'
import { rgbToHex, rgbToKey } from './color-utils'

export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('读取图片失败。')) }
    img.src = url
  })
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error('生成图片失败。')); return }
      resolve(blob)
    }, 'image/png')
  })
}

export function countCanvasColors(canvas: HTMLCanvasElement): ColorCount[] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const counts = new Map<string, number>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const hex = rgbToHex(data[i], data[i + 1], data[i + 2])
    counts.set(hex, (counts.get(hex) || 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([hex, count]) => ({ hex, count }))
    .sort((a, b) => b.count - a.count || a.hex.localeCompare(b.hex))
}

export function countBrandUsage(
  canvas: HTMLCanvasElement,
  brandEntries: BrandEntry[],
  exactMap: Map<number, string>,
  byHex: Map<string, BrandEntry>,
): BrandUsageItem[] {
  if (!brandEntries.length) {
    return countCanvasColors(canvas).map((item) => ({ ...item, codes: {} }))
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const counts = new Map<string, number>()
  const cache = new Map<number, string>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const key = rgbToKey(data[i], data[i + 1], data[i + 2])
    let hex = cache.get(key)
    if (!hex) {
      hex = mapRgbToBrandHex(data[i], data[i + 1], data[i + 2], brandEntries, exactMap)
      cache.set(key, hex)
    }
    counts.set(hex, (counts.get(hex) || 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([hex, count]) => ({ hex, count, codes: byHex.get(hex)?.codes || {} }))
    .sort((a, b) => b.count - a.count || a.hex.localeCompare(b.hex))
}

export function mapRgbToBrandHex(
  r: number, g: number, b: number,
  entries: BrandEntry[],
  exactMap: Map<number, string>,
): string {
  const exactKey = rgbToKey(r, g, b)
  const exact = exactMap.get(exactKey)
  if (exact) return exact
  let bestHex = entries[0]?.hex || rgbToHex(r, g, b)
  let bestDistance = Number.POSITIVE_INFINITY
  for (const entry of entries) {
    const dr = r - entry.rgb[0], dg = g - entry.rgb[1], db = b - entry.rgb[2]
    const distance = dr * dr + dg * dg + db * db
    if (distance < bestDistance) {
      bestDistance = distance
      bestHex = entry.hex
      if (distance === 0) break
    }
  }
  return bestHex
}

export async function createFixedSizeBlob(sourceBlob: Blob, targetSize: number): Promise<Blob> {
  if (!Number.isFinite(targetSize) || targetSize < 1) throw new Error('目标尺寸无效。')
  const image = await loadImageFromBlob(sourceBlob)
  const srcW = Math.max(1, image.naturalWidth)
  const srcH = Math.max(1, image.naturalHeight)
  const target = Math.floor(targetSize)
  const fitScale = target / Math.max(srcW, srcH)
  if (target * target > 120_000_000) throw new Error('目标分辨率过大。')
  const srcCanvas = document.createElement('canvas')
  srcCanvas.width = srcW; srcCanvas.height = srcH
  const srcCtx = srcCanvas.getContext('2d')!
  srcCtx.imageSmoothingEnabled = false
  srcCtx.drawImage(image, 0, 0, srcW, srcH)
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data
  const dstCanvas = document.createElement('canvas')
  dstCanvas.width = target; dstCanvas.height = target
  const dstCtx = dstCanvas.getContext('2d')!
  const dstImageData = dstCtx.createImageData(target, target)
  const dstData = dstImageData.data
  const scaledW = Math.max(1, Math.floor(srcW * fitScale))
  const scaledH = Math.max(1, Math.floor(srcH * fitScale))
  const offsetX = Math.floor((target - scaledW) / 2)
  const offsetY = Math.floor((target - scaledH) / 2)
  for (let y = 0; y < scaledH; y++) {
    const srcY = Math.min(srcH - 1, Math.floor(y / fitScale))
    for (let x = 0; x < scaledW; x++) {
      const srcX = Math.min(srcW - 1, Math.floor(x / fitScale))
      const srcIdx = (srcY * srcW + srcX) * 4
      const dstIdx = ((offsetY + y) * target + (offsetX + x)) * 4
      dstData[dstIdx] = srcData[srcIdx]
      dstData[dstIdx + 1] = srcData[srcIdx + 1]
      dstData[dstIdx + 2] = srcData[srcIdx + 2]
      dstData[dstIdx + 3] = srcData[srcIdx + 3]
    }
  }
  dstCtx.putImageData(dstImageData, 0, 0)
  return canvasToPngBlob(dstCanvas)
}

function buildPatternCoordinateMarks(count: number, cellSize: number): number[] {
  if (!Number.isFinite(count) || count < 1) return []
  const desiredGap = Math.max(32, 18 + String(count).length * 8)
  const candidates = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500]
  const step = candidates.find((c) => c * cellSize >= desiredGap)
    || Math.max(1, Math.ceil(desiredGap / Math.max(1, cellSize)))
  const marks: number[] = []
  for (let i = 0; i < count; i += step) marks.push(i)
  const last = count - 1
  if (marks[marks.length - 1] !== last) {
    const prev = marks[marks.length - 1]
    if (marks.length > 1 && Number.isFinite(prev) && (last - prev) * cellSize < desiredGap * 0.6) {
      marks[marks.length - 1] = last
    } else {
      marks.push(last)
    }
  }
  return marks
}

function getPatternLegendColumnCount(itemCount: number): number {
  if (itemCount > 48) return 5
  if (itemCount > 28) return 4
  if (itemCount > 12) return 3
  if (itemCount > 6) return 2
  return 1
}

export async function createBrandPatternSheetBlob(
  modelCanvas: HTMLCanvasElement,
  usage: BrandUsageItem[],
  selectedBrand: string,
): Promise<Blob> {
  const pixelW = modelCanvas.width
  const pixelH = modelCanvas.height
  const total = usage.reduce((s, i) => s + i.count, 0)
  const sheetWidth = 1680
  const pagePadding = 48
  const sectionGap = 34
  const coordGutter = Math.max(34, Math.min(54, 24 + Math.max(String(pixelW).length, String(pixelH).length) * 7))
  const maxArtW = sheetWidth - pagePadding * 2 - coordGutter * 2 - 40
  const maxArtH = 980
  const fitArtScale = Math.floor(Math.min(maxArtW / pixelW, maxArtH / pixelH))
  const artScale = Math.max(1, Math.min(20, fitArtScale || 1))
  const artW = pixelW * artScale
  const artH = pixelH * artScale
  const artPanelX = pagePadding, artPanelY = pagePadding
  const artPanelW = sheetWidth - pagePadding * 2
  const artPanelH = artH + coordGutter * 2 + 28
  const artBoxW = artW + coordGutter * 2
  const artBoxX = artPanelX + Math.floor((artPanelW - artBoxW) / 2)
  const artBoxY = artPanelY + 14
  const artX = artBoxX + coordGutter
  const artY = artBoxY + coordGutter
  const xMarks = buildPatternCoordinateMarks(pixelW, artScale)
  const yMarks = buildPatternCoordinateMarks(pixelH, artScale)
  const axisFontSize = Math.max(12, Math.min(16, Math.round(artScale * 0.6)))
  const legendColumns = Math.min(Math.max(1, usage.length || 1), getPatternLegendColumnCount(usage.length))
  const legendColumnGap = 18
  const legendHeaderHeight = 46
  const legendRowHeight = 44
  const legendPanelX = pagePadding
  const legendPanelY = artPanelY + artPanelH + sectionGap
  const legendPanelW = sheetWidth - pagePadding * 2
  const legendContentPadding = 24
  const legendColumnWidth = Math.floor((legendPanelW - legendContentPadding * 2 - legendColumnGap * Math.max(0, legendColumns - 1)) / legendColumns)
  const rowsPerColumn = Math.max(1, Math.ceil(Math.max(usage.length, 1) / legendColumns))
  const legendPanelH = legendHeaderHeight + rowsPerColumn * legendRowHeight + 26
  const sheetHeight = legendPanelY + legendPanelH + pagePadding
  const canvas = document.createElement('canvas')
  canvas.width = sheetWidth; canvas.height = sheetHeight
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, sheetWidth, sheetHeight)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(artPanelX, artPanelY, artPanelW, artPanelH)
  ctx.fillRect(legendPanelX, legendPanelY, legendPanelW, legendPanelH)
  ctx.strokeStyle = '#dbe5f1'; ctx.lineWidth = 2
  ctx.strokeRect(artPanelX, artPanelY, artPanelW, artPanelH)
  ctx.strokeRect(legendPanelX, legendPanelY, legendPanelW, legendPanelH)
  ctx.fillStyle = '#eef4ff'; ctx.fillRect(artBoxX, artBoxY, artBoxW, artH + coordGutter * 2)
  ctx.fillStyle = '#ffffff'; ctx.fillRect(artX, artY, artW, artH)
  ctx.strokeStyle = '#aac0da'; ctx.lineWidth = 2; ctx.strokeRect(artX, artY, artW, artH)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(modelCanvas, artX, artY, artW, artH)
  if (artScale >= 6) {
    ctx.save(); ctx.strokeStyle = 'rgba(15,23,42,0.16)'; ctx.lineWidth = 1; ctx.beginPath()
    for (let x = 0; x <= pixelW; x++) { const dx = artX + x * artScale + 0.5; ctx.moveTo(dx, artY); ctx.lineTo(dx, artY + artH) }
    for (let y = 0; y <= pixelH; y++) { const dy = artY + y * artScale + 0.5; ctx.moveTo(artX, dy); ctx.lineTo(artX + artW, dy) }
    ctx.stroke(); ctx.restore()
  }
  ctx.save()
  ctx.fillStyle = '#344054'; ctx.strokeStyle = 'rgba(15,23,42,0.24)'; ctx.lineWidth = 1
  ctx.font = `700 ${axisFontSize}px "IBM Plex Sans", "PingFang SC", sans-serif`
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  xMarks.forEach((index) => {
    const cx = artX + index * artScale + artScale / 2
    const label = String(index + 1)
    ctx.fillText(label, cx, artY - coordGutter / 2)
    ctx.fillText(label, cx, artY + artH + coordGutter / 2)
    ctx.beginPath(); ctx.moveTo(cx + 0.5, artY - 10); ctx.lineTo(cx + 0.5, artY)
    ctx.moveTo(cx + 0.5, artY + artH); ctx.lineTo(cx + 0.5, artY + artH + 10); ctx.stroke()
  })
  yMarks.forEach((index) => {
    const cy = artY + index * artScale + artScale / 2
    const label = String(index + 1)
    ctx.textAlign = 'right'; ctx.fillText(label, artX - 12, cy)
    ctx.textAlign = 'left'; ctx.fillText(label, artX + artW + 12, cy)
    ctx.beginPath(); ctx.moveTo(artX - 10, cy + 0.5); ctx.lineTo(artX, cy + 0.5)
    ctx.moveTo(artX + artW, cy + 0.5); ctx.lineTo(artX + artW + 10, cy + 0.5); ctx.stroke()
  })
  ctx.restore()
  ctx.fillStyle = '#0f172a'; ctx.font = '700 20px "IBM Plex Sans","PingFang SC",sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  ctx.fillText(`${selectedBrand} 配色数量`, legendPanelX + 24, legendPanelY + 30)
  ctx.textAlign = 'right'; ctx.font = '500 15px "IBM Plex Sans","PingFang SC",sans-serif'; ctx.fillStyle = '#52647d'
  ctx.fillText(`${usage.length} 色 · ${total.toLocaleString('zh-CN')} 颗`, legendPanelX + legendPanelW - 24, legendPanelY + 30)
  ctx.textAlign = 'left'
  if (!usage.length) {
    ctx.fillStyle = '#667085'; ctx.font = '500 16px "IBM Plex Sans","PingFang SC",sans-serif'
    ctx.fillText('当前图纸没有可统计的颜色。', legendPanelX + 24, legendPanelY + legendHeaderHeight + 18)
    return canvasToPngBlob(canvas)
  }
  usage.forEach((item, index) => {
    const col = Math.floor(index / rowsPerColumn)
    const row = index % rowsPerColumn
    const x = legendPanelX + legendContentPadding + col * (legendColumnWidth + legendColumnGap)
    const y = legendPanelY + legendHeaderHeight + row * legendRowHeight
    const label = item.codes[selectedBrand] || item.hex
    ctx.fillStyle = item.hex; ctx.fillRect(x, y + 10, 22, 22)
    ctx.strokeStyle = 'rgba(15,23,42,0.18)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 10.5, 22, 22)
    ctx.fillStyle = '#101828'; ctx.font = '700 17px "IBM Plex Sans","PingFang SC",sans-serif'
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
    ctx.fillText(label, x + 34, y + 21, Math.max(80, legendColumnWidth - 140))
    ctx.textAlign = 'right'; ctx.fillStyle = '#0b4fb7'
    ctx.fillText(`${item.count.toLocaleString('zh-CN')} 颗`, x + legendColumnWidth - 4, y + 21)
    ctx.textAlign = 'left'; ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x, y + legendRowHeight - 1.5); ctx.lineTo(x + legendColumnWidth, y + legendRowHeight - 1.5); ctx.stroke()
  })
  return canvasToPngBlob(canvas)
}
