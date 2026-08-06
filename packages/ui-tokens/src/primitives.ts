/**
 * Primitive colour tokens — the raw palette, deduplicated from the five
 * `apps/*\/tailwind.config.ts` files that were, until now, five divergent copies.
 *
 * A primitive is a *value with a name*. It carries no meaning about where it may
 * be used. Anything that answers "what colour is this?" lives here; anything that
 * answers "what is this colour FOR?" lives in `semantic.ts`.
 *
 * ── PLACEHOLDER WARNING ───────────────────────────────────────────────────────
 * Every brand value below is the placeholder inherited from `cdivoc-web`, kept
 * byte-identical on purpose. Decision D-01 (definitive brand palette) is still
 * open with the client, and the real brand manual proposes a different palette
 * with no gold at all. Centralising these values here is precisely what makes
 * that future swap a one-file change instead of a five-app migration.
 * Do not treat any hex below as final.
 * ──────────────────────────────────────────────────────────────────────────────
 */

/** Brand palette. Placeholder values pending D-01. */
export const brand = {
  /** Deep navy. Brand primary; also the light-theme focus ring. */
  navy: '#0B1B2B',
  /** Elevated navy. Canonical value per R-02 (majority 3-to-1). */
  navy2: '#13293D',
  /** Soft navy, used for secondary text on sand surfaces. */
  navy3: '#1C3A52',
  /** Brand gold. SURFACES, borders and non-text accents only — see `semantic.ts`. */
  gold: '#C9A961',
  /** Brand gold, hover/pressed step. Same usage restriction as `gold`. */
  gold2: '#B8954A',
  /**
   * Darkened gold, derived so that gold-flavoured *text* is legible on light
   * surfaces (5.60:1 on white). New token; placeholder pending D-01. It exists
   * because `gold` renders 2.25:1 as text on white and cannot be used that way.
   */
  goldInk: '#7F6425',
  /** Warm sand. Light brand surface. */
  sand: '#F5F1E8',
  /** Ink. Canonical primary text of the light themes. Canonical per R-01. */
  ink: '#0F172A',
  /** Informational blue, light themes. */
  electric: '#1565C0',
  /** Informational blue, dark themes. */
  blue: '#70A7FF',
} as const

/**
 * Dark-theme base surfaces.
 *
 * These two names exist to end the silent name collisions documented as R-01 and
 * R-02. Both keep their original on-screen value; only the *name* changed:
 *
 *   `night`  = `#07111C` — was `divoc-ink`   in `divoc-passenger` (collided with `brand.ink`)
 *   `carbon` = `#0c0e14` — was `divoc-navy-2` in `divoc-drivers`   (collided with `brand.navy2`)
 *
 * `#0c0e14` is also the value `divoc-adn/ui-context.md:144` documents as
 * `--bg-base` for drivoc.com, so the drivers app was right about the value and
 * only wrong about the name.
 */
export const dark = {
  /** `divoc-passenger` page background (navy-blue dark theme). */
  night: '#07111C',
  /** `divoc-drivers` page background (charcoal dark theme). */
  carbon: '#0c0e14',
} as const

/**
 * Neutral scale. `slate` is the single neutral scale of the ecosystem (R-12):
 * four of five apps and `packages/ui` already use it. Only the steps the design
 * system actually assigns a role to are re-declared here, so that a palette swap
 * has one place to look. Tailwind's own `slate-*` remains available for
 * everything else.
 */
export const neutral = {
  /** slate-50 — raised light surface. */
  raised: '#F8FAFC',
  /** slate-100 — neutral status tint. */
  tint: '#F1F5F9',
  /** slate-200 — decorative divider. */
  divider: '#E2E8F0',
  /** slate-500 — lowest legible secondary text on light surfaces (4.76:1 on white). */
  muted: '#64748B',
  /** slate-600 — neutral status foreground. */
  mutedStrong: '#475569',
  /** Composite-free stand-in for `white/60` on dark surfaces (≥6.90:1 on every DIVOC dark surface). */
  darkMuted: '#A6ADBB',
  /** slate-100 — primary text of the charcoal dark theme. */
  darkInk: '#F1F5F9',
  white: '#FFFFFF',
} as const
