# @divoc/ui-tokens

The design tokens of the DIVOC ecosystem, in one place, as a Tailwind preset.

Until now there was no design system — there were five divergent copies of one.
The five `apps/*/tailwind.config.ts` files were written by copy-paste from
`cdivoc-web` and then edited independently, so the same token name already meant
two different colours depending on the app, and every accessibility fix had to be
applied five times. This package exists so that a token is defined once, and so
that a future brand change (decision **D-01**) touches this package and nothing
else. That portability is the entire economic argument for it.

Specification: `docs/auditoria-divoc/ui-ux/06-reconciliacion-sistema-diseno.md`,
section 4.

---

## What is in here

| File | Contents |
|---|---|
| `src/primitives.ts` | The raw palette. Brand values, the two dark bases, the neutral steps that carry a role. Values only — no opinion about usage. |
| `src/semantic.ts` | What each colour is **for**, per theme, each text token annotated with its measured contrast ratio. |
| `src/tailwind-preset.ts` | The Tailwind preset: colours, typography, opacity, safe-area spacing, breakpoints, shadows, motion, and optional CSS-variable emission. |
| `src/index.ts` | The tokens as plain data, for code Tailwind classes cannot reach (Leaflet's imperative API, Recharts, canvas). |

No runtime dependencies, and no build step. Tokens are data, not UI code — which
is what keeps them portable when the stack moves to the client's homelab.

---

## Primitive vs. semantic

This distinction is the point of the package, so it is worth being blunt about it.

- A **primitive** answers *"what colour is this?"* — `divoc-gold` is `#C9A961`.
  It carries no permission and no meaning.
- A **semantic token** answers *"what is this colour for?"* — `content-secondary`
  is the colour of informative text on a light surface, and it is the value it is
  because that value measures 4.76:1 there.

Every accessibility defect the audit found in this ecosystem is a case of a
primitive being used where a semantic token should have been. `slate-400` looks
reasonable on a developer's monitor; it renders 2.56:1 (266 occurrences in
`divoc-ops` alone). Gold looks like the brand; as text on white it renders
2.25:1. Nobody was careless — there was simply no token that made the right
choice the easy one.

**Rule: reach for a semantic token first. Use a primitive only for decoration
that carries no information** — a background wash, a border on a non-interactive
card, a decorative icon.

### The rule that has no exception

> **Gold is never a text colour on a light surface.**

