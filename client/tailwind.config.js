/** @type {import('tailwindcss').Config} */
// Every color is a CSS variable (defined for light and dark in app/globals.css),
// so components use one class and the theme decides the value.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: v('brand'), 600: v('brand-600'), 700: v('brand-700'), 50: v('brand-50'), 100: v('brand-100'), 200: v('brand-200'), 300: v('brand-300') },
        ink: { DEFAULT: v('ink'), 2: v('ink-2'), 3: v('ink-3'), muted: v('ink-muted') },
        line: { DEFAULT: v('line'), soft: v('line-soft'), strong: v('line-strong') },
        surface: { DEFAULT: v('surface'), 2: v('surface-2') },
        canvas: v('canvas'),
        ok: { DEFAULT: v('ok'), 50: v('ok-50') },
        warn: { DEFAULT: v('warn'), 50: v('warn-50'), bar: v('warn-bar') },
        info: { DEFAULT: v('info'), 50: v('info-50') },
        amber: { DEFAULT: v('amber'), 50: v('amber-50') },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '20px' },
      boxShadow: {
        card: 'var(--shadow-card)',
        lift: 'var(--shadow-lift)',
        glow: 'var(--shadow-glow)',
        thumb: 'var(--shadow-thumb)',
      },
      letterSpacing: { tightest: '-0.03em' },
    },
  },
  plugins: [],
}
