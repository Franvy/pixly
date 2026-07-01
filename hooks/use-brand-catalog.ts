'use client'
import { useEffect, useState } from 'react'
import type { BrandCatalog, BrandEntry } from '@/lib/types'
import { hexToRgb, normalizeHex, rgbToKey } from '@/lib/color-utils'
import { parseBrandCatalog } from '@/lib/pixel/brands'

const EMPTY: BrandCatalog = {
  brands: [],
  entries: [],
  byHex: new Map(),
  exactMap: new Map(),
  loaded: false,
}

export function useBrandCatalog() {
  const [catalog, setCatalog] = useState<BrandCatalog>(EMPTY)

  useEffect(() => {
    // 改为解析打包进 public/ 的静态 color.txt,彻底去除后端依赖。
    fetch('/color.txt')
      .then((r) => r.text())
      .then((text) => {
        const payload = parseBrandCatalog(text)
        const brands: string[] = Array.isArray(payload?.brands)
          ? payload.brands.map((n: unknown) => String(n || '').trim()).filter(Boolean)
          : []
        const rawColors: unknown[] = Array.isArray(payload?.colors) ? payload.colors : []
        const entries: BrandEntry[] = rawColors
          .map((item: unknown) => {
            if (!item || typeof item !== 'object') return null
            const obj = item as Record<string, unknown>
            const hex = normalizeHex(String(obj.hex || ''))
            if (!/^#[0-9A-F]{6}$/.test(hex)) return null
            const rgb = hexToRgb(hex)
            const codes: Record<string, string> = {}
            if (obj.codes && typeof obj.codes === 'object') {
              for (const [brand, code] of Object.entries(obj.codes as Record<string, unknown>)) {
                const b = String(brand || '').trim()
                const c = String(code || '').trim()
                if (b && c) codes[b] = c
              }
            }
            return { hex, rgb, codes } satisfies BrandEntry
          })
          .filter((e): e is BrandEntry => e !== null)
        const byHex = new Map(entries.map((e) => [e.hex, e]))
        const exactMap = new Map(entries.map((e) => [rgbToKey(e.rgb[0], e.rgb[1], e.rgb[2]), e.hex]))
        setCatalog({ brands, entries, byHex, exactMap, loaded: entries.length > 0 })
      })
      .catch(() => setCatalog(EMPTY))
  }, [])

  return catalog
}
