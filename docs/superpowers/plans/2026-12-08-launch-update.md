# Launch Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The changes Emir wants before Felix's first real day (14 Dec 2026): sort/filter on Projeler, Özet period, guide and feedback in Ayarlar, optional finish photo per step type, Kopyala, material and sarf pickers with kalite, Toplu talepler, security tidy-up.

**Architecture:** One database file `0012_lansman.sql` (schema + functions) and one data file `0013_malzeme_listesi.sql` (the approved list), both re-runnable, one transaction each. The app detects 0012 the usual way (missing column/table → feature hidden, `launchReady` in `workshop.tsx`). Pure helpers live in small `src/lib/*.ts` files; screens change in place.

**Tech Stack:** React + TypeScript + Vite, Supabase Postgres (RLS, plpgsql), Playwright e2e against `scripts/local-stack.ts`.

**Spec:** `docs/superpowers/specs/2026-12-08-launch-update-design.md`

## Global Constraints

- Every visible text through `t()`, Turkish key, English in `src/lib/en/*.ts`; `npx tsx scripts/check-i18n.ts` passes.
- Colours only from tokens in `src/styles.css`; touch targets ≥ 44px; inputs 16px.
- Migrations safe to run twice and as one transaction; the app works before they run.
- `0012` contains `drop` lines (constraint/function replacements), so Emir pastes it in the SQL Editor; `0013` has none (connector can run it).
- All suites in CLAUDE.md print "ALL ... PASSED"; screenshots desktop + phone.
- Nothing goes to `main` before Emir has seen it.

## Review Focus

1. A step type with the photo switch off, finished by a Personel whose level means "Onay bekliyor": must still go to approval, just without a photo.
2. Old app (cached) calling `sorun_bildir` with 5 arguments after 0012: must still work (keep the 5-arg call shape valid through defaults on one function).
3. Picker with "Listede yok": typed material is saved as text with no `malzeme_id`; Toplu groups it by its text.
4. Kopyala on a project whose assignee was removed (inactive): the copy leaves them off.
5. Sarf request on a step that is "Sorun bildirildi": allowed, and the step status does not change.

---

### Task 1: Database 0012 and its tests

**Files:**
- Create: `supabase/migrations/0012_lansman.sql`
- Create: `supabase/tests/stage10_lansman.sql` (run by `supabase/tests/run.sh`, which runs every `stage*.sql`)

**Produces:**
- `step_types.foto_gerekli boolean not null default true`
- `step_action(...)` same 5-arg signature; photo required only when `coalesce(st.foto_gerekli, true)` for the step's type.
- `malzemeler(id uuid pk, liste text check in ('malzeme','sarf'), kod text unique, ad text 1..200, kategori text, alt_grup text, teknik text, kaliteler text[] not null default '{}', birim text not null default 'adet', created_at)`; select: signed in; insert/update/delete: panel ceo/manager.
- `talepler.kind` allows `'sarf'`; new columns `kalite text (<=60)`, `malzeme_id uuid references malzemeler on delete set null`.
- `sorun_bildir(p_step_id uuid, p_reason text, p_note text default null, p_material text default null, p_quantity text default null, p_kalite text default null, p_malzeme_id uuid default null) returns uuid` (old 5-arg version dropped). `'Sarf malzeme eksik'` → kind `sarf`, material required, step status untouched, caller must be a manager or an assignee of the step.
- `talep_action`: `sarf` handled like `malzeme` (Satın alma or managers; siparis/geldi).
- `bildir_talep` / `bildir_talep_kapandi`: `kind in ('malzeme','sarf')` → `malzeme_talebi` / `malzeme_geldi`; detay `concat_ws(' · ', material, kalite, quantity)`.
- `geri_bildirimler(id, user_id default auth.uid(), mesaj text 1..2000, created_at, cozuldu_at, cozuldu_by)`; insert own row by anyone signed in; select own rows, or all for panel ceo; `geri_bildirim_cozuldu(p_id uuid, p_cozuldu boolean)` ceo only.
- `proje_kopyala(p_project_id uuid) returns uuid`: managers; new project "<name> (kopya)", same company and type, no due date; steps same name/type/position, status waiting, no dates; assignees copied only if active. Code comes from the 0011 trigger.
- Security: `revoke execute ... from anon` on every SECURITY DEFINER function in `public` except `has_users()`; trigger functions also from `authenticated`; `alter function public.dosya_kok(text) set search_path = public`.

