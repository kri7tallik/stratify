# STRATIFY — project guide for Claude

CS2 / FACEIT tactical companion: maps, grenade lineups, tactics, training programs, pro playbook, progress.
Owner: kri7tallik. Talk to the owner in Russian.

- Repo: https://github.com/kri7tallik/stratify (branch `main`)
- Live site: https://kri7tallik.github.io/stratify/ — auto-deployed by `.github/workflows/deploy-pages.yml` on every push to `main`
- Windows installer: `.github/workflows/build-windows.yml` builds Tauri and publishes to the rolling GitHub release `latest`

## Public release (Dec 2026)
Navigation: Home (landing + lookup search) · Lookup · Grenades · Maps · Pulse; More menu: Favorites, Sources, Settings; account button / dock item.
Tactics, Pro Playbook, Training, Match prep, Progress and the old Dashboard are **removed from routes/nav** (code still in `src/features/*`, data still in `src/data/*`) — bring back only if the owner asks.

### Backend (Supabase project `seysdnncuwdbrfninhod`, org AF)
- Public config in `.env.production` (URL + publishable key — public by design).
- `supabase/migrations/*.sql` — idempotent; CI runs every file on each deploy. `0002_accounts.sql`: `profiles` (public read, own update; `steam_verified` only settable by the server), `user_progress` (learned lineups + favorites), `lookup_history`, `lookup_cache` (service role only), RPC `username_available`, trigger `handle_new_user`. Steam identity is trusted only from `app_metadata.steam_id`; the email domain `@steam.stratify.invalid` is reserved for Steam accounts.
- Edge Functions (`verify_jwt = false`, see `supabase/config.toml`):
  - `player-lookup` — `POST {q, fresh?}`; resolves Steam URL / vanity / SteamID64 / [U:1:x] / STEAM_x / FACEIT nick → Steam64, fetches Steam (Web API or public XML fallback), FACEIT Data API, Leetify public API; computes the **trust estimate** (`trustEstimate` in `_shared/lookup.ts`, factor keys map to `tf.*` i18n keys). 10-min cache, 40 req/min/IP.
  - `steam-auth` — Steam OpenID 2.0 → creates/finds user, redirects to `SITE_URL?steam_login=<token_hash>`; the site calls `verifyOtp({type: "magiclink"})` (`src/features/auth/AuthProvider.tsx`).
- `.github/workflows/deploy-supabase.yml` deploys on changes under `supabase/**`: migrations via Management API, function secrets, functions, auth config (site URL, redirect allow-list, email autoconfirm). GitHub secrets: `SUPABASE_ACCESS_TOKEN` (scoped to this project), `FACEIT_API_KEY`, optional `STEAM_API_KEY`, `LEETIFY_API_KEY`. A new secret only reaches the functions after the workflow re-runs.
- Email confirmation is OFF (autoconfirm) because the default Supabase SMTP is heavily rate-limited; add custom SMTP before turning it on. Password reset uses the same mailer.
- Frontend: `src/lib/supabase.ts` (PKCE, `detectSessionInUrl`), `features/auth` (AuthProvider + Login/Register/Reset), `features/account/MePage.tsx`, `features/lookup` (LookupSearch, LookupPage, PlayerPage, api.ts, ranks.ts), `features/home/HomePage.tsx`.

