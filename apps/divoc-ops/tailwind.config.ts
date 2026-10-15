import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

/** Readable Ops scale; the font family comes from the shared Roboto preset. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  presets: [preset],
  theme: {
    extend: {
      colors: {
        // Strong secondary text remains readable over the blue page gradient.
        content: { secondary: '#475569' },
        'ops-blue': '#004D78',
      },
      fontSize: {
        xs: ['0.875rem', { lineHeight: '1.25rem' }],
        sm: ['1rem', { lineHeight: '1.5rem' }],
        'ops-page': ['1.875rem', { lineHeight: '2.25rem', fontWeight: '700' }],
        'ops-section': ['1.375rem', { lineHeight: '1.875rem', fontWeight: '700' }],
        'ops-panel': ['1.125rem', { lineHeight: '1.5rem', fontWeight: '700' }],
        'ops-body': ['1rem', { lineHeight: '1.5rem', fontWeight: '400' }],
        'ops-control': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '600' }],
        'ops-nav': ['0.9375rem', { lineHeight: '1.375rem', fontWeight: '400' }],
        'ops-label': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '600' }],
        'ops-caption': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '400' }],
        'ops-metric': ['2.125rem', { lineHeight: '2.5rem', fontWeight: '700' }],
      },
    },
  },
  plugins: [],
} satisfies Config
