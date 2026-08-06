import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'divoc-navy':   '#0B1B2B',
        'divoc-navy-2': '#0c0e14',
        'divoc-surface':'#151820',
        'divoc-gold':   '#C9A961',
        'divoc-gold-2': '#B8954A',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 4px 20px -4px rgba(201,169,97,0.35)',
      },
      // Own keyframe for the trip-assigned/cancelled banner. The previous
      // `animate-in slide-in-from-top` classes belong to `tailwindcss-animate`,
      // which is not installed here, so they compiled to nothing.
      keyframes: {
        'slide-in-top': {
          '0%':   { opacity: '0', transform: 'translateY(-1rem)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'slide-in-top': 'slide-in-top 300ms ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config
