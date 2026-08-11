import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

/**
 * `midivoc-client` consumes the shared preset (`@divoc/ui-tokens`), which owns
 * every `divoc-*` colour name and the `lux` / `gold` elevation. The seven colour
 * tokens and two shadows this file used to declare were byte-identical to the
 * preset's and are therefore gone; nothing about the compiled output changed.
 *
 * The third content entry is load-bearing: this config also generates the CSS
 * for the `@divoc/ui` components this app renders (ItineraryBuilder,
 * LocationAutocomplete, DueDateCalendar, …). Removing it, or removing a token
 * those components reference, breaks their styling here and nowhere else, with
 * no error from typecheck or build.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  presets: [preset],
  theme: {
    extend: {
      /**
       * App-local on purpose — these are NOT the preset's values.
       *
       * The preset resolves `display` to the Inter stack, deliberately, until
       * D-02 settles the brand typeface (see its comment on `fontFamily`), and
       * its `sans` carries a `system-ui` fallback this app does not. Adopting
       * either would change rendered type on every screen of this app, which is
       * outside the scope of wiring up the preset. When D-02 lands, this block
       * is the one thing to revisit.
       */
      fontFamily: {
        display: ['"Playfair Display"', 'serif'],
      },
    },
  },
  plugins: [],
} satisfies Config
