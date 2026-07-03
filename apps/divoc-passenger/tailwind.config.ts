import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'divoc-navy':   '#0B1B2B',
        'divoc-ink':    '#07111C',
        'divoc-panel':  '#111D2A',
        'divoc-panel-2':'#172534',
        'divoc-blue':   '#70A7FF',
        'divoc-gold':   '#C9A961',
        'divoc-gold-2': '#B8954A',
        'divoc-sand':   '#F5F1E8',
      },
      fontFamily: {
        sans:  ['Inter', 'sans-serif'],
        serif: ['"Playfair Display"', 'serif'],
      },
      boxShadow: {
        gold: '0 4px 20px -4px rgba(201,169,97,0.35)',
        lux:  '0 4px 24px -6px rgba(11,27,43,0.10)',
        cockpit: '0 24px 80px -32px rgba(0,0,0,0.72)',
        glow: '0 0 36px rgba(112,167,255,0.16)',
      },
      keyframes: {
        'fade-in-up': {
          '0%':   { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'status-in': {
          '0%': { opacity: '0.45', transform: 'scale(0.985)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%':      { opacity: '0.5' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.35s ease-out both',
        'status-in': 'status-in 0.35s ease-out both',
        'pulse-slow':  'pulse 2s cubic-bezier(0.4,0,0.6,1) infinite',
      },
    },
  },
  plugins: [],
} satisfies Config
