import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

const arial = ['Arial', 'Helvetica', 'sans-serif']

/** Ops owns its typography; shared components inherit it through this config. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  presets: [preset],
  theme: {
    extend: {
      // Keep legacy family utilities compatible while using Arial throughout Ops.
      fontFamily: { sans: arial, display: arial, serif: arial, mono: arial },
      // Arial ships Regular and Bold, without separate Medium/Semibold faces.
      fontWeight: { medium: '400', semibold: '700' },
      fontSize: {
        'ops-page': ['1.5rem', { lineHeight: '2rem', fontWeight: '700' }],
        'ops-section': ['1.25rem', { lineHeight: '1.75rem', fontWeight: '700' }],
        'ops-panel': ['1.125rem', { lineHeight: '1.5rem', fontWeight: '700' }],
        'ops-body': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '400' }],
        'ops-control': ['0.875rem', { lineHeight: '1.25rem', fontWeight: '700' }],
        'ops-nav': ['0.8125rem', { lineHeight: '1.25rem', fontWeight: '400' }],
        'ops-label': ['0.75rem', { lineHeight: '1rem', fontWeight: '700' }],
        'ops-caption': ['0.75rem', { lineHeight: '1rem', fontWeight: '400' }],
        'ops-metric': ['2rem', { lineHeight: '2.25rem', fontWeight: '700' }],
      },
    },
  },
  plugins: [],
} satisfies Config