`divoc-gold` `#C9A961` is excellent in the roles it was chosen for — as a fill
with navy on top (7.74:1), as text on navy (7.74:1), as a non-text accent (bars,
borders, icons ≥24px). As text on white it renders **2.25:1**, roughly half the
AA minimum, and today it is the colour of the primary actions of the portal that
invoices (`midivoc-client`: "Ver detalle", the PDF/XML downloads, "Solicitar un
servicio").

The token layer encodes this by where the values live: **the `content-*`
namespace is the text namespace**, and the only gold in it is
`content-accent` = `divoc-gold-ink` `#7F6425`, the darkened derivative that
clears AA on every light surface. On the dark themes gold *is* a legal text
colour, and it is available there as `dark-driver-content-accent` /
`dark-passenger-content-accent`.

The mirror-image trap is worth naming too: **white text on a gold fill renders
2.25:1**. Text on gold must be `content` (`#0F172A`, 7.93:1) or `divoc-navy`
(7.74:1) — never `content-inverse`.

Tailwind cannot make `text-divoc-gold` un-writable. See **Enforcement** below.

---

## Measured contrast

Every ratio here was computed with the WCAG 2.1 relative-luminance formula
against the exact surface named. Nothing in this table is asserted from memory or
carried over from another theme — inheriting a token across themes without
recomputing is precisely how two defects (**N-01**, **N-06**) ended up inside
`divoc-adn/ui-context.md` itself.

### Light theme — `surface` `#FFFFFF`, `surface-raised` `#F8FAFC`

| Token | Value | On `surface` | On `surface-raised` | Threshold | Verdict |
|---|---|---|---|---|---|
| `content` | `#0F172A` | **17.85:1** | 17.06:1 | 4.5:1 | pass |
| `content-secondary` | `#64748B` | **4.76:1** | 4.55:1 | 4.5:1 | pass |
| `content-accent` | `#7F6425` | **5.60:1** | 5.35:1 | 4.5:1 | pass (4.97:1 on `surface-brand` `#F5F1E8`) |
| `content-inverse` | `#FFFFFF` | — | — | 4.5:1 | 17.41:1 on `surface-inverse`; 14.87:1 on `divoc-navy-2` |
| `line-control` | `#64748B` | **4.76:1** | 4.55:1 | 3:1 (SC 1.4.11) | pass |
| `line` | `#E2E8F0` | 1.23:1 | — | none | decorative divider only — **never** a control boundary |
| `focus` | `#0B1B2B` | **17.41:1** | 16.64:1 | 3:1 (SC 1.4.11 / 2.4.7) | pass (15.45:1 on `surface-brand`) |

What these replace: `slate-400` (2.56:1) and `slate-300` (1.48:1) as body text,
`text-divoc-gold` (2.25:1) as text, `slate-300` (1.48:1) as an input border, and
`focus:ring-divoc-gold/30` — which composites to `#EFE5D0` and renders
**1.25:1**, against a 3:1 requirement.

`surface-sunken` is deliberately **absent**. `content-secondary` measures 4.34:1
on `slate-100`, i.e. below AA, so the preset does not offer a surface on which
its own secondary text would fail. Anything darker than `#F8FAFC` that carries
text needs its ratio recomputed first.

### Status palette, light theme

The `100/800` pairing that `apps/divoc-ops/src/components/ui/StatusBadge.tsx`
already implements, now shared. It replaces the table at `ui-context.md:74-84`,
whose values render **1.67:1 to 2.77:1** on the white background the same
document mandates.

| Token | Foreground | Tint | Ratio on tint | Ratio on white |
|---|---|---|---|---|
| `status-success` | `#065F46` | `#D1FAE5` | 6.78:1 | 7.68:1 |
| `status-warning` | `#92400E` | `#FEF3C7` | 6.37:1 | 7.09:1 |
| `status-danger` | `#B91C1C` | `#FEE2E2` | 5.30:1 | 6.47:1 |
| `status-info` | `#1E40AF` | `#DBEAFE` | 7.15:1 | 8.72:1 |
| `status-neutral` | `#475569` | `#F1F5F9` | 6.92:1 | 7.58:1 |
| `status-info-solid` | `#1565C0` | — | — | 5.75:1 |

### Dark themes

Worst case is measured across all five DIVOC dark surfaces; the tightest is
always `dark-passenger-surface-panel-raised` `#172534`.

| Token | Value | Driver base `#0c0e14` | Driver surface `#151820` | Passenger base `#07111C` | Passenger panel-raised `#172534` |
|---|---|---|---|---|---|
| driver `content` | `#F1F5F9` | 17.61:1 | 16.20:1 | — | — |
| passenger `content` | `#FFFFFF` | — | — | 18.99:1 | 15.55:1 |
| `content-secondary` | `#A6ADBB` | 8.56:1 | **7.87:1** | 8.42:1 | **6.90:1** |
| `content-accent` (gold) | `#C9A961` | 8.57:1 | 7.89:1 | 8.44:1 | 6.91:1 |
| passenger `content-info` | `#70A7FF` | — | — | 7.83:1 | 6.41:1 |
| `line-control` | `white/40` | 3.79:1 | 3.81:1 | 3.79:1 | **3.68:1** |
| `line` | `white/12` | 1.36:1 | 1.42:1 | 1.38:1 | 1.45:1 — decorative only |
| `focus` | `#C9A961` | 8.57:1 | 7.89:1 | **8.44:1** | 6.91:1 |
| `status-success-dark` | `#6EE7B7` | 12.66:1 | 11.64:1 | 12.46:1 | 10.20:1 |
| `status-warning-dark` | `#FCD34D` | 13.38:1 | 12.31:1 | 13.17:1 | 10.78:1 |
| `status-danger-dark` | `#FCA5A5` | 10.16:1 | 9.35:1 | 10.00:1 | 8.19:1 |
| `status-info-dark` | `#70A7FF` | 7.96:1 | 7.32:1 | 7.83:1 | 6.41:1 |
| `status-neutral-dark` | `#CBD5E1` | 12.99:1 | 11.95:1 | 12.79:1 | 10.47:1 |

Two things worth stating explicitly:

- **`content-secondary` is opaque, not `white/60`.** `ui-context.md:147`
  documents `--text-muted #64748b` for `drivoc.com`, and that value renders
  **3.70:1** on the `#151820` surface the same document fixes — the documented
  token fails AA. The replacement is opaque because an alpha value composites
  differently over every gradient (`divoc-passenger` has several), which makes
  its real ratio unverifiable screen by screen.
- **`line-control` is `white/40`, not `white/15`.** A boundary of an interactive
  control must reach 3:1; `white/15` reaches 1.58:1. `line` (`white/12`) is for
  decorative hairlines and is honestly labelled as such rather than pretending to
  comply.

---

## Two dark themes, kept as two

Decision **D-05** — one dark theme or two — is still open. The audits read both
as deliberate at roughly 85% confidence: `divoc-passenger` navy-blue with its own
surface scale, `divoc-drivers` charcoal.

This preset therefore expresses them as **two separately named themes**,
`dark.driver.*` and `dark.passenger.*`, per section 4.3. Nothing here forces the
decision: unifying them later means deleting one of the two objects in
`semantic.ts`, which is an explicit act with a visible diff. What the preset does
settle, whatever D-05 decides, is that their token names can no longer collide.

---

## Name collisions, resolved without changing a single pixel

Two token names meant two different colours depending on the app, and because
tokens are consumed as class names (`bg-divoc-ink`), copying JSX between apps
changed the colour with no compiler error.

| Name | Meaning in most apps | Conflicting meaning | Resolution | Pixel change |
|---|---|---|---|---|
| `divoc-ink` | `#0F172A` in `cdivoc-web`, `divoc-ops`, `midivoc-client` | `#07111C` in `divoc-passenger` | `divoc-ink` = `#0F172A` is canonical (R-01: 3-to-1 majority, and it matches `--text-primary` in `ui-context.md:23,66`). `#07111C` keeps its value under the new name **`divoc-night`**. | **none** |
| `divoc-navy-2` | `#13293D` in `cdivoc-web`, `divoc-ops`, `midivoc-client` | `#0c0e14` in `divoc-drivers` | `divoc-navy-2` = `#13293D` is canonical (R-02). `#0c0e14` keeps its value under the new name **`divoc-carbon`** — and it was the *right* value all along: `ui-context.md:144` documents it as `--bg-base` for drivoc.com. Only the name was wrong. | **none** |

Both are pure renames: every hex that renders on screen today still exists in the
preset, attached to a name that means one thing. The audit's claim that this
correction carries zero visual risk is exactly right, and it is worth insisting
on because it makes the fix free to approve.

The same class of trap, resolved the same way:

- **`fontFamily`** — Playfair is keyed `display` in three apps and `serif` in
  `divoc-passenger`, so copying `font-display` into passenger fails silently
  (R-15). The preset defines `display` for everyone. See the caveat below.
- **`boxShadow.lux`** — a third collision, **not reported by any audit**:
  `0 10px 40px -10px rgba(11,27,43,0.25)` in `cdivoc-web`/`divoc-ops`/`midivoc-client`
  versus `0 4px 24px -6px rgba(11,27,43,0.10)` in `divoc-passenger`. The preset
  ships the majority value; `divoc-passenger` should keep its own under
  `passenger-lux` when it adopts the preset, or the shadow will visibly change.

---

## Ownership — the rule that stops this recurring

> **This preset is the only place in the monorepo where a `divoc-*` name may be
> defined. An app's `theme.extend` may only declare names prefixed with that
> app's own namespace** — `passenger-panel`, `driver-surface`, `ops-*`.

Renaming the three collisions is a one-off `sed`. This rule is the part that
matters: without it the rename undoes itself in the next app somebody builds, and
`divoc-passenger` — the newest app in the ecosystem — is evidence that the drift
is active right now, not historical.

What legitimately stays in an app and must **not** move here: `divoc-passenger`'s
`glass-card` / `soft-panel` composites, its `cockpit` and `glow` shadows and its
map-tile filter; `divoc-drivers`' local dark primitives (`ActionButton` at
`min-h-14`, `InfoRow`); `divoc-ops`' data density and compact type scale;
`cdivoc-web`'s "F1 marker" marketing system. Folding those in would be the
opposite error — it would erase differences that are intentional.

