'use client'
import { FileDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/components/i18n-provider'
import type { BrandUsageItem } from '@/lib/types'

interface BrandStatsProps {
  brands: string[]
  selectedBrand: string
  onSelectBrand: (brand: string) => void
  usage: BrandUsageItem[]
  onExport: () => void
  canExport: boolean
  meta: string
}

export function BrandStats({ brands, selectedBrand, onSelectBrand, usage, onExport, canExport, meta }: BrandStatsProps) {
  const { t } = useI18n()
  const total = usage.reduce((s, i) => s + i.count, 0)
  const summary = usage.length
    ? t.brand.summary(selectedBrand, usage.length, total.toLocaleString(t.numberLocale))
    : selectedBrand ? t.brand.summaryPendingBrand(selectedBrand) : t.brand.summaryPending

  return (
    <section className="geist-panel overflow-hidden">
      <header className="geist-panel-header">
        <h2 className="t-heading-14 text-gray-1000">{t.brand.title}</h2>
        <Button variant="secondary" size="sm" onClick={onExport} disabled={!canExport}>
          <FileDown className="h-4 w-4" /> {t.brand.export}
        </Button>
      </header>

      <div className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-2">
          <div className="t-label-12 font-medium uppercase tracking-wide text-gray-700">{t.brand.brandLabel}</div>
          <div className="flex flex-wrap gap-2">
            {!brands.length ? (
              <div className="t-copy-13 rounded-md border border-dashed border-gray-alpha-400 px-3 py-1.5 text-gray-700">
                {t.brand.dataUnavailable}
              </div>
            ) : brands.map((brand) => (
              <Button
                key={brand}
                variant={brand === selectedBrand ? 'active' : 'secondary'}
                size="sm"
                onClick={() => onSelectBrand(brand)}
              >
                {brand}
              </Button>
            ))}
          </div>
        </div>

        <p className="t-copy-13 text-gray-900">
          {t.brand.note}
        </p>

        <div className="t-label-14 rounded-md border border-gray-alpha-300 bg-background-200 px-3 py-2 text-gray-1000">
          {summary}
        </div>

        <div className="flex max-h-[680px] flex-col gap-2 overflow-auto">
          {!usage.length ? (
            <div className="t-copy-13 rounded-xl border border-dashed border-gray-alpha-400 bg-background-200 px-3 py-4 text-center text-gray-700">
              {t.brand.waiting}
            </div>
          ) : usage.map((item) => {
            const code = (selectedBrand && item.codes[selectedBrand]) || item.hex
            return (
              <div key={item.hex} className="grid grid-cols-[20px_1fr_auto] items-center gap-3 rounded-xl border border-gray-alpha-300 bg-background-100 px-3 py-2.5">
                <div className="h-5 w-5 rounded-md border border-gray-alpha-400" style={{ background: item.hex }} />
                <div className="min-w-0">
                  <div className="t-label-14 truncate text-gray-1000">{code}</div>
                  {selectedBrand && <div className="t-mono-12 mt-0.5 text-gray-700">{item.hex}</div>}
                </div>
                <div className="t-mono-13 whitespace-nowrap text-gray-1000">{t.brand.pieces(item.count.toLocaleString(t.numberLocale))}</div>
              </div>
            )
          })}
        </div>

        {meta && (
          <div className="t-mono-12 whitespace-pre-wrap rounded-xl border border-gray-alpha-300 bg-background-200 px-3 py-2.5 leading-relaxed text-gray-900">
            {meta}
          </div>
        )}
      </div>
    </section>
  )
}
