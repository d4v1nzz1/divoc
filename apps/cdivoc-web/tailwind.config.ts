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
  /**
   * The `cdivoc-*` names below are this app's own namespace, which is what the
   * preset's ownership rule allows an app to declare locally. They carry the
   * geometry and type scale of the marketing site's visual system; every colour
   * still comes from the preset, so this file introduces no new hex value.
   *
   * `fontFamily.display` is deliberately absent. It used to override the preset
   * back to Playfair Display; the display face is now the preset's sans stack
   * (Roboto), set at weight 400 in the sizes below. `src/index.css` dropped its
   * matching `.font-display` utility in the same change — the two were wired
   * together and had to move together.
   */
  theme: {
    extend: {
      /** Content column. The preset stops at Tailwind's `7xl` (1280px). */
      maxWidth: {
        'cdivoc-page': '1200px',
      },
      /**
       * Radius is what separates surfaces here, since this system carries no
       * shadow at all: a card is legible as a card because of its corner, not
       * because it floats. Tailwind's default scale tops out at 24px
       * (`rounded-3xl`), well short of the 36px a card needs.
       */
      borderRadius: {
        'cdivoc-card': '36px',
        'cdivoc-badge': '20px',
        'cdivoc-input': '16px',
        'cdivoc-btn': '12px',
        'cdivoc-pill': '16px',
      },
      /** Vertical rhythm between sections. */
      spacing: {
        'cdivoc-section': '80px',
        'cdivoc-section-lg': '100px',
        'cdivoc-hero': '160px',
      },
      /**
       * Type scale. Line height and tracking travel with the size so a heading
       * cannot be set without them, and every `display` step pins
       * `fontWeight: 400` for the same reason: on a display face, bold is the one
       * thing that breaks the look.
       *
       * The ramp runs 36 / 56 / 96 / 120. Spanish headlines run longer than the
       * English ones the reference scale was measured against, which is why it
       * reaches down to 36px for narrow viewports and why the hero tops out at
       * `cdivoc-display-md`. `cdivoc-display` (120px) is unused today; it is here
       * for a short headline that can carry it.
       */
      fontSize: {
        'cdivoc-display': ['120px', { lineHeight: '1.1', letterSpacing: '-0.002em', fontWeight: '400' }],
        'cdivoc-display-md': ['96px', { lineHeight: '1.1', letterSpacing: '-0.002em', fontWeight: '400' }],
        'cdivoc-display-sm': ['56px', { lineHeight: '1.1', letterSpacing: '-0.002em', fontWeight: '400' }],
        'cdivoc-display-xs': ['36px', { lineHeight: '1.15', letterSpacing: '-0.002em', fontWeight: '400' }],
        'cdivoc-heading-lg': ['40px', { lineHeight: '1.2', letterSpacing: '-0.001em', fontWeight: '700' }],
        'cdivoc-heading': ['30px', { lineHeight: '1.25', letterSpacing: '-0.001em' }],
        'cdivoc-heading-sm': ['23px', { lineHeight: '1.28', fontWeight: '700' }],
        'cdivoc-subheading': ['20px', { lineHeight: '1.5' }],
        'cdivoc-body': ['16px', { lineHeight: '1.5', letterSpacing: '-0.002em' }],
        'cdivoc-body-sm': ['14px', { lineHeight: '1.4', letterSpacing: '0.010em' }],
        /** Eyebrows and micro-labels: uppercase, so the tracking opens up. */
        'cdivoc-caption': ['12px', { lineHeight: '1.5', letterSpacing: '0.050em' }],
      },
    },
  },
  plugins: [],
} satisfies Config
