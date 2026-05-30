import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'divoc-navy':   '#0B1B2B',
        'divoc-navy-2': '#13293D',
        'divoc-gold':   '#C9A961',
        'divoc-gold-2': '#B8954A',
        'divoc-sand':   '#F5F1E8',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'serif'],
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config
