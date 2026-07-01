'use client'
import { Clock, Hash, Maximize2, Palette } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'

interface MetricsRowProps {
  size: string
  scale: string
  colors: string
  ms: string
}

type MetricId = 'outputSize' | 'detectScale' | 'colors' | 'processTime'

const ICONS: Record<MetricId, LucideIcon> = {
  outputSize: Maximize2,
  detectScale: Hash,
  colors: Palette,
  processTime: Clock,
}

export function MetricsRow({ size, scale, colors, ms }: MetricsRowProps) {
  const { t } = useI18n()
  const metrics: { id: MetricId; v: string }[] = [
    { id: 'outputSize', v: size },
    { id: 'detectScale', v: scale },
    { id: 'colors', v: colors },
    { id: 'processTime', v: ms },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(({ id, v }) => {
        const Icon = ICONS[id]
        return (
          <div key={id} className="geist-panel flex flex-col gap-2 p-4">
            <div className="flex items-center gap-1.5 text-gray-700">
              <Icon className="h-3.5 w-3.5" aria-hidden />
              <span className="t-label-12">{t.metrics[id]}</span>
            </div>
            <div className="truncate font-mono text-[18px] font-normal leading-6 tabular-nums text-gray-1000" title={v}>
              {v}
            </div>
          </div>
        )
      })}
    </div>
  )
}
