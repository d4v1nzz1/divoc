/**
 * The shared Tailwind preset. This is the single place in the monorepo where a
 * `divoc-*` colour name may be defined (SIS-06, reconciliation section 4.4).
 *
 * Consumed from each app with one line:
 *
 *     // apps/<app>/tailwind.config.ts
 *     presets: [require('@divoc/ui-tokens/tailwind-preset')]
 *
 * From that point on, an app's own `theme.extend` is reserved exclusively for
 * what is legitimately specific to that app, under an app-prefixed name
 * (`passenger-*`, `driver-*`, `ops-*`, …). That rule is what makes a name
 * collision impossible instead of merely unlikely — see README, "Ownership".
 *
 * Deliberately dependency-free: the structural types below are declared locally
 * rather than imported from `tailwindcss`, so this package installs nothing, is
 * typecheckable on its own, and stays portable to the client's homelab. The
 * shapes cover exactly the theme keys this preset sets.
 */

import { brand, dark, neutral } from './primitives'
import { darkStatus, driverDark, light, lightStatus, passengerDark } from './semantic'

/**
 * Minimal structural types for the subset of the Tailwind config we author.
 *
 * These are deliberately MUTABLE (`string[]`, not `readonly string[]`). Tailwind's
 * own `Config` type uses mutable arrays, and TypeScript will not assign a
 * `readonly` array to a mutable one. An earlier `readonly` version of this file
 * forced every consuming app to write its own cast — and the five apps invented
 * three different ones (`as Config`, `as Partial<Config>`, and dodging it via
 * `require()`). The variance belongs here, not repeated in five configs.
 */
type ColorScale = Record<string, string | Record<string, string>>

interface PluginApi {
  addBase: (styles: Record<string, Record<string, string>>) => void
}

interface TailwindPreset {
  theme: {
    extend: {
      colors: Record<string, string | ColorScale>
      fontFamily: Record<string, string[]>
      opacity: Record<string, string>
      spacing: Record<string, string>
      screens: Record<string, string>
      boxShadow: Record<string, string>
      keyframes: Record<string, Record<string, Record<string, string>>>
      animation: Record<string, string>
    }
  }
  plugins: Array<(api: PluginApi) => void>
}

/**
 * Emits the semantic tokens as CSS custom properties (reconciliation 4.2e).
 *
 * Three consumers genuinely need them and cannot use Tailwind classes:
 * imperative CSS in `index.css`, the Leaflet imperative API (`RouteMap.tsx`,
 * `OperationsMap.tsx`, which hardcode hex today) and Recharts.
 *
 * `:root` carries the light theme. A dark app opts in by putting
 * `class="theme-driver"` or `class="theme-passenger"` on `<html>`; nothing is
 * applied automatically, so adopting this is additive and reversible.
 */
function cssVariables({ addBase }: PluginApi): void {
  addBase({
    ':root': {
      '--divoc-surface': light.surface,
      '--divoc-surface-raised': light.surfaceRaised,
      '--divoc-content': light.content,
      '--divoc-content-secondary': light.contentSecondary,
      '--divoc-content-accent': light.contentAccent,
      '--divoc-line': light.line,
      '--divoc-line-control': light.lineControl,
      '--divoc-focus': light.focus,
      '--divoc-status-success': lightStatus.success,
      '--divoc-status-warning': lightStatus.warning,
      '--divoc-status-danger': lightStatus.danger,
      '--divoc-status-info': lightStatus.infoSolid,
      '--divoc-status-neutral': lightStatus.neutral,
    },
    '.theme-driver': {
      '--divoc-surface': driverDark.surface,
      '--divoc-surface-raised': driverDark.surfaceRaised,
      '--divoc-content': driverDark.content,
      '--divoc-content-secondary': driverDark.contentSecondary,
      '--divoc-content-accent': driverDark.contentAccent,
      '--divoc-line': driverDark.line,
      '--divoc-line-control': driverDark.lineControl,
      '--divoc-focus': driverDark.focus,
      '--divoc-status-success': darkStatus.success,
      '--divoc-status-warning': darkStatus.warning,
      '--divoc-status-danger': darkStatus.danger,
      '--divoc-status-info': darkStatus.info,
      '--divoc-status-neutral': darkStatus.neutral,
    },
    '.theme-passenger': {
      '--divoc-surface': passengerDark.surface,
      '--divoc-surface-raised': passengerDark.surfacePanel,
      '--divoc-content': passengerDark.content,
      '--divoc-content-secondary': passengerDark.contentSecondary,
      '--divoc-content-accent': passengerDark.contentAccent,
      '--divoc-line': passengerDark.line,
      '--divoc-line-control': passengerDark.lineControl,
      '--divoc-focus': passengerDark.focus,
      '--divoc-status-success': darkStatus.success,
      '--divoc-status-warning': darkStatus.warning,
      '--divoc-status-danger': darkStatus.danger,
      '--divoc-status-info': darkStatus.info,
      '--divoc-status-neutral': darkStatus.neutral,
    },
  })
}

