import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

/**
 * `cdivoc-web` consumes the shared preset (`@divoc/ui-tokens`). Every colour this
 * app used to declare locally — `divoc-navy`, `divoc-navy-2`, `divoc-navy-3`,
 * `divoc-gold`, `divoc-gold-2`, `divoc-sand`, `divoc-ink`, `divoc-electric` —
 * and both shadows (`lux`, `gold`) now come from the preset at byte-identical
 * values, so they are deleted here rather than duplicated. This app's values were
 * the canonical ones the preset adopted, so nothing changed name or hex.
 *
 * What remains below is only what would otherwise change on screen. Per the
 * preset's ownership rule, no `divoc-*` name may be declared here.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  /**
   * The assertion is a variance-only accommodation, not a behavioural one: the
   * preset declares its theme with `readonly` structural types (it is
   * deliberately dependency-free and does not import `tailwindcss`), and a
   * `readonly string[]` is not assignable to Tailwind's mutable `string[]`.
   * The runtime shape is exactly what `Config` expects.
   */
  presets: [preset],
  theme: {
    extend: {
      fontFamily: {
        /**
         * Playfair Display, kept deliberately. The preset resolves `display` to
         * the sans stack as a safe default until decision D-02 (brand typeface)
         * lands; this is the marketing site, where the serif display face is the
         * most defensible, so it is overridden back. Remove only when D-02 says
         * so. `src/index.css` also hard-codes `.font-display` in the utilities
         * layer — both must move together.
         */
        display: ['"Playfair Display"', 'serif'],
        /**
         * The preset's `sans` adds `system-ui` before the generic fallback
         * (its one intentional deviation, README caveat 3). That would change
         * what renders while Inter loads, so this wiring keeps the current
         * stack. Adopt the preset's value as a separate, visible change.
         */
      },
    },
  },
  plugins: [],
} satisfies Config
