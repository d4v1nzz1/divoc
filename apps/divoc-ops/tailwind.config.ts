import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'divoc-navy':   '#0B1B2B',
        'divoc-navy-2': '#13293D',
        'divoc-navy-3': '#1C3A52',
        'divoc-gold':   '#C9A961',
        'divoc-gold-2': '#B8954A',
        'divoc-sand':   '#F5F1E8',
        'divoc-ink':     '#0F172A',
        'divoc-electric': '#1565C0',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        lux:  '0 10px 40px -10px rgba(11,27,43,0.25)',
        gold: '0 4px 20px -4px rgba(201,169,97,0.35)',
      },
      keyframes: {
        'fade-in-up': {
          '0%':   { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.4s ease-out both',
      },
    },
  },
  plugins: [],
} satisfies Config
