export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.trim().toUpperCase().replace('#', '')
  return [
    parseInt(normalized.slice(0, 2), 16) || 0,
    parseInt(normalized.slice(2, 4), 16) || 0,
    parseInt(normalized.slice(4, 6), 16) || 0,
  ]
}

export function normalizeHex(hex: string): string {
  return String(hex || '').trim().toUpperCase()
}

export function rgbToKey(r: number, g: number, b: number): number {
  return (((r & 255) << 16) | ((g & 255) << 8) | (b & 255)) >>> 0
}
