/**
 * Semantic tokens — the layer that answers "what is this colour FOR?".
 *
 * The rule that governs this file, taken verbatim from the design-system
 * reconciliation (`docs/auditoria-divoc/ui-ux/06-reconciliacion-sistema-diseno.md`,
 * section 4.2b):
 *
 *     No text token enters this file without its measured contrast ratio
 *     documented next to it.
 *
 * Every ratio below was computed with the WCAG 2.1 relative-luminance formula
 * against the exact surface named beside it. If you change a value, recompute
 * the ratio; do not carry the old comment forward. Tokens inherited from one
 * theme into another without recomputation are how the two defects the audit
 * found in `divoc-adn/ui-context.md` (N-01 and N-06) got there.
 *
 * Thresholds used:
 *   - Body text (WCAG 1.4.3, AA)          → 4.5:1
 *   - Non-text UI / focus (1.4.11, 2.4.7) → 3:1
 */

import { brand, dark, neutral } from './primitives'

/**
 * STRUCTURAL RULE — gold is never a text colour on a light surface.
 *
 * `brand.gold` (#C9A961) renders 2.25:1 as text on white. It is excellent in the
 * roles it was chosen for: as a surface with navy on top (7.74:1), as text on
 * navy (7.74:1) and as a non-text accent (bars, borders, icons ≥24px).
 * For gold-flavoured text on a light surface use `light.contentAccent`
 * (`brand.goldInk`), which is the darkened derivative and clears AA.
 *
 * Tailwind cannot make `text-divoc-gold` un-writable; the defence is that the
 * *right* value is the one that lives in the text namespace (`content-*`), plus
 * a lint rule. See README, "Enforcement".
 */

/** Light theme — `cdivoc.com`, `divochub.com`, `midivoc.com`. */
export const light = {
  /** Page background. */
  surface: neutral.white,
  /** Raised panel / table stripe (slate-50). */
  surfaceRaised: neutral.raised,
  /** Warm brand surface (sand). */
  surfaceBrand: brand.sand,
  /** Inverted panel (navy). Pair with `contentInverse`. */
  surfaceInverse: brand.navy,

  /** Primary text. 17.85:1 on `surface`, 17.06:1 on `surfaceRaised`. */
  content: brand.ink,
  /**
   * Secondary / informative text — but ONLY on `surface` (4.76:1) and
   * `surfaceRaised` (4.55:1). Those are the only two surfaces where it clears AA.
   *
   * ── IT FAILS ON EVERY TINTED SURFACE ─────────────────────────────────────
   * Measured against the tints the apps actually use:
   *   sand / surfaceBrand #F5F1E8  4.22:1  ✗
   *   slate-100           #F1F5F9  4.34:1  ✗
   *   gray-100            #F3F4F6  4.32:1  ✗
   *   blue-50             #EFF6FF  4.37:1  ✗
   *   red-50              #FEF2F2  4.35:1  ✗
   * Use `contentSecondaryOnTint` there. This matters most where a surface is
   * CONDITIONAL: a caption that sits on white normally and on `red-50` in an
   * overdue state would pass in the calm case and fail in the alarming one.
   *
   * This boundary was found by three Ola 2 agents measuring their own screens,
   * not by this file — an earlier version documented only the two passing
   * surfaces and silently implied the rest. That is precisely the defect this
   * audit found in `ui-context.md` (N-01, N-06), and it had been reproduced here.
   *
   * The floor still holds in the other direction: `slate-400` (2.56:1) and
   * `slate-300` (1.48:1) are decorative-iconography only and must never carry
   * text (SIS-01, R-09).
   */
  contentSecondary: neutral.muted,
  /**
   * Secondary text on any tinted or brand surface. slate-600.
   * 7.58:1 on white · 7.24:1 on slate-50 · 6.72:1 on sand · 6.92:1 on slate-100 ·
   * 6.89:1 on gray-100 · 6.96:1 on blue-50 · 6.93:1 on red-50.
   * Passes everywhere, so it is also the safe choice when the backing surface
   * is unknown or varies with state.
   */
  contentSecondaryOnTint: neutral.mutedStrong,
  /**
   * Gold-flavoured text on light surfaces. 5.60:1 on `surface`,
   * 5.35:1 on `surfaceRaised`, 4.97:1 on `surfaceBrand`.
   * Replaces every current use of `text-divoc-gold` on light (2.25:1).
   */
  contentAccent: brand.goldInk,
  /**
   * Text on a dark inverted surface. 17.41:1 on `surfaceInverse` (navy),
   * 14.87:1 on `brand.navy2`.
   * NOT for text on a gold fill: white on `brand.gold` renders 2.25:1. Text on
   * gold must be `content` (7.93:1) or `brand.navy` (7.74:1).
   */
  contentInverse: neutral.white,

  /** Decorative divider (slate-200). Not an interactive boundary — 1.23:1, and that is fine. */
  line: neutral.divider,
  /**
   * Visual boundary of an interactive control (input, select, checkbox).
   * 4.76:1 on `surface`, 4.55:1 on `surfaceRaised` — clears the 3:1 of SC 1.4.11
   * with margin. Deliberately darker than `line`: `slate-300` (1.48:1) and
   * `slate-400` (2.56:1) both fail as control boundaries.
   */
  lineControl: neutral.muted,

  /**
   * Keyboard focus ring. Opaque navy, 17.41:1 on `surface`, 15.45:1 on
   * `surfaceBrand`. Use with a 2px ring and a 2–3px offset, on `:focus-visible`.
   * Replaces the `focus:ring-divoc-gold/30` pattern, which renders 1.25–1.36:1
   * and fails SC 1.4.11 in three apps (SIS-03, R-11).
   */
  focus: brand.navy,
} as const