- [ ] Step 1: Write `stage10_lansman.sql` asserting: finish without photo works when `foto_gerekli=false` and fails with 'İşi bitirmek için bir fotoğraf çekin.' when true; Personel without Usta still gets `review`; sarf talep keeps step `active`, notifies a Satın alma user with kind `malzeme_talebi`; non-assignee Personel cannot report sarf; 5-arg named call of `sorun_bildir` still works; Personel sees only own geri_bildirim, ceo sees all, Personel cannot mark çözüldü; `proje_kopyala` by Personel fails, by manager copies 3 steps and only active assignees, code like `AF-__-___`; anon cannot execute `step_action`, can execute `has_users`.
- [ ] Step 2: `./supabase/tests/run.sh` → stage10 fails (0012 missing).
- [ ] Step 3: Write `0012_lansman.sql`.
- [ ] Step 4: `./supabase/tests/run.sh` → all stages pass (0012 applied twice by running the file a second time inside the test).
- [ ] Step 5: Commit.

### Task 2: Material data 0013

**Files:** Create `supabase/migrations/0013_malzeme_listesi.sql` (generated), `scripts/malzeme-sql.py` (reads the approved xlsx, writes the SQL).

- [ ] Step 1: Script: rows from sheets "Malzemeler" (liste malzeme) and "Sarf malzemeler" (liste sarf) where "Kalsın mı?" ≠ H; `insert ... on conflict (kod) do nothing`; kaliteler split on ", ".
- [ ] Step 2: Generate; run 0012 + 0013 locally twice; `select liste, count(*)` → malzeme 1434, sarf 116.
- [ ] Step 3: Commit.

### Task 3: Data layer

**Files:** Modify `src/lib/workshop.tsx`, `src/lib/supabase.ts` (`MIN_PASSWORD_LENGTH` in `shared/username.ts` → 8). Create `src/lib/malzeme.ts`.

