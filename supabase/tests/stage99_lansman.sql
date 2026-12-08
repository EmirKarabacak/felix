-- Tests for the launch update (0012). Runs after the earlier test files:
--   ...0a Genel Müdür, ...0b Bölüm Sorumlusu, ...0c Personel in İmalat,
--   ...f2 Satın alma (stage 6).

\set ON_ERROR_STOP on

-- The migration can be run again without harm.
\ir ../migrations/0012_lansman.sql
\ir ../migrations/0012_lansman.sql

create function pg_temp.expect(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', label; end if;
  raise notice 'ok: %', label;
end $$;

create function pg_temp.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok: % (refused: %)', label, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % was allowed', label;
end $$;

create function pg_temp.as_user(id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', id)::text, false)
$$;

\set gm '00000000-0000-0000-0000-00000000000a'
\set bs '00000000-0000-0000-0000-00000000000b'
\set worker '00000000-0000-0000-0000-00000000000c'
\set satinalma '00000000-0000-0000-0000-0000000000f2'

-- ---- Security tidy-up ----
select pg_temp.expect(not has_function_privilege('anon', 'public.step_action(uuid, text, text, text, text)', 'EXECUTE'),
  'without signing in, step_action cannot be called');
select pg_temp.expect(not has_function_privilege('anon', 'public.current_panel()', 'EXECUTE'), 'nor current_panel');
select pg_temp.expect(has_function_privilege('anon', 'public.has_users()', 'EXECUTE'), 'has_users still can (sign-in page)');
select pg_temp.expect(has_function_privilege('authenticated', 'public.step_action(uuid, text, text, text, text)', 'EXECUTE'),
  'signed-in people still can call step_action');
select pg_temp.expect(not has_function_privilege('authenticated', 'public.musteri_raporu(text)', 'EXECUTE'),
  'the customer report function stays server-only');
select pg_temp.expect(not has_function_privilege('authenticated', 'public.protect_profile_fields()', 'EXECUTE'),
  'trigger functions cannot be called directly');
select pg_temp.expect((select 'search_path=public' = any (proconfig) from pg_proc where proname = 'dosya_kok'), 'dosya_kok has a fixed search_path');

-- ---- Setup: a project with three steps, two step types ----
set role authenticated;
select pg_temp.as_user(:'bs');
insert into public.step_types (name, foto_gerekli) values ('Sipariş ver (test)', false) returning id as st_nophoto \gset
insert into public.step_types (name) values ('Montaj (test)') returning id as st_photo \gset
select pg_temp.expect((select foto_gerekli from public.step_types where id = :'st_photo'), 'a new step type needs a finish photo by default');
select public.create_project('Lansman projesi') as p \gset
insert into public.project_steps (project_id, step_type_id, name, position) values
  (:'p', :'st_nophoto', 'Sipariş', 1), (:'p', :'st_photo', 'Montaj', 2), (:'p', null, 'Test', 3);
select id as s1 from public.project_steps where project_id = :'p' and position = 1 \gset
select id as s2 from public.project_steps where project_id = :'p' and position = 2 \gset
select id as s3 from public.project_steps where project_id = :'p' and position = 3 \gset
insert into public.step_assignees (step_id, user_id) values (:'s1', :'worker'), (:'s2', :'worker'), (:'s3', :'worker');

-- ---- Finish photo per step type ----
select pg_temp.as_user(:'worker');
select public.step_action(:'s1', 'start');
select pg_temp.expect(public.step_action(:'s1', 'finish') = 'review',
  'a step whose type needs no photo finishes without one, and still waits for approval');
select pg_temp.expect((select finish_photo_id is null from public.project_steps where id = :'s1'), 'with no photo stored');
select pg_temp.fails(format('select public.step_action(%L, ''finish'')', :'s2'), 'a step whose type needs a photo cannot finish without one');
select pg_temp.fails(format('select public.step_action(%L, ''finish'')', :'s3'), 'nor can a step with no type');

-- ---- Sarf malzeme eksik ----
select public.step_action(:'s2', 'start');
select public.sorun_bildir(:'s2', 'Sarf malzeme eksik', 'Acil', 'Kaynak teli SG2 1,0 mm', '2 kg') as sarf \gset
select pg_temp.expect((select status = 'active' from public.project_steps where id = :'s2'), 'a sarf request does not stop the step');
select pg_temp.expect((select kind = 'sarf' and material = 'Kaynak teli SG2 1,0 mm' and quantity = '2 kg' and status = 'acik' from public.talepler where id = :'sarf'),
  'it opens a sarf request');
reset role;
select pg_temp.expect(exists (select 1 from public.bildirimler where user_id = :'satinalma' and talep_id = :'sarf' and kind = 'malzeme_talebi'),
  'Satın alma is told about it');
set role authenticated;
select pg_temp.fails(format('select public.sorun_bildir(%L, ''Sarf malzeme eksik'', null, null)', :'s2'), 'a sarf request needs the item');

-- Someone not on the step cannot ask.
select pg_temp.as_user(:'satinalma');
select pg_temp.fails(format('select public.sorun_bildir(%L, ''Sarf malzeme eksik'', null, ''Disk'')', :'s2'), 'only people on the step report sarf');
-- Satın alma moves it along like a material request.
select pg_temp.expect(public.talep_action(:'sarf', 'siparis') = 'siparis', 'Satın alma orders a sarf request');
select pg_temp.expect(public.talep_action(:'sarf', 'geldi') = 'geldi', 'and marks it arrived');
reset role;
select pg_temp.expect(exists (select 1 from public.bildirimler where user_id = :'worker' and talep_id = :'sarf' and kind = 'malzeme_geldi'),
  'the reporter is told it arrived');
set role authenticated;

-- ---- Malzeme eksik with kalite and the picked item ----
select pg_temp.as_user(:'bs');
insert into public.malzemeler (liste, kod, ad, kaliteler, birim) values ('malzeme', 'T-1', 'Paslanmaz boru 2" (DN50)', '{AISI 304,AISI 316L}', 'm')
  returning id as m1 \gset
select pg_temp.as_user(:'worker');
select pg_temp.fails($$insert into public.malzemeler (ad) values ('x')$$, 'Personel cannot add to the material list');
select pg_temp.expect((select count(*) from public.malzemeler where id = :'m1') = 1, 'but sees it');
select public.sorun_bildir(:'s2', 'Malzeme eksik', null, 'Paslanmaz boru 2" (DN50)', '6 m', 'AISI 316L', :'m1') as mt \gset
select pg_temp.expect((select kalite = 'AISI 316L' and malzeme_id = :'m1' and kind = 'malzeme' from public.talepler where id = :'mt'),
  'a material request keeps the kalite and the picked item');
select pg_temp.expect((select status = 'problem' from public.project_steps where id = :'s2'), 'and stops the step as before');
reset role;
select pg_temp.expect((select detay from public.bildirimler where user_id = :'satinalma' and talep_id = :'mt') = 'Paslanmaz boru 2" (DN50) · AISI 316L · 6 m',
  'the alert names the material, kalite and quantity');
set role authenticated;
-- The five-argument call of an app not yet reloaded still works.
select pg_temp.as_user(:'worker');
select public.step_action(:'s2', 'start');
select public.sorun_bildir(p_step_id => :'s2', p_reason => 'Malzeme eksik', p_note => null, p_material => 'Vana', p_quantity => '1') as old \gset
select pg_temp.expect((select kalite is null and malzeme_id is null from public.talepler where id = :'old'), 'the old call shape still opens a request');

-- ---- Geri bildirim ----
insert into public.geri_bildirimler (mesaj) values ('Buton küçük');
select pg_temp.fails($$insert into public.geri_bildirimler (user_id, mesaj) values ('00000000-0000-0000-0000-00000000000b', 'sahte')$$,
  'nobody writes in another person''s name');
select pg_temp.as_user(:'bs');
insert into public.geri_bildirimler (mesaj) values ('Liste uzun');
select pg_temp.expect((select count(*) from public.geri_bildirimler) = 1, 'a Bölüm Sorumlusu sees only their own feedback');
select pg_temp.fails(format('select public.geri_bildirim_cozuldu(%L)', (select id from public.geri_bildirimler limit 1)), 'and cannot close it');
select pg_temp.as_user(:'gm');
select pg_temp.expect((select count(*) from public.geri_bildirimler) = 2, 'Genel Müdür sees all feedback');
select id as gb from public.geri_bildirimler where mesaj = 'Buton küçük' \gset
select public.geri_bildirim_cozuldu(:'gb');
select pg_temp.expect((select cozuldu_at is not null and cozuldu_by = :'gm' from public.geri_bildirimler where id = :'gb'), 'and marks it Çözüldü');
select public.geri_bildirim_cozuldu(:'gb', false);
select pg_temp.expect((select cozuldu_at is null from public.geri_bildirimler where id = :'gb'), 'or opens it again');

-- ---- Kopyala ----
select pg_temp.as_user(:'worker');
select pg_temp.fails(format('select public.proje_kopyala(%L)', :'p'), 'Personel cannot copy a project');
reset role;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e9');
insert into public.profiles (id, full_name, username, panel, active) values ('00000000-0000-0000-0000-0000000000e9', 'Ayrılan', 'ayrilan', 'worker', false);
insert into public.step_assignees (step_id, user_id) values (:'s3', '00000000-0000-0000-0000-0000000000e9');
set role authenticated;
select pg_temp.as_user(:'bs');
select public.proje_kopyala(:'p') as kopya \gset
select pg_temp.expect((select name = 'Lansman projesi (kopya)' and due_date is null and code ~ '^AF-[0-9]{2}-[0-9]{3,}$' and code <> (select code from public.projects where id = :'p')
  from public.projects where id = :'kopya'), 'Kopyala makes "(kopya)" with its own code and no date');
select pg_temp.expect((select string_agg(name || ':' || status, ',' order by position) from public.project_steps where project_id = :'kopya') = 'Sipariş:waiting,Montaj:waiting,Test:waiting',
  'with the same steps in order, not started');
select pg_temp.expect((select count(*) from public.step_assignees sa join public.project_steps s on s.id = sa.step_id where s.project_id = :'kopya') = 3,
  'and the same people, without those who left');
select pg_temp.expect((select count(*) from public.talepler where project_id = :'kopya') = 0, 'and no requests');

reset role;
\echo ALL LAUNCH TESTS PASSED