---

## The utilities that generated no CSS

Tailwind 3 resolves an opacity modifier only if the value exists in
`theme.opacity`, and its default scale is multiples of 5. `/8` and `/12`
therefore emit **nothing at all**, and Tailwind does not warn — the class looks
correct in the source and is simply absent from the stylesheet. Verified by
compiling a probe with tailwindcss 3.4.19.

That single mechanism is `border-white/8` (24 uses in `divoc-drivers`, Critical
UX-220 — the reason its dark aesthetic renders with light-grey borders),
`bg-divoc-gold/8` in `apps/cdivoc-web/src/sections/Hero.tsx:64` (the Hero pill
renders with a gold border and no fill — reported by no audit), and `pb-safe`
(the bottom tab bar sits under the iPhone home indicator).

The preset extends `theme.opacity` with `8` and `12`, and defines
`spacing.safe` / `spacing.safe-top` as `env(safe-area-inset-*)` with a `0px`
fallback, so `pb-safe` and `pt-safe-top` resolve without installing a plugin.

Prefer the semantic `line` / `dark-*-line` tokens over an opacity modifier
wherever one exists. The extension is a safety net, not an invitation.

---

## Usage

```ts
// apps/<app>/tailwind.config.ts
import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  presets: [require('@divoc/ui-tokens/tailwind-preset')],
  theme: {
    extend: {
      // app-specific only, app-prefixed names only
    },
  },
  plugins: [],
} satisfies Config
```