/**
 * Status palette, light theme.
 *
 * Canon per R-04/R-05: the `100/800` pairing that
 * `apps/divoc-ops/src/components/ui/StatusBadge.tsx` already implements.
 * It replaces the `ui-context.md:74-84` table, whose values render 1.67:1–2.77:1
 * on the white background that the same document mandates (defect N-01).
 * `<name>Bg` is the tint; `<name>` is the foreground measured on that tint.
 */
export const lightStatus = {
  /** emerald-800 on emerald-100 → 6.78:1 (7.68:1 on white). */
  success: '#065F46',
  successBg: '#D1FAE5',
  /** amber-800 on amber-100 → 6.37:1 (7.09:1 on white). */
  warning: '#92400E',
  warningBg: '#FEF3C7',
  /** red-700 on red-100 → 5.30:1 (6.47:1 on white). */
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
  /** blue-800 on blue-100 → 7.15:1 (8.72:1 on white). */
  info: '#1E40AF',
  infoBg: '#DBEAFE',
  /** slate-600 on slate-100 → 6.92:1 (7.58:1 on white). */
  neutral: neutral.mutedStrong,
  neutralBg: neutral.tint,
  /**
   * Solid informational accent (links, info icons) on a plain light surface.
   * 5.75:1 on white. Single value for the `info` role per R-21; replaces the
   * ad-hoc `blue-*` of `midivoc-client` and gives `divoc-electric` a role.
   */
  infoSolid: brand.electric,
} as const

/**
 * Status palette, dark themes.
 *
 * One set, verified independently against BOTH dark surface scales rather than
 * inherited from the light theme. Worst case across the five DIVOC dark surfaces
 * is stated; the tightest surface is always `passenger.panelRaised` (#172534).
 */
export const darkStatus = {
  /** emerald-300 — 10.20:1 worst case, 12.66:1 best. */
  success: '#6EE7B7',
  /** amber-300 — 10.78:1 worst case, 13.38:1 best. */
  warning: '#FCD34D',
  /** red-300 — 8.19:1 worst case, 10.16:1 best. */
  danger: '#FCA5A5',
  /** `brand.blue` — 6.41:1 worst case, 7.96:1 best. Per R-21, the dark `info` value. */
  info: brand.blue,
  /** slate-300 — 10.47:1 worst case, 12.99:1 best. */
  neutral: '#CBD5E1',
} as const

/**
 * Dark theme A — `drivoc.com`, charcoal.
 *
 * Kept as its own theme on purpose. Decision D-05 (one dark theme or two) is
 * open; the audits read both dark themes as deliberate at ~85% confidence, so
 * this preset is structured so neither can be silently absorbed into the other.
 * Merging them later means deleting one of these two objects — an explicit act.
 */
