'use client'
import React from 'react'
import { AlertCircle, CheckCircle2, Download, Info, Loader2, RotateCcw, Sparkles, Wand2 } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { UploadZone } from '@/components/upload-zone'
import { useI18n } from '@/components/i18n-provider'
import type { RepairOptions } from '@/lib/types'

interface ControlPanelProps {
  options: RepairOptions
  onChange: (patch: Partial<RepairOptions>) => void
  onSubmit: () => void
  onDownload: () => void
  onDownload1024: () => void
  onReset: () => void
  isLoading: boolean
  canDownload: boolean
  statusText: string
  statusKind: '' | 'ok' | 'error'
  onFile: (file: File) => void
  isDragging: boolean
  setIsDragging: (v: boolean) => void
  previewSrc?: string
  previewName?: string
}

const FIELD = 'flex flex-col gap-1.5'
const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <div className="t-label-12 font-medium uppercase tracking-wide text-gray-700">{children}</div>
)

const PRESETS = ['fast', 'quality', 'strict'] as const

export function ControlPanel({
  options, onChange, onSubmit, onDownload, onDownload1024, onReset,
  isLoading, canDownload, statusText, statusKind, onFile, isDragging, setIsDragging,
  previewSrc, previewName,
}: ControlPanelProps) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-4">
      <UploadZone onFile={onFile} isDragging={isDragging} setIsDragging={setIsDragging} previewSrc={previewSrc} previewName={previewName} />

      {/* Presets */}
      <div className="flex flex-col gap-2">
        <SectionLabel>{t.sections.presets}</SectionLabel>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((key) => (
            <Button key={key} variant="secondary" size="sm" onClick={() => applyPreset(key, onChange)}>
              {t.presets[key]}
            </Button>
          ))}
        </div>
      </div>

      {/* Parameters */}
      <div className="flex flex-col gap-3">
        <SectionLabel>{t.sections.detection}</SectionLabel>

        <div className="grid grid-cols-2 gap-3">
          <div className={FIELD}>
            <Label htmlFor="maxColors">{t.fields.maxColors}</Label>
            <Input id="maxColors" type="number" min={2} max={256} value={options.maxColors}
              onChange={(e) => onChange({ maxColors: parseInt(e.target.value) || 32 })} />
          </div>
          <div className={FIELD}>
            <Label htmlFor="manualScale">{t.fields.pixelBlock}</Label>
            <Input id="manualScale" type="number" min={0} value={options.manualScale}
              onChange={(e) => onChange({ manualScale: parseInt(e.target.value) || 0 })} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className={FIELD}>
            <Label>{t.fields.detectMethod}</Label>
            <Select value={options.detectMethod} onValueChange={(v) => onChange({ detectMethod: v as RepairOptions['detectMethod'] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">{t.detectOptions.auto}</SelectItem>
                <SelectItem value="runs">{t.detectOptions.runs}</SelectItem>
                <SelectItem value="edge">{t.detectOptions.edge}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className={FIELD}>
            <Label>{t.fields.edgeStrategy}</Label>
            <Select value={options.edgeDetectMethod} onValueChange={(v) => onChange({ edgeDetectMethod: v as RepairOptions['edgeDetectMethod'] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tiled">{t.edgeOptions.tiled}</SelectItem>
                <SelectItem value="legacy">{t.edgeOptions.legacy}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className={FIELD}>
          <Label>{t.fields.downscaleMethod}</Label>
          <Select value={options.downscaleMethod} onValueChange={(v) => onChange({ downscaleMethod: v as RepairOptions['downscaleMethod'] })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="dominant">{t.downscaleOptions.dominant}</SelectItem>
              <SelectItem value="median">{t.downscaleOptions.median}</SelectItem>
              <SelectItem value="mode">{t.downscaleOptions.mode}</SelectItem>
              <SelectItem value="mean">{t.downscaleOptions.mean}</SelectItem>
              <SelectItem value="domMean">{t.downscaleOptions.domMean}</SelectItem>
              <SelectItem value="nearest">{t.downscaleOptions.nearest}</SelectItem>
              <SelectItem value="content-adaptive">{t.downscaleOptions.contentAdaptive}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className={FIELD}>
            <Label htmlFor="domMean">{t.fields.dominantThreshold}</Label>
            <Input id="domMean" type="number" min={0} max={1} step={0.01} value={options.domMeanThreshold}
              onChange={(e) => onChange({ domMeanThreshold: parseFloat(e.target.value) || 0.15 })} />
          </div>
          <div className={FIELD}>
            <Label htmlFor="alphaThreshold">{t.fields.alphaThreshold}</Label>
            <Input id="alphaThreshold" type="number" min={0} max={255} value={options.alphaThreshold}
              onChange={(e) => onChange({ alphaThreshold: parseInt(e.target.value) || 128 })} />
          </div>
        </div>

        <div className={FIELD}>
          <Label htmlFor="fixedPalette">{t.fields.fixedPalette}</Label>
          <Input id="fixedPalette" type="text" placeholder="#000000, #FFFFFF, #E46B12" value={options.fixedPalette}
            onChange={(e) => onChange({ fixedPalette: e.target.value })} />
        </div>
      </div>

      {/* Cleanup toggles */}
      <div className="flex flex-col gap-2">
        <SectionLabel>{t.sections.cleanup}</SectionLabel>
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-gray-alpha-300 bg-background-200 p-3">
          {(['autoColorCount', 'snapGrid', 'cleanupMorph', 'cleanupJaggy'] as const).map((key) => (
            <label key={key} className="t-label-13 flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-gray-900 transition-colors duration-150 ease-geist hover:bg-gray-alpha-100">
              <Checkbox checked={options[key]} onCheckedChange={(v) => onChange({ [key]: !!v })} />
              {t.cleanup[key]}
            </label>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2">
        <Button onClick={onSubmit} disabled={isLoading} size="lg">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          {isLoading ? t.actions.repairing : t.actions.repair}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onDownload} disabled={!canDownload}>
            <Download className="h-4 w-4" /> PNG
          </Button>
          <Button variant="secondary" onClick={onDownload1024} disabled={!canDownload}>
            <Sparkles className="h-4 w-4" /> 1024 px
          </Button>
        </div>
        <Button variant="ghost" onClick={onReset}>
          <RotateCcw className="h-4 w-4" /> {t.actions.reset}
        </Button>
      </div>

      <StatusLine text={statusText} kind={statusKind} loading={isLoading} />
    </div>
  )
}

function StatusLine({ text, kind, loading }: { text: string; kind: '' | 'ok' | 'error'; loading: boolean }) {
  if (!text) return null
  const Icon = loading ? Loader2 : kind === 'ok' ? CheckCircle2 : kind === 'error' ? AlertCircle : Info
  const tone =
    kind === 'ok' ? 'text-green-900' : kind === 'error' ? 'text-red-900' : 'text-gray-900'
  return (
    <div className={`t-copy-13 flex items-start gap-2 ${tone}`} role="status" aria-live="polite">
      <Icon className={`mt-px h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden />
      <span className="min-h-[18px]">{text}</span>
    </div>
  )
}

function applyPreset(type: 'fast' | 'quality' | 'strict', onChange: (p: Partial<RepairOptions>) => void) {
  if (type === 'fast') {
    onChange({ detectMethod: 'auto', edgeDetectMethod: 'tiled', downscaleMethod: 'dominant', maxColors: 24, autoColorCount: true, cleanupMorph: false, cleanupJaggy: true })
  } else if (type === 'quality') {
    onChange({ detectMethod: 'edge', edgeDetectMethod: 'tiled', downscaleMethod: 'content-adaptive', maxColors: 32, autoColorCount: false, cleanupMorph: true, cleanupJaggy: true })
  } else {
    onChange({ detectMethod: 'auto', edgeDetectMethod: 'tiled', downscaleMethod: 'dominant', maxColors: 16, domMeanThreshold: 0.15, manualScale: 0, alphaThreshold: 128, fixedPalette: '', autoColorCount: false, snapGrid: true, cleanupMorph: false, cleanupJaggy: true })
  }
}
