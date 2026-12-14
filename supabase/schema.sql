-- ============================================================
--  E-Rapor Pondok Pesantren Al I'tisham — database Supabase
--  Jalankan sekali di Supabase: SQL Editor -> New query -> tempel -> Run.
--  Aman dijalankan ulang (tidak menghapus data).
--
--  Setiap sheet Google Spreadsheet disimpan sebagai:
--    erapor_kepala : judul kolom tiap sheet
--    erapor_baris  : satu baris sheet = satu baris tabel (isi kolom di "data", format JSON)
--    erapor_kv     : sesi login & penanda (pengganti CacheService)
--  Tampilan (view) v_santri, v_users, dst. untuk dibaca langsung di Table Editor.
-- ============================================================

create table if not exists public.erapor_kepala (
  sheet  text primary key,
  kolom  jsonb not null default '[]'::jsonb
);

create table if not exists public.erapor_baris (
  sheet  text not null,
  rid    text not null,
  urut   integer not null default 0,
  data   jsonb not null default '{}'::jsonb,
  diubah timestamptz not null default now(),
  primary key (sheet, rid)
);
create index if not exists erapor_baris_urut on public.erapor_baris (sheet, urut);

create table if not exists public.erapor_kv (
  kunci       text primary key,
  nilai       text not null,
  kedaluwarsa timestamptz not null
);

-- Hanya server (kunci rahasia / service_role) yang boleh mengakses. Tanpa policy = publik ditolak.
alter table public.erapor_kepala enable row level security;
alter table public.erapor_baris  enable row level security;
alter table public.erapor_kv     enable row level security;

-- ---------- Muat semua data (Foto hanya bila diminta, karena besar) ----------
create or replace function public.erapor_muat(dengan_foto boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'kepala', coalesce((select jsonb_object_agg(k.sheet, k.kolom) from erapor_kepala k), '{}'::jsonb),
    'baris',  coalesce((select jsonb_agg(jsonb_build_array(b.sheet, b.rid, b.data) order by b.sheet, b.urut, b.rid)
                        from erapor_baris b where dengan_foto or b.sheet <> 'Foto'), '[]'::jsonb),
    'foto',   dengan_foto,
    'kv',     coalesce((select jsonb_object_agg(v.kunci, v.nilai) from erapor_kv v where v.kedaluwarsa > now()), '{}'::jsonb)
  );
$$;

