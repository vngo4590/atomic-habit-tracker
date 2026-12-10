---
applyTo: "features/**"
---
Feature slices follow ADR-0001: `model/` is pure (no React, Prisma, I/O); import other features only via their public entry points; never re-export `contracts.ts` from `index.ts`. Writes go through `actions.ts` with Zod contracts and are applied optimistically via `optimistic()` in `store.ts`. See the `atomic-habit-architecture` skill.
