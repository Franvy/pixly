import type { Metadata } from 'next'
import './globals.css'
import { I18nProvider } from '@/components/i18n-provider'

export const metadata: Metadata = {
  title: 'Pixly · 像素修复引擎',
  description: '高性能像素图修复服务 · Geist 设计系统',
}

// Set the theme class before paint to avoid a flash of the wrong theme.
const themeBootstrap = `(function(){try{var s=localStorage.getItem('theme');var m=window.matchMedia('(prefers-color-scheme: dark)').matches;var d=s?s==='dark':m;document.documentElement.classList.toggle('dark',d);}catch(e){}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body className="min-h-screen bg-background-200 text-gray-1000 antialiased">
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  )
}
