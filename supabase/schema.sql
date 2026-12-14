-- ============================================================
--  Aplikasi Pondok Pesantren Al I'tisham — database Supabase
--  Jalankan sekali di Supabase: SQL Editor -> New query -> tempel -> Run.
--  Aman dijalankan ulang (tidak menghapus data).
--
--  Setiap tabel aplikasi disimpan sebagai:
--    erapor_kepala : judul kolom tiap tabel
--    erapor_baris  : satu baris data (isi kolom di "data", format JSON)
--    erapor_kv     : sesi login & penanda (pengganti CacheService)
--  Tampilan (view) v_santri, v_pengajuan, v_surat_keluar, dst. untuk dibaca di Table Editor.
--  Berkas unggahan disimpan di Storage, bucket "berkas" (privat).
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


-- ---------- Muat data untuk satu permintaan ----------
-- Tabel kecil dimuat penuh. Pengajuan: hanya periode aktif + 1 periode terakhir sebelumnya + yang diminta.
-- Program & Monitoring: tahun aktif + yang diminta. Log: hanya 500 terakhir dan hanya bila diminta.
create index if not exists erapor_baris_periode on public.erapor_baris ((data->>'PeriodeID')) where sheet = 'Pengajuan';
create index if not exists erapor_baris_tahun on public.erapor_baris ((data->>'Tahun')) where sheet in ('Program', 'Monitoring');
create or replace function public.erapor_muat_pp(opsi jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with per as (
    select array(select jsonb_array_elements_text(coalesce(opsi->'periode', '[]'::jsonb)))
        || array(select x.id from (select b.data->>'ID' as id from erapor_baris b where b.sheet = 'Periode'
                                    order by (b.data->>'Aktif' = 'Ya') desc, b.data->>'TahunPelajaran' desc limit 2) x) as ids
  ), th as (
    select array(select jsonb_array_elements_text(coalesce(opsi->'tahun', '[]'::jsonb)))
        || array(select b.data->>'Nilai' from erapor_baris b where b.sheet = 'Config' and b.data->>'Kunci' = 'tahunAktif') as ids
  ), pilih as (
    select b.sheet, b.rid, b.urut, b.data from erapor_baris b
     where b.sheet not in ('Pengajuan', 'Program', 'Monitoring', 'Log')
    union all
    select b.sheet, b.rid, b.urut, b.data from erapor_baris b
     where b.sheet = 'Pengajuan' and (coalesce((opsi->>'semua')::boolean, false) or b.data->>'PeriodeID' = any(array(select unnest(per.ids) from per)))
    union all
    select b.sheet, b.rid, b.urut, b.data from erapor_baris b
     where b.sheet in ('Program', 'Monitoring') and (coalesce((opsi->>'semua')::boolean, false) or b.data->>'Tahun' = any(array(select unnest(th.ids) from th)))
    union all
    select * from (select b.sheet, b.rid, b.urut, b.data from erapor_baris b
     where b.sheet = 'Log' and coalesce((opsi->>'log')::boolean, false) order by b.diubah desc limit 500) l
  )
  select jsonb_build_object(
    'kepala', coalesce((select jsonb_object_agg(k.sheet, k.kolom) from erapor_kepala k), '{}'::jsonb),
    'baris',  coalesce((select jsonb_agg(jsonb_build_array(p.sheet, p.rid, p.data) order by p.sheet, p.urut, p.rid) from pilih p), '[]'::jsonb),
    'foto',   true,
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

revoke all on function public.erapor_muat_pp(jsonb) from public;
revoke all on function public.erapor_simpan(jsonb)   from public;
revoke all on function public.erapor_impor(jsonb)    from public;
revoke all on function public.erapor_detak()        from public;
revoke all on function public.erapor_cadangan_info() from public;
revoke all on function public.erapor_cadangan(text, integer, integer) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.erapor_muat_pp(jsonb), public.erapor_simpan(jsonb), public.erapor_impor(jsonb), public.erapor_detak(), public.erapor_cadangan_info(), public.erapor_cadangan(text, integer, integer) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.erapor_muat_pp(jsonb), public.erapor_simpan(jsonb), public.erapor_impor(jsonb), public.erapor_detak(), public.erapor_cadangan_info(), public.erapor_cadangan(text, integer, integer) to service_role';
    execute 'grant all on public.erapor_kepala, public.erapor_baris, public.erapor_kv to service_role';
  end if;
end $$;

-- ---------- Penyimpanan berkas (Supabase Storage), bucket privat "berkas" ----------
-- Foto dikecilkan otomatis di HP sebelum diunggah; batas 3 MB per berkas; hanya JPG/PNG/WEBP/PDF.
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('berkas', 'berkas', false, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;

-- ---------- Tampilan untuk dibaca di Table Editor (hanya-baca) ----------
drop view if exists public.v_santri, public.v_users, public.v_pengajuan, public.v_surat_masuk, public.v_surat_keluar, public.v_jumlah_data;
create or replace view public.v_santri with (security_invoker = true) as
  select data->>'NIS' as nis, data->>'Nama' as nama, data->>'JK' as jk, data->>'Jenjang' as jenjang, data->>'Kelas' as kelas,
         data->>'Kampus' as kampus, data->>'Status' as status, data->>'HPKomunikasi' as hp
    from erapor_baris where sheet = 'Santri' order by data->>'Nama';
create or replace view public.v_users with (security_invoker = true) as
  select data->>'Nama' as nama, data->>'Username' as username, data->>'NoHP' as hp, data->>'Peran' as peran, data->>'Aktif' as aktif
    from erapor_baris where sheet = 'Users' order by data->>'Nama';
create or replace view public.v_pengajuan with (security_invoker = true) as
  select pr.data->>'TahunPelajaran' as tahun_pelajaran, s.data->>'Nama' as santri, s.data->>'Jenjang' as jenjang,
         p.data->>'Status' as status, p.data->>'SyahriyahNormal' as syahriyah_normal, p.data->>'Ditetapkan' as ditetapkan,
         p.data->>'SKNomor' as nomor_sk, p.data->>'Tanggal' as tanggal
    from erapor_baris p
    left join erapor_baris s on s.sheet = 'Santri' and s.data->>'ID' = p.data->>'SantriID'
    left join erapor_baris pr on pr.sheet = 'Periode' and pr.data->>'ID' = p.data->>'PeriodeID'
   where p.sheet = 'Pengajuan';
create or replace view public.v_surat_masuk with (security_invoker = true) as
  select data->>'NoAgenda' as no_agenda, data->>'TanggalTerima' as tanggal_terima, data->>'Pengirim' as pengirim,
         data->>'Perihal' as perihal, data->>'Status' as status
    from erapor_baris where sheet = 'SuratMasuk' order by data->>'TanggalTerima' desc;
create or replace view public.v_surat_keluar with (security_invoker = true) as
  select data->>'Nomor' as nomor, data->>'Perihal' as perihal, data->>'Tujuan' as tujuan, data->>'Status' as status, data->>'TanggalNomor' as tanggal_nomor
    from erapor_baris where sheet = 'SuratKeluar' order by data->>'Diubah' desc;
create or replace view public.v_jumlah_data with (security_invoker = true) as
  select sheet, count(*) as baris, max(diubah) as terakhir_diubah from erapor_baris group by sheet order by sheet;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.v_santri, public.v_users, public.v_pengajuan, public.v_surat_masuk, public.v_surat_keluar, public.v_jumlah_data from anon, authenticated';
  end if;
end $$;
