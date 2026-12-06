<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes - APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# LeagueCircuit

Tournament management app with one module per sport (PUBG, CODM, CS2, Dota 2, cricket, football) plus a generic "one score per match" mode. Tournaments are share-only (random UUID slugs, no directory). Anyone can sign up; per tournament a user is owner, staff (ADMIN/SCORER, invited by email) or participant (a Player row with their email). Spectators need no account.

## Layout
- Shared shell: `src/lib/tournament/` (generate fixtures for every format, results + bracket advancement), `src/lib/sports/` (sport catalogue/rules fields in `meta.ts`, league table), `src/lib/access.ts` (roles), `src/components/stage-view.tsx`.
- Sport modules: `src/sports/<module>/` implement `SportModule` (`src/sports/types.ts`); `src/sports/registry.ts` picks one per sport/mode. Modules finish fixtures only through `completeFixture`.
- Email linking: only verified emails link Player/TournamentStaff rows to accounts (`claimEmail` in `src/lib/auth.ts`).

## Stack
- Next.js 16 (App Router, src dir, `@/*` alias), Tailwind v4, shadcn/ui (base-nova, dark default)
- Prisma 7 + Supabase Postgres. Schema: `prisma/schema.prisma`. Client generated to `src/generated/prisma`; use the `prisma` singleton from `@/lib/prisma`. Connection URLs live in `prisma.config.ts` (env: DATABASE_URL pooled, DIRECT_URL for migrate).
- Realtime: Deno WebSocket relay in `sockets/` (Deno Deploy). Spectators join rooms by tournament slug; every mutation funnels through `revalidateTournament()` which broadcasts via POST /broadcast (bearer SOCKET_BROADCAST_SECRET). Events are AES-256-GCM encrypted per tournament (`src/lib/socket-crypto.ts`) - the relay only sees ciphertext; the access-gated page hands the key to `LiveRefresh`, which decrypts in the browser and refreshes.
- Images: Cloudinary. Auth: email+password or Google; email verification gates linking.

## Commands
- `npm run dev` / `npm run build`
- `npx prisma migrate dev` / `npx prisma generate`
- Socket relay: `npm run socket`

Project skills: `.claude/skills/nextjs` and `.claude/skills/ui` - read them before touching routes or UI.
- Tests: `npm test` (pure engines: brackets, standings, each sport's scoring). Against the DB in .env (creates then deletes its data): `npm run check:engine` (every format end to end) and, with the dev server up, `npm run check:pages -- http://localhost:3000` (renders every page per sport, checks no emails/room passwords leak publicly).