And add the dependency: `"@divoc/ui-tokens": "workspace:*"`.

For the places Tailwind classes cannot reach:

```ts
import { light, darkStatus } from '@divoc/ui-tokens'

polyline.setStyle({ color: light.focus })
```

### CSS variables (optional)

The preset also emits the semantic tokens as custom properties, for imperative
CSS, the Leaflet API and Recharts — the three consumers that hardcode hex values
today. `:root` carries the light theme; a dark app opts in with
`class="theme-driver"` or `class="theme-passenger"` on `<html>`.

```css
.leaflet-popup-content { color: var(--divoc-content); }
```

Note: Tailwind tree-shakes class-scoped base rules, so `.theme-driver` only
appears in the output once the class is present in that app's content sources.
That is the intended behaviour — unused themes cost nothing — but it looks like a
bug if you go looking for it in the compiled CSS first.

---

## Enforcement

The preset makes the right value available and obvious. It cannot make the wrong
one impossible — `text-divoc-gold` still compiles, because Tailwind generates
text utilities for every colour. Closing that gap needs a check outside the type
system, and the audit already argues for one on independent grounds (a CI check
for utilities that generate no CSS). A regex-level lint over
`text-divoc-gold(-2)?` on light surfaces would ride along on the same
infrastructure. **Not implemented here.**

