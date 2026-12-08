-- Launch update (before Felix's first real day, 14 December 2026).
--
-- * Step types can say a finish needs no photo (Türler: "Bitiş fotoğrafı
--   gerekli", on by default). step_action asks for the photo only when it is on.
-- * Material lists (malzemeler): "Malzeme eksik" and the new "Sarf malzeme
--   eksik" pick from them, with a quality (kalite) where the item has one.
--   A sarf request does not stop the step; it only opens a request for
--   Satın alma and the Bölüm Sorumluları. The list itself is 0013.
-- * Geri bildirim: anyone writes; Genel Müdür and IT read them all.
-- * Kopyala: a new project with the same steps and people.
-- * Security tidy-up: database functions can no longer be called without
--   signing in (has_users excepted: the sign-in page needs it).
--
-- Safe to run more than once; works as one transaction. It replaces a
-- constraint and an old function, so it has "drop" lines: paste it in the
-- Supabase SQL Editor.

-- ---- Finish photo per step type ----
alter table public.step_types add column if not exists foto_gerekli boolean not null default true;

create or replace function public.step_action(
  p_step_id uuid,
  p_action text,
  p_reason text default null,
  p_note text default null,
  p_photo_path text default null
)
returns public.step_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_panel public.panel := public.current_panel();
  v_step public.project_steps%rowtype;
  v_manages boolean;
  v_new public.step_status;
  v_kind text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_photo uuid;
begin
  if v_panel is null then
    raise exception 'Oturum bulunamadı.' using errcode = '42501';
  end if;

  select * into v_step from public.project_steps where id = p_step_id for update;
  if not found then
    raise exception 'Adım bulunamadı.' using errcode = 'P0002';
  end if;

  v_manages := v_panel in ('ceo', 'manager');
  if not v_manages and not exists (
    select 1 from public.step_assignees where step_id = p_step_id and user_id = auth.uid()
  ) then
    raise exception 'Bu adım size atanmamış.' using errcode = '42501';
  end if;

  if p_action = 'start' and v_step.status in ('waiting', 'problem') then
    v_new := 'active';
    v_kind := case when v_step.status = 'problem' then 'resolved' else 'started' end;
  elsif p_action = 'finish' and v_step.status in ('waiting', 'active') then
    -- The photo: an image this person has just added to this step, not used
    -- for an earlier finish. Needed unless the step type says otherwise (0012).
    select d.id into v_photo
    from public.dosyalar d
    where p_photo_path is not null
      and d.storage_path = p_photo_path
      and d.step_id = p_step_id
      and d.eski_at is null
      and d.uploaded_by = auth.uid()
      and coalesce(d.mime, '') like 'image/%'
      and not exists (select 1 from public.step_events e where e.dosya_id = d.id);
    if v_photo is null and coalesce(
      (select st.foto_gerekli from public.step_types st where st.id = v_step.step_type_id), true
    ) then
      raise exception 'İşi bitirmek için bir fotoğraf çekin.' using errcode = '22023';
    end if;
    -- The finisher's level in the step's uzmanlık decides (0008).
    if v_manages or (
      coalesce(public.current_bolum() = 'imalat', false)
      and exists (
        select 1
        from public.step_types st
        join public.kisi_uzmanliklari ku on ku.uzmanlik_id = st.uzmanlik_id
        where st.id = v_step.step_type_id and ku.user_id = auth.uid() and ku.seviye = 'usta'
      )
    ) then
      v_new := 'done';
      v_kind := 'finished';
    else
      v_new := 'review';
      v_kind := 'submitted';
    end if;
  elsif p_action = 'problem' and v_step.status in ('waiting', 'active') then
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'Sorunun ne olduğunu seçin.' using errcode = '22023';
    end if;
    v_new := 'problem';
    v_kind := 'problem';
  elsif p_action = 'approve' and v_manages and v_step.status = 'review' then
    v_new := 'done';
    v_kind := 'approved';
  elsif p_action = 'reject' and v_manages and v_step.status = 'review' then
    if v_note is null then
      raise exception 'Neden geri gönderdiğinizi yazın.' using errcode = '22023';
    end if;
    v_new := 'active';
    v_kind := 'rejected';
  elsif p_action = 'reopen' and v_manages and v_step.status = 'done' then
    v_new := 'active';
    v_kind := 'reopened';
  elsif p_action = 'reset' and v_manages and v_step.status <> 'waiting' then
    v_new := 'waiting';
    v_kind := 'reset';
  else
    raise exception 'Bu adım şu anda bu işleme uygun değil.' using errcode = '22023';
  end if;

  update public.project_steps set
    status = v_new,
    problem_reason = case when v_new = 'problem' then btrim(p_reason) else null end,
    problem_note = case when v_new = 'problem' then v_note else null end,
    started_at = case
      when v_new = 'waiting' then null
      when v_new in ('active', 'review', 'done') then coalesce(started_at, now())
      else started_at
    end,
    submitted_at = case
      when v_kind = 'submitted' then now()
      when v_kind = 'approved' then submitted_at
      else null
    end,
    finished_at = case
      when v_kind = 'approved' then coalesce(submitted_at, now())
      when v_new = 'done' then now()
      else null
    end,
    review_note = case
      when v_kind = 'rejected' then v_note
      when v_new in ('active', 'problem') and v_kind not in ('reopened') then review_note
      else null
    end,
    finish_photo_id = case
      when v_kind in ('submitted', 'finished') then v_photo
      when v_new = 'waiting' then null
      else finish_photo_id
    end
  where id = p_step_id;

  insert into public.step_events (project_id, step_id, actor_id, kind, detail, dosya_id)
  values (
    v_step.project_id, p_step_id, auth.uid(), v_kind,
    case
      when v_new = 'problem' then btrim(p_reason) || coalesce(': ' || v_note, '')
      when v_kind = 'rejected' then v_note
    end,
    v_photo
  );

  return v_new;
end;
$$;

revoke all on function public.step_action(uuid, text, text, text, text) from public, anon;
grant execute on function public.step_action(uuid, text, text, text, text) to authenticated;

-- ---- Material lists ----
create table if not exists public.malzemeler (
  id uuid primary key default gen_random_uuid(),
  liste text not null default 'malzeme' check (liste in ('malzeme', 'sarf')),
  kod text unique,
  ad text not null check (length(btrim(ad)) between 1 and 200),
  kategori text check (kategori is null or length(kategori) <= 100),
  alt_grup text check (alt_grup is null or length(alt_grup) <= 100),
  teknik text check (teknik is null or length(teknik) <= 400),
  kaliteler text[] not null default '{}',
  birim text not null default 'adet' check (length(btrim(birim)) between 1 and 20),
  created_at timestamptz not null default now()
);

create index if not exists malzemeler_liste_idx on public.malzemeler (liste);

alter table public.malzemeler enable row level security;

drop policy if exists malzeme_select on public.malzemeler;
create policy malzeme_select on public.malzemeler
  for select to authenticated using (public.current_panel() is not null);
drop policy if exists malzeme_insert on public.malzemeler;
create policy malzeme_insert on public.malzemeler
  for insert to authenticated with check (public.current_panel() in ('ceo', 'manager'));
drop policy if exists malzeme_update on public.malzemeler;
create policy malzeme_update on public.malzemeler
  for update to authenticated
  using (public.current_panel() in ('ceo', 'manager'))
  with check (public.current_panel() in ('ceo', 'manager'));
drop policy if exists malzeme_delete on public.malzemeler;
create policy malzeme_delete on public.malzemeler
  for delete to authenticated using (public.current_panel() in ('ceo', 'manager'));

grant select, insert, update, delete on public.malzemeler to authenticated;
grant all on public.malzemeler to service_role;

-- ---- Requests: sarf, kalite and the picked item ----
alter table public.talepler drop constraint if exists talepler_kind_check;
alter table public.talepler add constraint talepler_kind_check check (kind in ('malzeme', 'cizim', 'sarf'));
alter table public.talepler add column if not exists kalite text check (kalite is null or length(kalite) <= 60);
alter table public.talepler add column if not exists malzeme_id uuid references public.malzemeler (id) on delete set null;

-- The old five-argument version is replaced by the one below, which still
-- accepts the same five arguments (an app not yet reloaded keeps working).
drop function if exists public.sorun_bildir(uuid, text, text, text, text);

-- Reports a problem on a step, and for "Malzeme eksik" or "Çizim hatalı" also
-- opens a request. "Sarf malzeme eksik" only opens a request: the step goes on.
create or replace function public.sorun_bildir(
  p_step_id uuid,
  p_reason text,
  p_note text default null,
  p_material text default null,
  p_quantity text default null,
  p_kalite text default null,
  p_malzeme_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind text := case btrim(coalesce(p_reason, ''))
    when 'Malzeme eksik' then 'malzeme'
    when 'Sarf malzeme eksik' then 'sarf'
    when 'Çizim hatalı' then 'cizim'
  end;
  v_material text := nullif(btrim(coalesce(p_material, '')), '');
  v_panel public.panel := public.current_panel();
  v_id uuid;
begin
  if v_kind in ('malzeme', 'sarf') and v_material is null then
    raise exception 'Hangi malzemenin eksik olduğunu yazın.' using errcode = '22023';
  end if;
  if v_kind = 'sarf' then
    if v_panel is null then
      raise exception 'Oturum bulunamadı.' using errcode = '42501';
    end if;
    if not exists (select 1 from public.project_steps where id = p_step_id) then
      raise exception 'Adım bulunamadı.' using errcode = 'P0002';
    end if;
    if v_panel not in ('ceo', 'manager') and not exists (
      select 1 from public.step_assignees where step_id = p_step_id and user_id = auth.uid()
    ) then
      raise exception 'Bu adım size atanmamış.' using errcode = '42501';
    end if;
  else
    perform public.step_action(p_step_id, 'problem', p_reason, p_note);
  end if;
  if v_kind is null then
    return null;
  end if;
  insert into public.talepler (project_id, step_id, kind, material, quantity, kalite, malzeme_id, note, created_by)
  select ps.project_id, ps.id, v_kind,
         case when v_kind <> 'cizim' then v_material end,
         case when v_kind <> 'cizim' then nullif(btrim(coalesce(p_quantity, '')), '') end,
         case when v_kind <> 'cizim' then nullif(btrim(coalesce(p_kalite, '')), '') end,
         case when v_kind <> 'cizim' then p_malzeme_id end,
         nullif(btrim(coalesce(p_note, '')), ''),
         auth.uid()
  from public.project_steps ps where ps.id = p_step_id
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.sorun_bildir(uuid, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.sorun_bildir(uuid, text, text, text, text, text, uuid) to authenticated;

-- Moves a request along; sarf requests go like material ones (0012).
create or replace function public.talep_action(p_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_panel public.panel := public.current_panel();
  v_talep public.talepler%rowtype;
  v_status text;
  v_malzeme boolean;
begin
  if v_panel is null then
    raise exception 'Oturum bulunamadı.' using errcode = '42501';
  end if;
  select * into v_talep from public.talepler where id = p_id for update;
  if not found then
    raise exception 'Talep bulunamadı.' using errcode = 'P0002';
  end if;
  v_malzeme := v_talep.kind in ('malzeme', 'sarf');
  if not coalesce(
    v_panel in ('ceo', 'manager')
    or (v_malzeme and public.current_bolum() = 'satinalma')
    or (v_talep.kind = 'cizim' and public.current_bolum() = 'tasarim'),
    false
  ) then
    raise exception 'Bu talebi yalnızca ilgili bölüm ve sorumlular yönetebilir.' using errcode = '42501';
  end if;

  if p_action = 'ilgilen' and v_talep.status in ('acik', 'siparis') then
    v_status := v_talep.status;
  elsif p_action = 'siparis' and v_malzeme and v_talep.status = 'acik' then
    v_status := 'siparis';
  elsif p_action = 'geldi' and v_malzeme and v_talep.status in ('acik', 'siparis') then
    v_status := 'geldi';
  elsif p_action = 'cozuldu' and v_talep.kind = 'cizim' and v_talep.status = 'acik' then
    v_status := 'cozuldu';
  else
    raise exception 'Bu talep şu anda bu işleme uygun değil.' using errcode = '22023';
  end if;

  update public.talepler set
    status = v_status,
    handler_id = case when p_action = 'ilgilen' then auth.uid() else coalesce(handler_id, auth.uid()) end,
    handled_at = case when p_action = 'ilgilen' or handler_id is null then now() else handled_at end,
    ordered_at = case when v_status = 'siparis' then now() else ordered_at end,
    closed_at = case when v_status in ('geldi', 'cozuldu') then now() else null end,
    closed_by = case when v_status in ('geldi', 'cozuldu') then auth.uid() else null end
  where id = p_id;
  return v_status;
end;
$$;

revoke all on function public.talep_action(uuid, text) from public, anon;
grant execute on function public.talep_action(uuid, text) to authenticated;

-- Alerts for requests (0010): sarf counts as material.
create or replace function public.bildir_talep()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_malzeme boolean := new.kind in ('malzeme', 'sarf');
  v_kind text := case when new.kind in ('malzeme', 'sarf') then 'malzeme_talebi' else 'cizim_talebi' end;
  v_detay text := case when new.kind in ('malzeme', 'sarf') then concat_ws(' · ', new.material, new.kalite, new.quantity) else new.note end;
  v_users uuid[];
begin
  if new.step_id is null then
    return new;
  end if;
  select coalesce(array_agg(p.id), '{}') into v_users
  from public.profiles p
  left join public.bolumler b on b.id = p.bolum_id
  where p.active and (
    p.panel in ('ceo', 'manager')
    or (v_malzeme and b.kod = 'satinalma')
    or (new.kind = 'cizim' and b.kod = 'tasarim')
  );

  update public.bildirimler set kind = v_kind, talep_id = new.id, sebep = null, detay = v_detay
  where step_id = new.step_id and kind = 'sorun' and created_at = now() and pushed_at is null
    and user_id = any (v_users);

  perform public.bildir(
    array(select u from unnest(v_users) u
          where not exists (select 1 from public.bildirimler b where b.user_id = u and b.talep_id = new.id)),
    v_kind, new.step_id, new.id, null, v_detay);
  return new;
end;
$$;

create or replace function public.bildir_talep_kapandi()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.step_id is not null and new.created_by is not null then
    perform public.bildir(
      array[new.created_by],
      case when new.kind in ('malzeme', 'sarf') then 'malzeme_geldi' else 'cizim_duzeltildi' end,
      new.step_id, new.id, null,
      case when new.kind in ('malzeme', 'sarf') then concat_ws(' · ', new.material, new.kalite, new.quantity) end);
  end if;
  return new;
end;
$$;

-- ---- Geri bildirim ----
create table if not exists public.geri_bildirimler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  mesaj text not null check (length(btrim(mesaj)) between 1 and 2000),
  created_at timestamptz not null default now(),
  cozuldu_at timestamptz,
  cozuldu_by uuid references public.profiles (id) on delete set null
);

alter table public.geri_bildirimler enable row level security;

drop policy if exists geri_bildirim_select on public.geri_bildirimler;
create policy geri_bildirim_select on public.geri_bildirimler
  for select to authenticated
  using (user_id = auth.uid() or public.current_panel() = 'ceo');
drop policy if exists geri_bildirim_insert on public.geri_bildirimler;
create policy geri_bildirim_insert on public.geri_bildirimler
  for insert to authenticated
  with check (user_id = auth.uid() and public.current_panel() is not null and cozuldu_at is null and cozuldu_by is null);

grant select, insert on public.geri_bildirimler to authenticated;
grant all on public.geri_bildirimler to service_role;

-- "Çözüldü", or with false undone. Genel Müdür and IT only.
create or replace function public.geri_bildirim_cozuldu(p_id uuid, p_cozuldu boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_panel() is distinct from 'ceo' then
    raise exception 'Geri bildirimleri yalnızca Genel Müdür ve IT kapatabilir.' using errcode = '42501';
  end if;
  update public.geri_bildirimler set
    cozuldu_at = case when p_cozuldu then coalesce(cozuldu_at, now()) end,
    cozuldu_by = case when p_cozuldu then coalesce(cozuldu_by, auth.uid()) end
  where id = p_id;
  if not found then
    raise exception 'Geri bildirim bulunamadı.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.geri_bildirim_cozuldu(uuid, boolean) from public, anon;
grant execute on function public.geri_bildirim_cozuldu(uuid, boolean) to authenticated;

-- ---- Kopyala ----
-- A new project with the same name plus "(kopya)", firma, type, steps and
-- people (only people still active). No dates, files, photos, history,
-- problems or delivery. The code comes by itself (0011).
create or replace function public.proje_kopyala(p_project_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src public.projects%rowtype;
  v_id uuid;
begin
  if public.current_panel() not in ('ceo', 'manager') or public.current_panel() is null then
    raise exception 'Projeyi yalnızca Genel Müdür, IT ve Bölüm Sorumluları kopyalayabilir.' using errcode = '42501';
  end if;
  select * into v_src from public.projects where id = p_project_id;
  if not found then
    raise exception 'Proje bulunamadı.' using errcode = 'P0002';
  end if;

  insert into public.projects (name, project_type_id, company_id, created_by)
  values (left(v_src.name || ' (kopya)', 200), v_src.project_type_id, v_src.company_id, auth.uid())
  returning id into v_id;

  create temp table if not exists pg_temp.kopya_adim (eski uuid, yeni uuid) on commit drop;
  delete from pg_temp.kopya_adim;
  with eski as (
    select id, step_type_id, name, position, row_number() over (order by position, id) as n
    from public.project_steps where project_id = p_project_id
  ), yeni as (
    insert into public.project_steps (project_id, step_type_id, name, position)
    select v_id, step_type_id, name, position from eski order by n
    returning id, position, name
  )
  insert into pg_temp.kopya_adim (eski, yeni)
  select e.id, y.id from eski e join yeni y on y.position = e.position and y.name = e.name;

  insert into public.step_assignees (step_id, user_id)
  select distinct k.yeni, sa.user_id
  from pg_temp.kopya_adim k
  join public.step_assignees sa on sa.step_id = k.eski
  join public.profiles p on p.id = sa.user_id and p.active;

  return v_id;
end;
$$;

revoke all on function public.proje_kopyala(uuid) from public, anon;
grant execute on function public.proje_kopyala(uuid) to authenticated;

-- ---- Security tidy-up ----
alter function public.dosya_kok(text) set search_path = public;

-- No database function can be called without signing in, except has_users
-- (the sign-in page asks it whether Felix is set up). Functions signed-in
-- people could call stay callable for them; trigger functions are called by
-- nobody directly.
do $$
declare
  f record;
begin
  for f in
    select p.oid, p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as is_trigger,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.proname <> 'has_users'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.is_trigger then
      execute format('revoke all on function %s from authenticated', f.sig);
    elsif f.signed_in then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end
$$;

notify pgrst, 'reload schema';
