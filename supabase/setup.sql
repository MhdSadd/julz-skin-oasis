-- Apply once to the owner's Supabase project. All data access is server-side.
begin;
create table if not exists public.julz_store (
  id integer primary key check (id = 1),
  revision integer not null default 1 check (revision > 0),
  content jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.julz_store enable row level security;
revoke all on public.julz_store from anon, authenticated, public;
grant select, insert, update on public.julz_store to service_role;
create table if not exists public.julz_reviews (
  id uuid primary key,
  author text not null check(char_length(author) between 1 and 48),
  rating smallint not null check (rating between 1 and 5),
  comment text not null check(char_length(comment) between 1 and 800),
  status text not null default 'pending' check(status in ('pending','published','hidden')),
  created_at timestamptz not null,
  duplicate_key text not null unique
);
create index if not exists julz_reviews_queue on public.julz_reviews(status, created_at desc, id desc);
alter table public.julz_reviews enable row level security;
revoke all on public.julz_reviews from anon, authenticated, public;
grant select, insert, update, delete on public.julz_reviews to service_role;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('julz-media','julz-media',false,15728640,array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do nothing;

-- The caller is the private migration script. One transaction, no overwrites.
create or replace function public.julz_restore(p_store jsonb, p_reviews jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $restore$
begin
  lock table public.julz_store, public.julz_reviews in share row exclusive mode;
  if exists(select 1 from public.julz_store) or exists(select 1 from public.julz_reviews) then
    raise exception 'The destination already contains data. Verify it or choose an empty project.';
  end if;
  if jsonb_typeof(p_reviews) is distinct from 'array' or jsonb_typeof(p_store->'content') is distinct from 'object' then
    raise exception 'Invalid export.';
  end if;
  insert into public.julz_store (id,revision,content,updated_at)
    values(1,(p_store->>'revision')::integer,p_store->'content',(p_store->>'updated_at')::timestamptz);
  insert into public.julz_reviews (id,author,rating,comment,status,created_at,duplicate_key)
    select id,author,rating,comment,status,created_at,duplicate_key
      from jsonb_to_recordset(p_reviews) as r(id uuid,author text,rating smallint,comment text,status text,created_at timestamptz,duplicate_key text);
end;
$restore$;
revoke all on function public.julz_restore(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.julz_restore(jsonb,jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
