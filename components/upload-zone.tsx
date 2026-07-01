'use client'
import React, { useRef, useCallback, useEffect } from 'react'
import { ImageUp, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/components/i18n-provider'

interface UploadZoneProps {
  onFile: (file: File) => void
  isDragging: boolean
  setIsDragging: (v: boolean) => void
  previewSrc?: string
  previewName?: string
}

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="t-mono-12 inline-flex items-center rounded-md border border-gray-alpha-400 bg-background-200 px-1.5 py-0.5 text-gray-900">
    {children}
  </kbd>
)

export function UploadZone({ onFile, isDragging, setIsDragging, previewSrc, previewName }: UploadZoneProps) {
  const { t } = useI18n()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback((file: File) => onFile(file), [onFile])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) handleFile(file)
  }, [handleFile, setIsDragging])

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    e.target.value = ''
  }, [handleFile])

  const openPicker = useCallback(() => fileInputRef.current?.click(), [])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? [])
      const imageItem = items.find((item) => item.type.startsWith('image/'))
      if (!imageItem) return
      e.preventDefault()
      const file = imageItem.getAsFile()
      if (file) handleFile(file)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [handleFile])

  const hasPreview = !!previewSrc

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={openPicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openPicker()
        }
      }}
      aria-label={hasPreview ? t.upload.changeAria : t.upload.selectAria}
      className={cn(
        'focus-ring group flex cursor-pointer flex-col rounded-xl border border-dashed border-gray-alpha-500 bg-background-200 transition-colors duration-150 ease-geist hover:border-gray-alpha-600 hover:bg-gray-alpha-100',
        hasPreview ? 'items-stretch gap-2 p-3' : 'items-center gap-3 px-4 py-7 text-center',
        isDragging && 'border-blue-700 bg-blue-100',
      )}
      onDragEnter={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={(e) => { e.preventDefault(); setIsDragging(false) }}
      onDrop={handleDrop}
    >
      {hasPreview ? (
        <>
          <div className="checkerboard flex min-h-[110px] items-center justify-center rounded-md border border-gray-alpha-300 p-2">
            <img
              src={previewSrc}
              alt={t.upload.sourceAlt}
              className="max-h-[170px] max-w-full rounded-sm object-contain"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="t-label-13 min-w-0 truncate text-gray-1000" title={previewName}>
              {previewName || t.upload.imageSelected}
            </span>
            <span className="t-button-12 inline-flex shrink-0 items-center gap-1 text-blue-700">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {t.upload.change}
            </span>
          </div>
          <p className="t-copy-13 text-gray-700">{t.upload.changeHintPre}<Kbd>⌘V</Kbd>{t.upload.changeHintPost}</p>
        </>
      ) : (
        <>
          <span
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full border border-gray-alpha-400 bg-background-100 text-gray-900 transition-colors duration-150 ease-geist group-hover:text-gray-1000',
              isDragging && 'border-blue-700 text-blue-700',
            )}
          >
            <ImageUp className="h-5 w-5" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <p className="t-label-14 text-gray-1000">
              {t.upload.dropPre}<span className="text-blue-700">{t.upload.dropAction}</span>
            </p>
            <p className="t-copy-13 text-gray-900">
              {t.upload.pasteHintPre} <Kbd>⌘V</Kbd> / <Kbd>Ctrl V</Kbd> {t.upload.pasteHintPost}
            </p>
            <p className="t-copy-13 text-gray-700">{t.upload.formats}</p>
          </div>
        </>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleChange}
      />
    </div>
  )
}
