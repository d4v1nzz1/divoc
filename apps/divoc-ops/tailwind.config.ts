import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

/**
 * Back-office Tailwind config.
 *
 * Colours, shadows, motion, opacity, safe-area spacing and breakpoints all come
 * from the shared preset (`@divoc/ui-tokens`), which adopted this app's values
 * verbatim — so nothing below needed renaming. What stays here is only what the
 * preset deliberately does not provide at this app's current value:
 *
 *  - `fontFamily.display` — Playfair Display, live in every page title, modal
 *    and drawer. The preset points `display` at the sans stack on purpose until
 *    decision D-02 (brand typeface) is settled; dropping the override here would
 *    change the typeface of the whole app.
 *  - `fontFamily.sans` — the preset adds `system-ui` before the generic
 *    fallback. Kept local so the resolved font stack does not change.
 *
 * NOTE: the third `content` entry means this config also generates the CSS for
 * the shared `@divoc/ui` components as they render inside this app. Do not
 * remove it, and check `packages/ui/src` before deleting any token here.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  presets: [preset],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Playfair Display"', 'serif'],
        /**
         * JetBrains Mono lives here, not in the preset: `ui-context.md` prescribes
         * it for `divochub.com` alone, and `font-mono` is used 38 times in this
         * app for IDs, folios and codes. The font is not loaded yet (R-24), so
         * today this resolves to the same stack as everywhere else — the name is
         * declared so that self-hosting it later is a one-line change.
         */
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config