export const driverDark = {
  /** Page background. Was `divoc-navy-2` in the app; renamed, value untouched (R-02). */
  surface: dark.carbon,
  /** Card / panel surface (`--bg-surface` of `ui-context.md:145`). */
  surfaceRaised: '#151820',

  /** Primary text (slate-100). 17.61:1 on `surface`, 16.20:1 on `surfaceRaised`. */
  content: neutral.darkInk,
  /**
   * Secondary text. 8.56:1 on `surface`, 7.87:1 on `surfaceRaised`.
   *
   * Opaque on purpose. Two reasons: (a) `ui-context.md:147` documents
   * `--text-muted #64748b` for this theme and it renders 3.70:1 on #151820,
   * i.e. the *documented* token fails AA (defect N-06); (b) the `white/60`
   * pattern it replaces composites differently over every gradient, so its
   * real ratio is unverifiable per screen.
   */
  contentSecondary: neutral.darkMuted,
  /** Gold IS a legal text colour here. 8.57:1 on `surface`, 7.89:1 on `surfaceRaised`. */
  contentAccent: brand.gold,

  /** Decorative hairline. 1.36–1.42:1 — decorative only, never a control boundary. */
  line: 'rgba(255, 255, 255, 0.12)',
  /** Interactive control boundary. 3.79:1 on `surface`, 3.81:1 on `surfaceRaised`. */
  lineControl: 'rgba(255, 255, 255, 0.40)',
  /** Focus ring: opaque gold, 8.57:1 / 7.89:1. Promoted from `divoc-passenger` (R-11). */
  focus: brand.gold,
} as const

/**
 * Dark theme B — `pasajero.cdivoc.com`, navy-blue.
 *
 * See the note on `driverDark`: these are two themes, not one theme with drift,
 * until D-05 says otherwise.
 */
export const passengerDark = {
  /** Page background. Was `divoc-ink` in the app; renamed, value untouched (R-01). */
  surface: dark.night,
  /** Panel surface (was `divoc-panel`). */
  surfacePanel: '#111D2A',
  /** Raised panel surface (was `divoc-panel-2`). Tightest dark surface of the ecosystem. */
  surfacePanelRaised: '#172534',

  /** Primary text. 18.99:1 on `surface`, 15.55:1 on `surfacePanelRaised`. */
  content: neutral.white,
  /**
   * Secondary text. 8.42:1 on `surface`, 7.56:1 on panel, 6.90:1 on raised panel
   * — but those are the ratios against the FLAT surface values named above, and
   * this app never renders them flat. Its `cockpit-bg` lays a blue radial
   * (rgba(64,113,183,0.20)) over the page, and `glass-card` / `soft-panel` are
   * themselves gradients, so the real backing colour varies across every panel.
   *
   * Measured against the actual composites, the honest floor is **5.66:1**, at
   * the lightest corner of a `soft-panel` sitting on a `glass-card`. Still clears
   * AA with margin — but quote 5.66, not 6.90, when reasoning about this app.
   *
   * The general lesson, found the hard way: a layer opacity applied ABOVE this
   * text (an `opacity-50` wrapper, a translucent overlay) re-composites whatever
   * ratio the token had settled, silently undoing it downstream. `divoc-drivers`
   * had exactly that — an `opacity-50` group wrapper dragging compliant text to
   * 2.84:1. Recede a section with hierarchy, not with layer opacity.
   */
  contentSecondary: neutral.darkMuted,
  /** Gold as text is legal here. 8.44:1 on `surface`, 6.91:1 on raised panel. */
  contentAccent: brand.gold,
  /** This theme's own informational accent. 7.83:1 on `surface`, 6.41:1 on raised panel. */
  contentInfo: brand.blue,

  /** Decorative hairline. 1.38–1.45:1 — decorative only. */
  line: 'rgba(255, 255, 255, 0.12)',
  /** Interactive control boundary. 3.79:1 on `surface`, 3.68:1 on raised panel. */
  lineControl: 'rgba(255, 255, 255, 0.40)',
  /**
   * Focus ring: opaque gold, 8.44:1 on `surface`.
   * This is the reference implementation the whole ecosystem adopts — it already
   * exists at `apps/divoc-passenger/src/index.css:30-33` and is the only correct
   * focus indicator in the monorepo (R-11).
   */
  focus: brand.gold,
} as const