**Produces:**
- `StepType.foto_gerekli: boolean` (true before 0012), `Raw.launchReady: boolean` (step_types has `foto_gerekli`).
- `TalepKind = 'malzeme' | 'cizim' | 'sarf'`, `Talep.kalite: string | null`, `Talep.malzeme_id: string | null`.
- `PROBLEM_REASONS` = `['Malzeme eksik', 'Sarf malzeme eksik', 'Çizim hatalı', 'Makine arızası', 'Başka bir sorun']`, the sarf one only offered when `launchReady`.
- `reportProblem(data, stepId, reason, note, material?, quantity?, kalite?, malzemeId?)`.
- `canHandleTalep`: sarf like malzeme.
- `src/lib/malzeme.ts`: `type Malzeme = { id; liste: 'malzeme'|'sarf'; kod; ad; kategori; alt_grup; teknik; kaliteler: string[]; birim }`; `loadMalzemeler(): Promise<Malzeme[]>` cached per page load with `invalidateMalzemeler()`; `searchMalzeme(list, query, limit = 30): Malzeme[]` (Turkish-insensitive: lower with 'tr', ignore ", ', spaces collapse; every word must appear in ad, kod or teknik; earlier-word-start matches first); `kopyala(projectId) → rpc proje_kopyala`; geri bildirim calls `geriBildirimGonder(mesaj)`, `loadGeriBildirimler()`, `geriBildirimCozuldu(id, on)`.
- Test: `scripts/unit-launch.ts` (run with `npx tsx`) asserting `searchMalzeme` finds "küresel vana 2" → PVC/Paslanmaz 2" rows first, "kuresel" finds "küresel", empty query → [].

### Task 4: Projeler and Özet

**Files:** Modify `src/pages/Projeler.tsx`, `src/pages/Ozet.tsx`; delete `src/components/Timeline.tsx` and its CSS; create `src/lib/projeListe.ts`.

**Produces:** `sortProjects(list: Project[], mode: 'teslim'|'yeni'|'ad', data: Workshop, finished: boolean): Project[]` ('teslim': due date ascending, none last; 'yeni': Aktif by created_at desc, Biten by last step finished_at desc; 'ad': `localeCompare(…,'tr')`), `filterProjects(list, firmaId: string | null, query: string, data): Project[]` (query matches name, code, company name, Turkish-insensitive). Stored per device: `felix.projeler.firma`, `felix.projeler.sirala.aktif` (default teslim), `felix.projeler.sirala.biten` (default yeni). Search box only in Biten. Özet: `Biten işler` switch `Bu hafta | Bu ay | Tümü` (`felix.ozet.donem`, default hafta), tile label follows.
- Update `scripts/e2e-approval.mjs`: replace the Takvim checks with sort/filter checks (2 projects, two firms: Firma filter shows one; Sırala A-Z order).

### Task 5: Ayarlar: guide, feedback; Türler photo switch; finish without photo; Kopyala

**Files:** Modify `src/pages/Ayarlar.tsx`, `src/pages/Turler.tsx`, `src/components/StepDialog.tsx`, `src/pages/ProjeDetay.tsx`; create `src/components/NasilKullanilir.tsx`, `src/components/GeriBildirim.tsx`.

- Guide: collapsible sections Ana ekrana ekle (reuse existing guide), Bildirimlere izin ver, İşe başla, İşi bitir (fotoğraf), Sorun bildir, Malzeme/Sarf eksik; text only, Turkish keys with English.
- Feedback: textarea (max 2000) + "Gönder", success note; ceo also sees "Gelen geri bildirimler" list: name, date (`formatMoment`), message, "Çözüldü" toggle, open ones first.
- Türler: per step type row a switch "Bitiş fotoğrafı gerekli" (only when `launchReady`), `update step_types set foto_gerekli`.
- StepDialog: when the step's type has `foto_gerekli === false`, "İşi bitir" calls `stepAction(id,'finish')` directly, no camera.
- ProjeDetay: managers get "Kopyala" (confirm dialog "Bu projenin bir kopyası oluşturulsun mu?"), then navigate to `/projeler/<new id>`.

### Task 6: Sorun bildir pickers, Ayarlar > Malzemeler, Talepler Toplu

**Files:** Modify `src/components/StepDialog.tsx`, `src/components/Talepler.tsx`, `src/pages/Ayarlar.tsx`, routes in `src/App.tsx`; create `src/components/MalzemeSec.tsx`, `src/pages/Malzemeler.tsx`.

- `MalzemeSec({ liste, value, onChange })`: search input, up to 30 matches (name + teknik small), selecting shows the item with "Değiştir"; kalite segmented buttons when `kaliteler.length` (required then); "Listede yok, yaz" switches to free text. Miktar: number input + the item's birim (free text mode: birim select adet/m/kg/L/takım).
- Malzeme eksik and Sarf malzeme eksik both use it (liste malzeme / sarf); stored `material` = ad, `kalite`, `quantity` = "4 adet", `malzeme_id`.
- Malzemeler page (managers, Genel Müdür, IT; link in Ayarlar next to Firmalar): tabs Malzemeler / Sarf, search, add (ad, birim, kaliteler comma list, teknik), edit, remove (confirm).
- Talepler: switch `Tek tek | Toplu` (only when open malzeme/sarf requests > 0). Toplu: groups by `malzeme_id ?? lower(material)` + kalite; quantity summed when every quantity starts with a number and units match, else "n talep"; shows "· k proje"; tap expands to the separate requests.

### Task 7: e2e for the launch update, all suites, screenshots

**Files:** Create `scripts/e2e-launch.mjs` (`FELIX_MIGRATIONS_UNTIL=0011 scripts/local-up.sh && node scripts/e2e-launch.mjs`): before 0012 no picker/sarf/feedback/Kopyala/photo switch and Felix works; run 0012+0013; then: photo switch off → finish with no camera; Malzeme eksik pick "2\" küresel vana", kalite AISI 316L, 4 → talep text; Sarf eksik keeps step active and Satın alma sees it; Toplu groups two requests "8 adet · 2 proje"; feedback by Personel seen by Genel Müdür, Çözüldü; Kopyala creates "(kopya)" with steps; Firma filter and Sırala; Özet Bu ay; phone screenshots. Update CLAUDE.md (decisions, tests list, 0012/0013 to run). Run every suite; push branch; PR; show Emir.
