'use client'
import React, { useEffect, useSyncExternalStore } from 'react'
import { type Locale, detectLocale, dictionaries } from '@/lib/i18n'

// 模块级外部存储 + useSyncExternalStore:
// - SSR/首帧用 'zh'(与 layout 的 lang="zh-CN" 对齐),避免 hydration 不一致;
// - 客户端快照读 localStorage(用户手动选择优先),否则回退浏览器语言检测;
// - 不在 effect 里 setState,规避 react-hooks/set-state-in-effect。
const STORAGE_KEY = 'locale'
let current: Locale | null = null
const listeners = new Set<() => void>()

function resolve(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'zh' || stored === 'en') return stored
  } catch { /* ignore */ }
  return detectLocale()
}

function getSnapshot(): Locale {
  if (current === null) current = resolve()
  return current
}

function getServerSnapshot(): Locale {
  return 'zh'
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

function setLocale(next: Locale): void {
  if (next === current) return
  current = next
  try { localStorage.setItem(STORAGE_KEY, next) } catch { /* ignore */ }
  listeners.forEach((l) => l())
}

/** 在中/英之间切换,并持久化。供快捷键或未来的可见按钮调用。 */
export function toggleLocale(): void {
  setLocale(getSnapshot() === 'zh' ? 'en' : 'zh')
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return { locale, t: dictionaries[locale] }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const { locale } = useI18n()

  // 同步 <html lang> 与文档标题(纯 DOM 副作用)。
  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
    document.title = dictionaries[locale].appTitle
  }, [locale])

  // 按 “L” 切换语言(在输入框/文本域/下拉内时忽略,和 “D” 切主题一致)。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as Element | null
      if (el && el.closest('input, textarea, select')) return
      if (e.code !== 'KeyL' && e.key.toLowerCase() !== 'l') return
      e.preventDefault()
      toggleLocale()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <>{children}</>
}