---

## Caveats, honestly

1. **Every brand hex is a placeholder.** D-01 is open, and the client's actual
   brand manual proposes a different palette with no gold at all (Gris `#616060`,
   Azul 1 `#0084A3`, Azul 2 `#004D78`). Values here are the ones already
   rendering in production, centralised — not ratified. `divoc-gold-ink`
   `#7F6425` is a derivative of the current placeholder and will be recomputed
   when D-01 lands.
2. **`font-display` resolves to the sans stack, not Playfair.** Section 4.2c
   reserves the `display` key until D-02 decides the brand typeface. Leaving it
   undefined would recreate the R-15 silent-failure trap, so it points at Inter.
   **Consequence for adoption:** the four apps currently rendering Playfair must
   keep their own `display` override in `theme.extend` until D-02 resolves, or
   their headings will change typeface.
3. **`fontFamily.sans` gains `system-ui` before the generic fallback.** This is
   the one intentional deviation from the current values. It only affects what
   renders while or if Inter fails to load — which matters for `divoc-drivers`,
   which must tolerate a bad connection.
4. **Both font families still need self-hosting.** The preset names them; all
   five apps still fetch them from `fonts.googleapis.com` in the critical render
   path. That is a separate change (R-24 / SIS-09), and it is independent of D-02.
5. **Nothing consumes this package yet.** Wiring the five
   `apps/*/tailwind.config.ts` files, renaming the collided classes, and
   splitting `@divoc/ui` into `primitives` / `back-office` are separate steps.
   This package is purely additive: creating it changes no rendered pixel
   anywhere.

---

## Verification record

Run on 2026-08-05 against the committed source, after the agent that authored
this package was interrupted before it could verify its own output.

**Contrast claims — 49 of 49 verified.** Every ratio asserted in `semantic.ts`
and `primitives.ts` was recomputed with the WCAG 2.1 relative-luminance formula
against the exact surface named beside it, including the `rgba` control
boundaries composited over their backdrops. All matched. One documentation
imprecision, not a token defect: the `ui-context.md` `--text-muted` figure cited
in the `driverDark.contentSecondary` comment as 3.70:1 is 3.73:1. The conclusion
it supports — that the *documented* token fails AA on the surface the same
document mandates (defect N-06) — is unaffected.

**Tailwind compilation — verified.** The preset was compiled through
tailwindcss 3.4.19 via a probe config. Confirmed emitted: the `content-*`,
`surface-*`, `line-*`, `focus-*` and `status-*` semantic utilities, both dark
theme scales, the renamed `divoc-night` / `divoc-carbon`, `pb-safe` /
`pt-safe-top`, `font-mono`, `font-display`, `shadow-lux` and
`animate-fade-in-up`.

**SIS-04 confirmed fixed.** `border-white/8` now emits
`border-color: rgb(255 255 255 / 0.08)` and `bg-divoc-gold/12` emits
`background-color: rgb(201 169 97 / 0.12)`. Both emitted nothing at all before
this preset existed.

**One behaviour worth knowing when wiring the apps.** The `.theme-driver` and
`.theme-passenger` custom-property blocks are subject to Tailwind's normal
content scanning: they are only emitted if the class literally appears in a
scanned file. All five apps already glob `./index.html`, so placing
`class="theme-driver"` on `<html>` works. If an app ever narrows its `content`
array, the theme variables would disappear silently.

## System font (2026-10-15)

All five frontends now use Roboto through this preset, including legacy display,
serif and code family aliases. Import `@divoc/ui-tokens/fonts.css` once in the app
entry point. Vite bundles the variable normal and italic WOFF2 files; the Latin
and extended Latin subsets include Spanish. See `fonts/OFL.txt` for the license.
No runtime call to Google Fonts is needed. Ops defines its own readable type
scale in `apps/divoc-ops/tailwind.config.ts` and documents it in `TYPOGRAPHY.md`.
