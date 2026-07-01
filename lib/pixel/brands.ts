// 移植自 Rust `src/brands.rs` 的目录解析(from_str → to_response)。
// 解析 color.txt 文本为 { brands, colors:[{hex, codes}] },与原 /api/brands 响应结构一致。
import { hexFromKey, rgbToU32 } from './util'

export interface BrandCatalogColor {
  hex: string
  codes: Record<string, string>
}

export interface BrandCatalogPayload {
  brands: string[]
  colors: BrandCatalogColor[]
}

/** 解析单引号、逗号分隔的一行,提取所有引号内的字段。 */
function parseQuotedRow(line: string): string[] {
  const values: string[] = []
  let current = ''
  let inQuote = false
  for (const ch of line) {
    if (ch === "'" && inQuote) {
      values.push(current)
      current = ''
      inQuote = false
    } else if (ch === "'") {
      inQuote = true
    } else if (inQuote) {
      current += ch
    }
  }
  if (inQuote) throw new Error('unterminated quoted string')
  return values
}

function parseHexRgb(input: string): [number, number, number] {
  const value = input.trim().replace(/^#+/, '')
  if (value.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(`invalid shared palette color '${input}'`)
  }
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

export function parseBrandCatalog(input: string): BrandCatalogPayload {
  const rows: string[][] = []
  for (const line of input.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.length === 0) continue
    const row = parseQuotedRow(trimmed)
    if (row.length === 0) continue
    rows.push(row)
  }

  if (rows.length < 2) {
    throw new Error(
      'brand color catalog must contain a header and at least one color row',
    )
  }

  const header = rows[0]
  const headerLen = header.length
  if (headerLen < 2) throw new Error('brand color catalog header too short')
  if (header[0].toLowerCase() !== 'color') {
    throw new Error("brand color catalog header must start with 'color'")
  }

  const brands = header.slice(1)
  const colors: BrandCatalogColor[] = []

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (row.length !== headerLen) {
      throw new Error(
        `brand color catalog row ${i + 1} has ${row.length} columns, expected ${headerLen}`,
      )
    }
    const rgb = parseHexRgb(row[0])
    const hex = hexFromKey(rgbToU32(rgb[0], rgb[1], rgb[2]))
    const codes: Record<string, string> = {}
    const rowCodes = row.slice(1)
    for (let b = 0; b < brands.length; b++) {
      codes[brands[b]] = rowCodes[b]
    }
    colors.push({ hex, codes })
  }

  return { brands, colors }
}
