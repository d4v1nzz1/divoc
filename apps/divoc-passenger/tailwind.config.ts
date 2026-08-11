import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

/**
 * Shared tokens come from `@divoc/ui-tokens`. Everything below is what is
 * genuinely specific to the passenger cockpit, or what differs in value from the
 * preset and therefore must stay local so no rendered pixel moves.
 *
 * Note on the collision resolved here (R-01): this app's page background used to
 * be declared as `divoc-ink` `#07111C`, while the same name means `#0F172A` in
 * three other apps. The value is unchanged; it now comes from the preset under
 * the unambiguous name `divoc-night`, and every usage was renamed accordingly.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  presets: [preset],
  theme: {
    extend: {
      colors: {
        /* Passenger dark surfaces. No equivalent in the preset under these names. */
        'divoc-panel':  '#111D2A',
        'divoc-panel-2':'#172534',
      },
      fontFamily: {
        /* Differs from the preset, which inserts `system-ui` before the generic
         * fallback. Kept local so the compiled value is unchanged; adopting the
         * preset stack is a separate, deliberate decision. */
        /* Playfair. The preset reserves the `display` key until D-02 settles the
         * brand typeface, so this app keeps its own family. */
        serif: ['"Playfair Display"', 'serif'],
      },
      boxShadow: {
        /* The preset's `lux` is the majority value
         * `0 10px 40px -10px rgba(11,27,43,0.25)`. This app's is a different,
         * much softer shadow, so it stays local — adopting the preset value
         * would visibly change the design. */
        lux:  '0 4px 24px -6px rgba(11,27,43,0.10)',
        cockpit: '0 24px 80px -32px rgba(0,0,0,0.72)',
        glow: '0 0 36px rgba(112,167,255,0.16)',
      },
      keyframes: {
        /* Local: the preset travels 16px over 0.4s, this app 10px over 0.35s. */
        'fade-in-up': {
          '0%':   { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'status-in': {
          '0%': { opacity: '0.45', transform: 'scale(0.985)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.35s ease-out both',
        'status-in': 'status-in 0.35s ease-out both',
      },
    },
  },
  plugins: [],
} satisfies Config
