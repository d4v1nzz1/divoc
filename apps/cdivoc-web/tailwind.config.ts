import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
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
      },
      boxShadow: {
        lux:  '0 10px 40px -10px rgba(11,27,43,0.25)',
        gold: '0 4px 20px -4px rgba(201,169,97,0.35)',
      },
    },
  },
  plugins: [],
} satisfies Config
