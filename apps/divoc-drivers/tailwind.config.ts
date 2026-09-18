import type { Config } from 'tailwindcss'
import preset from '@divoc/ui-tokens/tailwind-preset'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // Shared design tokens (SIS-06). Everything this app used to redeclare by
  // copy-paste — `divoc-navy`, `divoc-gold`, `divoc-gold-2`, `shadow-gold`,
  // the Inter stack — now comes from here at a byte-identical value.
  // `divoc-navy-2` did NOT: this app meant `#0c0e14` by it while the other
  // three meant `#13293D` (collision R-02). The value lives on in the preset
  // as `divoc-carbon`, and every usage in this app was renamed to match.
  // `as Partial<Config>`: the preset types its own theme deeply `readonly` (it
  // is shared data, not any app's to mutate) while Tailwind's `Config` is
  // mutable. The runtime object is exactly what Tailwind expects — verified by
  // compiling this config with the tailwindcss CLI.
  presets: [preset],
  theme: {
    extend: {
      fontFamily: { sans: ['Arial', 'sans-serif'] },
      colors: {
        // Raised surface of the charcoal dark theme (`--bg-surface`,
        // ui-context.md:145). Kept app-local for now. The preset carries the
        // same value semantically as `dark-driver-surface-raised`; migrating
        // the 29 usages to that name is a follow-up with zero pixel change,
        // and it is what would retire the last `divoc-*` name declared outside
        // the preset (README, "Ownership").
        'divoc-surface': '#151820',
        // Official DIVOC blue, used by the redesigned trip lists.
        'driver-blue': '#004D78',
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
