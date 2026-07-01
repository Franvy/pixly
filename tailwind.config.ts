import type { Config } from 'tailwindcss'

/** Build a 100–1000 scale that reads from CSS variables (theme-switchable). */
const scale = (name: string) =>
  Object.fromEntries(
    [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((step) => [
      String(step),
      `var(--${name}-${step})`,
    ]),
  )

const config: Config = {
  darkMode: ['class'],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Geist surfaces
        'background-100': 'var(--background-100)',
        'background-200': 'var(--background-200)',
        // Geist scales
        gray: scale('gray'),
        'gray-alpha': scale('gray-alpha'),
        blue: scale('blue'),
        red: scale('red'),
        amber: scale('amber'),
        green: scale('green'),
        teal: scale('teal'),
        purple: scale('purple'),
        pink: scale('pink'),
        // Semantic aliases (so shadcn-style class names still resolve)
        background: 'var(--background-100)',
        foreground: 'var(--gray-1000)',
        border: 'var(--gray-alpha-400)',
        input: 'var(--gray-alpha-400)',
        ring: 'var(--focus-ring-color)',
      },
      fontFamily: {
        sans: ['var(--font-geist-sans)'],
        mono: ['var(--font-geist-mono)'],
      },
      boxShadow: {
        'geist-card': 'var(--shadow-card)',
        'geist-popover': 'var(--shadow-popover)',
        'geist-modal': 'var(--shadow-modal)',
      },
      transitionTimingFunction: {
        // Geist physical easing
        geist: 'cubic-bezier(0.175, 0.885, 0.32, 1.1)',
      },
      borderRadius: {
        // Geist radii: 6px controls · 12px menus/cards · 16px fullscreen
        md: '6px',
        lg: '8px',
        xl: '12px',
        '2xl': '16px',
      },
    },
  },
  plugins: [],
}

export default config