### Admin panel & editable content (Dec 2026)
- **Lineups and sources live in the database** (`public.grenades`, `public.sources`) and are edited at `/admin` (link in the header "More" menu for admins). `src/data/grenades*.ts` + `src/data/sources.ts` are now only the **seed and offline fallback**.
  - `scripts/gen-seed.ts` → `supabase/migrations/0004_seed_content.sql` (`npm run seed:gen`; `npm run validate` fails if it's stale). Inserts are `ON CONFLICT DO NOTHING`, so admin edits are never overwritten and new code lineups appear on the next backend deploy.
  - Prefer adding/editing lineups in the admin panel. Only touch `src/data` for bulk imports, then `npm run seed:gen`.
- `grenades` row: typed columns + `content` jsonb `{en:{title,position,aim,purpose,instructions[],note?}, ru:{…}, uk:{…}}` (EN required, RU/UK fall back per field) + `meta` jsonb (source provenance). Soft delete = `deleted_at`; draft = `published=false`. Mapping in `src/services/catalog.ts` (`rowToGrenade`, `fetchCatalog`).
- **Security** (`supabase/migrations/0003_admin.sql`):
  - RLS everywhere. Public reads only published rows. Writes require `is_admin_mfa()` = in `public.admins` **and** session `aal2` (TOTP 2FA). The UI gate is `src/features/admin/MfaGate.tsx`; the DB is the real guard.
  - Server-side validation trigger `grenades_validate`: https-only image/source URLs, YouTube-only video, source must exist, text length limits, known maps/enums, tag format. Client mirrors it in `features/admin/validate.ts`.
  - `admin_audit` log (trigger on grenades/sources/admins), visible in the panel. Can't remove the last admin. Admins are added by username (`admin_grant` RPC) — first admin bootstrapped in `0005_bootstrap_admin.sql` (account "123").
  - Storage bucket `lineups` (public read, admin-only write, images ≤5 MB jpeg/png/webp/gif).
  - Users can't rename themselves or self-verify Steam; per-user data has size limits; lookup history trimmed to 50.
  - Production builds get a CSP `<meta>` (vite.config.ts `csp()`): scripts only from self, network only to our Supabase project. No inline scripts (theme bootstrap is `public/theme-init.js`). Never add `dangerouslySetInnerHTML`.
  - Edge Function CORS only for the site origin, localhost:1420 and Tauri.
- Admin UI: `src/features/admin/*` (AdminPage tabs → GrenadesAdmin list, GrenadeEditor with radar click-to-pick, EN/RU/UK tabs, image upload/URL, live preview; SourcesAdmin; AdminsAdmin; AuditAdmin). Texts are `adm.*` keys.
- Test migrations locally with PGlite (see the stubs approach in the Dec 2026 session): run every migration twice to prove idempotency.

## Stack
Vite 5 + React 18 + TypeScript (strict, noUnusedLocals) + Tailwind 3 + framer-motion + zustand (persist key `stratify.state`, version 1) + HashRouter with lazy routes + lucide-react. Optional Supabase (remote catalog + cloud progress). Desktop shell: Tauri 2.

## Commands
- `npm run dev` — dev server on http://localhost:1420
- `npx tsc -b` — typecheck (must be clean)
- `npm run validate` — content integrity check (maps/callouts/grenades/sources references)
- `npm run build` — production build (set `GITHUB_PAGES=1` for base `/stratify/`)
- `npm run tauri:dev` / `npm run tauri:build` — desktop app

Before every commit: `npx tsc -b && npm run validate && npm run build`.

## Layout
- `src/types/content.ts` — data model. Every item has `meta: SourceMeta { sourceId, url?, author?, status: verified|partial|unverified, checkedAt, note? }`
- `src/data/` — built-in content: `maps.ts` (callouts on 0–100 radar coords), `grenades.ts`, `tactics.ts` + `tactics.more.ts`, `training.ts`, `playbook.ts`, `sources.ts`
- `public/radars/*.webp` — official Valve radar overviews (from CS2 game files)
- `src/services/content.tsx` — ContentProvider: merges built-in → Supabase → user content, then localizes
- `src/i18n/` — `ui.ts` (UI dictionary, `e(uk, ru, en)`), `content/ru.ts` + `content/uk.ts` (overlays keyed `kind:id`), `content/sources.ts`; hooks `useT()`, `useLang()`; labels via `useLabels()` in `src/lib/labels.ts`
- `src/components/ui/*` — design-system kit; `src/components/layout/*` — shell, sidebar, mobile nav, command palette, lang switch
- `src/components/map/MapSchematic.tsx` — radar + callouts + animated trajectories
- `src/features/*` — pages (dashboard, maps, grenades, tactics, training, playbook, progress, prep, library, settings, favorites)

## Content rules (important)
- Only real, sourced content. Never invent lineups, strats or pro routines. Every item needs a source link, author when known, and a check date.
- Mark anything not fully confirmed as `partial`/`unverified` with a `note`.
- Lineup images are hot-linked from the source article (`<img referrerPolicy="no-referrer">` with fallback), credited in `LineupImage.credit`. Do not re-host them.
- When adding or changing content, add translations for both `ru` and `uk` overlays. English is the base text in `src/data`.
- Callout names stay in English (as in-game). In RU/UK, the owner prefers the slang names: Смок, Флешка, Молотов (Молик), HE.

## Design (redesign, Nov 2026)
Modern "island" layout with **light and dark themes**.
- Themes: tokens are CSS variables (`"R G B"`) in `src/styles/index.css` under `:root[data-theme="light"|"dark"]`; Tailwind colours read them (`bg-bg`, `bg-bg-raised`, `bg-sunken`, `text-ink(-muted|-faint)`, `ring-line`, `accent`, `on-accent`, `tside`, `ctside`, `ok/warn/bad`). Never hard-code `#hex`, `bg-black/x` or `text-white` for UI chrome — use tokens (`bg-ink/[0.05]` for subtle fills). Exception: always-dark "screens" (`.screen` radars, screenshots, lightbox) may use white text.
- Accent = acid lime `--accent` (fill, text on it = `text-on-accent`); `text-accent` / `ring-accent` / `border-accent` map to the readable `--accent-ink` variant automatically (dark olive on paper, lime on black). Second colour `accent-2` = aqua.
- Preference lives in the store (`theme: light|dark|system`, default system); `src/lib/theme.ts` (`useApplyTheme`, `switchTheme`), toggle in `layout/ThemeToggle.tsx`, full choice in the header menu and Settings. `index.html` sets `data-theme` before first paint.
- Shell: `layout/Header.tsx` — floating glass header (logo, pill nav with sliding active state, session timer, search, theme, "More" menu with secondary pages/language/theme) and `MobileDock` (floating bottom dock on < lg). Drawers/modals render in a portal on `<body>`.
- Type: Unbounded (`font-hero`, page titles / big numbers), Inter Tight (`font-display`, UI headings), Inter (body), JetBrains Mono (labels, numbers). Headings are sentence case, not uppercase.
- Shapes: rounded (`.chamfer` now means border-radius 20 / `-sm` 12 / `-lg` 28), pill buttons/segmented controls with inverted ink active state, `.frame` = 1px border, `.frame-hot` / hovered interactive cards = lime→aqua gradient border, `.glass`, `.tag-label` (mono caps), `.backdrop` (lime/aqua mesh) + `.dots`, `.grain`. Respect `prefers-reduced-motion`.

## Lineup data (Nov 2026)
- `src/data/grenades.ts` — older lineups (BLAST.tv / Dexerto, late 2023) → `partial` with a shared note (`OLD_BLAST`, `OLD_CI`), plus `GRENADES = [...CORE, ...FRESH]`.
- `src/data/grenades.fresh.ts` — 2025 lineups: Refrag "Utility Secrets" (Samuel Allen, stand/aim/result shots, all 9 maps), CS2 Pulse HE pages, bo3.gg Mirage flashes. RU/UK overlays live in `src/i18n/content/fresh.ru.ts` / `fresh.uk.ts`.
- Notes shared by many items are translated once in `src/i18n/content/notes.ts` (keyed by the English note).
- `npm run validate` now fails if a built-in grenade lacks a ru/uk overlay (title, position, aim, purpose, same number of steps) or a translated note.
- Lineup images: `kind` order is position → aim → result; the viewer sorts by it.
- Not re-tested in-game (no CS2 here): Anubis (pre-Jan-2026 return) and Cache (pre-2026 rework) Refrag lineups are `partial`.

## Lineup viewer
`src/features/grenades/LineupLightbox.tsx` — fullscreen portal (z-70) over the drawer: ←/→/Home/End, swipe, swipe-down or Esc to close (capture-phase, doesn't close the drawer), wheel / pinch / double-click zoom, drag to pan, step thumbnails, credit + source link. Grenade drawers use `NADE_DRAWER_WIDTH` (920).

## Next tasks (ideas)
1. Re-test `partial` lineups in CS2 Practice and promote the ones that still work; add `result` shots where sources lack them.
2. More flashes / molotovs / HE for Cache and Ancient from 2026 sources.

## Pulse for FACEIT (browser extension)
- Source: `extensions/pulse-faceit/` (Manifest V3, plain JS, Chrome/Edge/Brave/Opera/Firefox/Zen). Its own README describes structure and limits; demo stand: `node extensions/pulse-faceit/dev/server.js`.
- Not part of the Vite/TS build. The Pages workflow zips `manifest.json README.md src icons` into `dist/downloads/pulse-faceit.zip` → https://kri7tallik.github.io/stratify/downloads/pulse-faceit.zip
- Site page: `src/features/pulse/PulsePage.tsx` (route `/pulse`, "More" menu); version is read from the extension's `manifest.json`. Texts are `pulse.*` keys in `src/i18n/ui.ts`.
- When changing the extension, bump `version` in its `manifest.json`.
