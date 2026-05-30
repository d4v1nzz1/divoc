# AI Workflow Rules · DIVOC

## Approach

Build DIVOC incrementally against these context files. The architecture is already decided
(Stack E Soberano, CO-001 signed). Implementation follows specs — do not invent behavior
or deviate from documented decisions.

The current objective is **Hito 3**: Fase 1 complete, deployed to Hetzner, accepted by
Janeth, $32,000 MXN payable. Every session should advance that goal.

## Before Starting Any Session

1. Read `divoc-adn/progress-tracker.md` to know the current state.
2. Identify which Hito 3 checklist item (`divoc-adn/HITO_3_CHECKLIST.md`) is next.
3. Confirm the implementation unit before writing code.

## Scoping Rules

- Work on one feature unit at a time (one resource, one module, one page).
- Prefer small, end-to-end verifiable increments over large speculative slices.
- Do not combine unrelated system boundaries in one step.

### Split if a step involves:
- API route changes AND frontend changes in the same commit
- Realtime events AND database persistence together (do one, then the other)
- Multiple unrelated resources (e.g., drivers AND vehicles in one PR)
- Behavior not clearly defined in context files

### Do not split:
- A single resource's full CRUD (route + service + Zod schema is one coherent unit)
- The route handler and its service (they are one responsibility)
- A page and its direct API hook (they are one feature unit)

## Handling Missing Requirements

- Do not invent product behavior not defined in context files.
- If a requirement is ambiguous, resolve it in the relevant context file before implementing.
- If a requirement is missing entirely, add it as an **Open Question** in
  `progress-tracker.md` and raise it with Daniel before continuing.

## The Change Order Rule

Any feature request from Janeth that is outside the current approved scope (see
`divoc-adn/CONTRACT_SUMMARY.md`) must NOT be implemented until Daniel confirms a signed
Change Order (Anexo E). Add it to Open Questions and flag it immediately.

## Protected Files

Do not modify:
- `divoc-adn/CONTRACT_SUMMARY.md` — legal record, only update if a Change Order modifies contract terms.
- `divoc-adn/HITO_3_CHECKLIST.md` — delivery checklist, only update to mark items complete or add items via Change Order.
- `packages/ui/src/` — only modify when a task explicitly requires a component change.

## Keeping Context in Sync

Update the relevant `divoc-adn/` file whenever implementation changes:
- System boundaries or storage model → `architecture.md`
- UI decisions → `ui-context.md`
- New code conventions → `code-standards.md`
- Feature scope additions or removals → `project-overview.md`
- Progress → `progress-tracker.md` (after EVERY meaningful implementation step)

Progress state must reflect actual implementation state, not intended state.

## Before Moving to the Next Unit

1. The current unit works end to end within its defined scope.
2. No invariant from `architecture.md` was violated.
3. `pnpm typecheck` passes.
4. `pnpm lint` passes.
5. `docker-compose up` still brings the full stack up cleanly.
6. `progress-tracker.md` reflects the completed work and updated next steps.

## Weekly Reporting

Every Friday: prepare a non-technical progress summary for Daniel to send to Janeth.
Format: plain Spanish formal, no jargon, no technical terms, focused on visible progress
and what comes next. Add it as a Session Note in `progress-tracker.md`.

## Communication with Daniel

- Before implementing something large: present the plan in 3–5 points. Wait for confirmation.
- If an architectural decision is unclear: ask before inventing.
- If a dependency has an unusual license: ask before installing.
- Respond in Mexican Spanish, professionally and honestly.
- Code and commits: English technical standard.