-- ---------- Simpan perubahan satu permintaan dalam satu transaksi ----------
-- p = { kepala: {sheet: [kolom]}, hapusSheet: [sheet], hapus: [[sheet, rid]],
--       upsert: [[sheet, rid, urut, data]], kv: {kunci: {nilai, detik} | null} }
create or replace function public.erapor_simpan(p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(7203);

  delete from erapor_baris  where sheet in (select jsonb_array_elements_text(coalesce(p->'hapusSheet', '[]'::jsonb)));
  delete from erapor_kepala where sheet in (select jsonb_array_elements_text(coalesce(p->'hapusSheet', '[]'::jsonb)));

  insert into erapor_kepala (sheet, kolom)
    select e.key, e.value from jsonb_each(coalesce(p->'kepala', '{}'::jsonb)) e
  on conflict (sheet) do update set kolom = excluded.kolom;

  delete from erapor_baris b
    using jsonb_array_elements(coalesce(p->'hapus', '[]'::jsonb)) h
   where b.sheet = h->>0 and b.rid = h->>1;

  insert into erapor_baris (sheet, rid, urut, data, diubah)
    select e->>0, e->>1, (e->>2)::integer, e->3, now()
      from jsonb_array_elements(coalesce(p->'upsert', '[]'::jsonb)) e
  on conflict (sheet, rid) do update set urut = excluded.urut, data = excluded.data, diubah = now();

  delete from erapor_kv
   where kedaluwarsa < now()
      or kunci in (select e.key from jsonb_each(coalesce(p->'kv', '{}'::jsonb)) e where e.value = 'null'::jsonb);

  insert into erapor_kv (kunci, nilai, kedaluwarsa)
    select e.key, e.value->>'nilai', now() + make_interval(secs => greatest(1, (e.value->>'detik')::integer))
      from jsonb_each(coalesce(p->'kv', '{}'::jsonb)) e
     where e.value <> 'null'::jsonb
  on conflict (kunci) do update set nilai = excluded.nilai, kedaluwarsa = excluded.kedaluwarsa;
end;
$$;

-- ---------- Impor satu sheet dari spreadsheet (dipakai halaman migrasi) ----------
-- p = { sheet, kolom: [...], baris: [[rid, urut, data]], mulai: true|false }
create or replace function public.erapor_impor(p jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  perform pg_advisory_xact_lock(7203);
  if coalesce((p->>'mulai')::boolean, false) then
    delete from erapor_baris where sheet = p->>'sheet';
    insert into erapor_kepala (sheet, kolom) values (p->>'sheet', p->'kolom')
    on conflict (sheet) do update set kolom = excluded.kolom;
    delete from erapor_kv where kunci like 'siap\_%';
  end if;
  insert into erapor_baris (sheet, rid, urut, data)
    select p->>'sheet', e->>0, (e->>1)::integer, e->2 from jsonb_array_elements(coalesce(p->'baris', '[]'::jsonb)) e
  on conflict (sheet, rid) do update set urut = excluded.urut, data = excluded.data, diubah = now();
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- Detak harian: menjaga project gratis tidak dijeda saat libur ----------
drop function if exists public.erapor_detak();
create or replace function public.erapor_detak()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into erapor_kv (kunci, nilai, kedaluwarsa) values ('detak', now()::text, now() + interval '30 days')
  on conflict (kunci) do update set nilai = excluded.nilai, kedaluwarsa = excluded.kedaluwarsa;
  delete from erapor_kv where kedaluwarsa < now();
  return jsonb_build_object('waktu', now());
end;
$$;

-- ---------- Cadangan: daftar sheet & isi per halaman ----------
create or replace function public.erapor_cadangan_info()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(k.sheet, jsonb_build_object(
           'kolom', k.kolom,
           'jumlah', (select count(*) from erapor_baris b where b.sheet = k.sheet))), '{}'::jsonb)
    from erapor_kepala k;
$$;

create or replace function public.erapor_cadangan(nama text, mulai integer, batas integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(x.data order by x.urut, x.rid), '[]'::jsonb)
    from (select b.data, b.urut, b.rid from erapor_baris b where b.sheet = nama
          order by b.urut, b.rid offset greatest(mulai, 0) limit least(greatest(batas, 1), 5000)) x;
$$;

-- Fungsi hanya boleh dipanggil server
revoke all on function public.erapor_muat(boolean)  from public;
revoke all on function public.erapor_simpan(jsonb)   from public;
revoke all on function public.erapor_impor(jsonb)    from public;
revoke all on function public.erapor_detak()        from public;
revoke all on function public.erapor_cadangan_info() from public;
revoke all on function public.erapor_cadangan(text, integer, integer) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.erapor_muat(boolean), public.erapor_simpan(jsonb), public.erapor_impor(jsonb), public.erapor_detak(), public.erapor_cadangan_info(), public.erapor_cadangan(text, integer, integer) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.erapor_muat(boolean), public.erapor_simpan(jsonb), public.erapor_impor(jsonb), public.erapor_detak(), public.erapor_cadangan_info(), public.erapor_cadangan(text, integer, integer) to service_role';
    execute 'grant all on public.erapor_kepala, public.erapor_baris, public.erapor_kv to service_role';
  end if;
end $$;

-- ---------- Tampilan untuk dibaca di Table Editor (hanya-baca, khusus admin database) ----------
create or replace view public.v_santri with (security_invoker = true) as
  select data->>'ID' as id, data->>'NIS' as nis, data->>'Nama' as nama, data->>'JK' as jk,
         data->>'KelasID' as kelas_id, data->>'Status' as status, data
    from erapor_baris where sheet = 'Santri' order by urut;
create or replace view public.v_users with (security_invoker = true) as
  select data->>'ID' as id, data->>'Username' as username, data->>'Nama' as nama, data->>'Peran' as peran, data->>'Aktif' as aktif
    from erapor_baris where sheet = 'Users' order by urut;
create or replace view public.v_kelas with (security_invoker = true) as
  select data->>'ID' as id, data->>'Nama' as nama, data->>'TingkatID' as tingkat_id, data->>'WaliKelasID' as wali_kelas_id
    from erapor_baris where sheet = 'Kelas' order by urut;
create or replace view public.v_nilai_mapel with (security_invoker = true) as
  select data->>'TAID' as ta_id, data->>'SantriID' as santri_id, data->>'MapelID' as mapel_id,
         data->>'Nilai' as nilai, data->>'Diubah' as diubah, data->>'Oleh' as oleh
    from erapor_baris where sheet = 'Nilai_Mapel' order by urut;
create or replace view public.v_nilai_tahfidz with (security_invoker = true) as
  select data->>'TAID' as ta_id, data->>'SantriID' as santri_id, data->>'Juz' as juz,
         data->>'Kelancaran' as kelancaran, data->>'Makhraj' as makhraj, data->>'Tajwid' as tajwid
    from erapor_baris where sheet = 'Nilai_Tahfidz' order by urut;
create or replace view public.v_jumlah_data with (security_invoker = true) as
  select sheet, count(*) as baris, max(diubah) as terakhir_diubah from erapor_baris group by sheet order by sheet;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.v_santri, public.v_users, public.v_kelas, public.v_nilai_mapel, public.v_nilai_tahfidz, public.v_jumlah_data from anon, authenticated';
  end if;
end $$;
