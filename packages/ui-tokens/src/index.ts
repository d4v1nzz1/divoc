/**
 * `@divoc/ui-tokens` — the single source of truth for DIVOC design tokens,
 * shared by the five frontends and by `packages/ui`.
 *
 * Two entry points:
 *
 *   - `@divoc/ui-tokens/tailwind-preset` — the Tailwind preset. This is what an
 *     app's `tailwind.config.ts` consumes; it is the normal way to use tokens.
 *   - `@divoc/ui-tokens` (this file) — the token values as plain data, for the
 *     places Tailwind classes cannot reach: the Leaflet imperative API, Recharts
 *     series colours, canvas, and anything generating styles at runtime.
 *
 * The package has no runtime dependencies on purpose. Tokens are data, not UI
 * code, which is what keeps them portable when the stack moves to the client's
 * homelab.
 */

export { brand, dark, neutral } from './primitives'
export { darkStatus, driverDark, light, lightStatus, passengerDark } from './semantic'
export { default as tailwindPreset } from './tailwind-preset'
export type { TailwindPreset } from './tailwind-preset'