const preset: TailwindPreset = {
  theme: {
    extend: {
      colors: {
        /* ── Brand primitives. Placeholders pending D-01; see primitives.ts ── */
        'divoc-navy': brand.navy,
        'divoc-navy-2': brand.navy2,
        'divoc-navy-3': brand.navy3,
        'divoc-gold': brand.gold,
        'divoc-gold-2': brand.gold2,
        'divoc-gold-ink': brand.goldInk,
        'divoc-sand': brand.sand,
        'divoc-ink': brand.ink,
        'divoc-electric': brand.electric,
        'divoc-blue': brand.blue,

        /* ── Collision resolution (R-01, R-02). Same pixels, unambiguous names ── */
        'divoc-night': dark.night,
        'divoc-carbon': dark.carbon,

        /* ── Semantic: light theme ────────────────────────────────────────────
         * `content-*` is the text namespace. The only gold that lives in it is
         * `content-accent`, which is the darkened derivative that clears AA. */
        content: {
          DEFAULT: light.content,
          secondary: light.contentSecondary,
          /**
           * Secondary text on a tinted or brand surface, or on one that changes
           * with state. `secondary` clears AA on white and slate-50 only; it
           * fails on sand, slate-100, gray-100, blue-50 and red-50. See
           * `semantic.ts` for the measured table.
           */
          'secondary-on-tint': light.contentSecondaryOnTint,
          accent: light.contentAccent,
          inverse: light.contentInverse,
        },
        surface: {
          DEFAULT: light.surface,
          raised: light.surfaceRaised,
          brand: light.surfaceBrand,
          inverse: light.surfaceInverse,
        },
        line: {
          DEFAULT: light.line,
          control: light.lineControl,
        },
        focus: {
          DEFAULT: light.focus,
          'on-dark': driverDark.focus,
        },
        status: {
          success: lightStatus.success,
          'success-bg': lightStatus.successBg,
          warning: lightStatus.warning,
          'warning-bg': lightStatus.warningBg,
          danger: lightStatus.danger,
          'danger-bg': lightStatus.dangerBg,
          info: lightStatus.info,
          'info-bg': lightStatus.infoBg,
          'info-solid': lightStatus.infoSolid,
          neutral: lightStatus.neutral,
          'neutral-bg': lightStatus.neutralBg,
          'success-dark': darkStatus.success,
          'warning-dark': darkStatus.warning,
          'danger-dark': darkStatus.danger,
          'info-dark': darkStatus.info,
          'neutral-dark': darkStatus.neutral,
        },

        /* ── Semantic: the two dark themes, named separately on purpose ───────
         * D-05 (one dark theme or two) is open. Both survive here intact;
         * unifying them later is an explicit deletion, never a silent merge. */
        dark: {
          driver: {
            surface: driverDark.surface,
            'surface-raised': driverDark.surfaceRaised,
            content: driverDark.content,
            'content-secondary': driverDark.contentSecondary,
            'content-accent': driverDark.contentAccent,
            line: driverDark.line,
            'line-control': driverDark.lineControl,
            focus: driverDark.focus,
          },
          passenger: {
            surface: passengerDark.surface,
            'surface-panel': passengerDark.surfacePanel,
            'surface-panel-raised': passengerDark.surfacePanelRaised,
            content: passengerDark.content,
            'content-secondary': passengerDark.contentSecondary,
            'content-accent': passengerDark.contentAccent,
            'content-info': passengerDark.contentInfo,
            line: passengerDark.line,
            'line-control': passengerDark.lineControl,
            focus: passengerDark.focus,
          },
        },
      },

      /**
       * Typography. Both families are to be self-hosted (R-24, SIS-09): all five
       * apps load them from `fonts.googleapis.com` in the critical render path
       * today, which breaks the homelab-portability commitment and, in
       * `divoc-passenger`, leaks a 64-character access token through `Referer`.
       *
       * `display` deliberately resolves to the sans stack until D-02 decides the
       * brand typeface. It is declared rather than omitted so that `font-display`
       * renders *something* instead of silently doing nothing — which is exactly
       * the trap `divoc-passenger` fell into by naming its Playfair key `serif`
       * while the other three named it `display` (R-15).
       */
      fontFamily: {
        /**
         * `system-ui` sits between Inter and the generic fallback deliberately.
         *
         * It only renders while the webfont is loading or if it never arrives,
         * and in that window it is far closer to Inter than `sans-serif` — which
         * resolves to Times-like defaults on some platforms. The app it matters
         * most for is `divoc-drivers`, used in a moving vehicle on cellular data.
         *
         * This landed as its own change, applied to all five apps at once via
         * this file, rather than as a side effect of adopting the preset. That
         * ordering was the point: when it was bundled into the wiring, four apps
         * overrode `sans` back to protect their pixels and the shared token went
         * dead. Approved by Daniel 2026-08-11.
         */
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Inter', 'system-ui', 'sans-serif'],
        /**
         * Tailwind's own default stack, restated verbatim.
         *
         * JetBrains Mono is deliberately NOT here. `divoc-adn/ui-context.md`
         * prescribes it for `divochub.com` only, and no app loads the font today
         * (R-24 self-hosting is still open). Naming it ecosystem-wide changed the
         * rendered stack in four apps that never asked for it, for a font that
         * only resolves on a machine that happens to have it installed locally —
         * i.e. a developer's, not a user's. `divoc-ops` overrides this with
         * JetBrains Mono first, which is where the requirement actually lives.
         */
        mono: [
          'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas',
          '"Liberation Mono"', '"Courier New"', 'monospace',
        ],
      },

      /**
       * Tailwind 3 only resolves opacity modifiers that exist in `theme.opacity`,
       * and its default scale is multiples of 5 only. `/8` and `/12` therefore
       * emit no CSS at all and fail silently — verified by compiling a probe file
       * with tailwindcss 3.4.19. That is the whole of SIS-04: `border-white/8`
       * (24 uses in `divoc-drivers`, Critical UX-220) and `bg-divoc-gold/8`
       * (`cdivoc-web` Hero) rendered as nothing.
       *
       * These two steps make the intended values available so the trap cannot
       * reappear. Prefer the semantic `line` / `dark-*-line` tokens over an
       * opacity modifier where one exists.
       */
      opacity: {
        8: '0.08',
        12: '0.12',
      },

      /**
       * Mobile safe-area insets for the two apps used outdoors and in-vehicle.
       * `pb-safe` was being written in `divoc-drivers` without any plugin
       * providing it, so the bottom tab bar sat under the iPhone home indicator
       * (UX-217/UX-218). `pb-safe` / `pt-safe-top` now resolve without adding a
       * dependency. The `0px` fallback keeps desktop unaffected.
       */
      spacing: {
        safe: 'env(safe-area-inset-bottom, 0px)',
        'safe-top': 'env(safe-area-inset-top, 0px)',
      },

      /**
       * Tailwind's own defaults, declared explicitly. All five apps already use
       * them uncustomised; writing them down gives the hand-rolled
       * `@media (min-width: 1024px)` in `divoc-passenger` a documented anchor
       * (UX-172).
       */
      screens: {
        sm: '640px',
        md: '768px',
        lg: '1024px',
        xl: '1280px',
        '2xl': '1536px',
      },

      /** Shared elevation. Values taken unchanged from the majority of apps. */
      boxShadow: {
        lux: '0 10px 40px -10px rgba(11,27,43,0.25)',
        gold: '0 4px 20px -4px rgba(201,169,97,0.35)',
      },

      /** Motion shared today by `divoc-ops` and `divoc-passenger`. */
      keyframes: {
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.4s ease-out both',
        'pulse-slow': 'pulse 2s cubic-bezier(0.4,0,0.6,1) infinite',
      },
    },
  },
  plugins: [cssVariables],
}

export default preset
export type { TailwindPreset }
