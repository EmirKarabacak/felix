# Launch update (before 14 December 2026): design

Agreed with Emir in the project thread on 2026-12-08. Felix starts real use in the
workshop on 14 December; this update holds the changes he wants before that.
Nothing here reopens decisions in CLAUDE.md except where marked "changes".

## Why

Felix was built in October but never used on the floor (live data on
2026-12-08: 7 people, 2 test projects, last step action 10 November). Emir is
still testing and will wipe the data and start blank before the 14th. These
changes remove friction he found while testing. Anti-goal: a busier screen. Emir
wants every addition simple ("too complicated" is the failure mode).

## Goals

1. **Projeler: sort and filter instead of Takvim.** Takvim view is removed.
   One line under the page title, in both Aktif and Biten:
   `Firma: Tümü ▾` and `Sırala: Teslim tarihi ▾` (Teslim tarihi nearest first
   / En yeni / A-Z). Felix remembers both on the device until set back. A search
   box (name, code, firma) only in Biten, which is newest-finished first. No
   filter chips (only ~5 active projects at a time).
2. **Özet: finished jobs beyond this week.** "Bu hafta biten işler" gets a
   switch `Bu hafta / Bu ay / Tümü`.
3. **Nasıl kullanılır guide in Ayarlar**, Turkish and English (follows the
   language switch), next to the existing home-screen guide: add to home
   screen, allow alerts, start, finish with photo, Sorun bildir.
4. **Feedback ("Öneri / sorun yaz") in Ayarlar.** Anyone writes a message.
   Genel Müdür and IT see a list: name, date, message, newest first, with a
   "Çözüldü" tick. (Visibility is Claude's default; Emir did not object.)
5. **Finish photo per step type (changes the 0009 rule).** Türler gets a switch
   "Bitiş fotoğrafı gerekli", on by default. Off: "İşi bitir" finishes without
   the camera, for everyone. Approval rules unchanged. Enforced in
   `step_action` too.
6. **Kopyala a project.** On the project page (managers): new project named
   "<name> (kopya)", same firma, same steps in the same order, same assignees;
   no dates, files, photos, history, problems or delivery; a new automatic code.
7. **Sorun bildir: material lists.**
   - "Malzeme eksik": the material is picked from a searchable list (type a few
     letters); rows with a kalite list ask for kalite (AISI 304 / AISI 316L,
     S235JR / S275JR / S355JR, PVC-U / PVC-C, A2 / A4, EPDM / NBR / Viton,
     Duplex / Süper duplex); unit comes from the list; Miktar; optional Not;
     "Listede yok" falls back to typing. Stops the step as today.
   - New reason "Sarf malzeme eksik": picked from the sarf list, Miktar,
     optional Not. Opens a request for Satın alma and Bölüm Sorumluları (same
     states as Malzeme: Açık → Sipariş verildi → Geldi) but **does not stop the
     step** (Emir confirmed).
   - Lists live in Ayarlar > Malzemeler (managers, Genel Müdür, IT edit; two
     tabs Malzemeler / Sarf). Loaded once from Emir's approved file
     `/mnt/project-files/felix/malzeme/Aquafelix malzeme listesi (taslak 2).xlsx`
     (1,434 materials, 116 sarf; rows marked H in "Kalsın mı?" skipped).
     Generator: `felix/malzeme/kaynak/gen2.py` in project files.

8. **Satın alma shopping list.** In Talepler, open material and sarf requests
   can be seen two ways with one switch: `Tek tek` (each request, as today) and
   `Toplu` (grouped by material + kalite across projects: "2\" küresel vana,
   AISI 316L: 12 adet, 3 proje"), tapping a group shows its requests.
9. **Security tidy-up** (Claude's call, invisible): revoke EXECUTE from anon
   on the SECURITY DEFINER functions the Supabase linter lists (they already
   refuse without a sign-in), set search_path on `dosya_kok`, minimum password
   length 6 → 8 (`MIN_PASSWORD_LENGTH`; existing passwords keep working).

## Not in this update


Due-date reminders: Emir does not want them ("we are not rushing people, we
are trying to see how long everything takes"); Felix measures, it does not
push.


Bulk-adding people (Emir adds them once by hand), project chat (after launch),
electric/automation, pump and safety material (later), paid Supabase plan
(after the app is finished), keep-awake check and backups (Emir: "I will set it up later"), legal/KVKK screens (Emir collects signed agreement from each worker himself).

## Data wipe before launch

Separate step, run by Claude with the connector only on Emir's explicit go (it
cannot be undone). Open question to Emir: what stays. Claude's proposal: keep
Firmalar, Türler, Uzmanlıklar and the Genel Müdür and IT accounts; delete
projects, steps, files and photos (Storage too), talepler, alerts, feedback and
test people; restart codes at AF-26-001.

## Constraints (from CLAUDE.md)

New migration 0012, re-runnable and one transaction; front end works before it
runs (hide picker, photo switch, feedback, copy until ready). All text through
`t()` with English; colours only from tokens; all e2e suites green; screenshots
at desktop and phone width; Emir sees it before it goes live.

## Left to the builder

Table and function names, where the sort/filter state is stored, how Kopyala
is done (one database function preferred), migration-safe fallbacks.
