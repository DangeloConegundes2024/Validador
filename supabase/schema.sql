-- =============================================================================
-- ValidaReparo (Origin Studio) — Schema Supabase (Fase 2)
-- Execute este script completo no SQL Editor do seu projeto Supabase.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tabelas principais
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('admin_lord', 'coordinator', 'supervisor', 'technician')),
  team_name text,
  supervisor_id uuid references public.profiles(id) on delete set null,
  permissions jsonb not null default '{
    "can_view_all_orders": false,
    "can_validate_all_orders": false,
    "can_manage_masks": false,
    "can_manage_all_users": false,
    "can_submit_atv": false
  }'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.closing_masks (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  legacy_ref text,
  reason text not null,
  full_label text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  sa_number text not null check (sa_number ~ '^\d{8}$'),
  reporter_email text not null,
  gpon_access text not null check (
    gpon_access ~ '^[A-Z][A-Z0-9]{8}$'
    or gpon_access ~ '^[0-9]-[A-Z0-9]{7}$'
  ),
  contact_first_name text not null,
  contact_last_name text not null,
  contact_name text not null,
  contact_phone text not null,
  reported_issue text not null,
  solution_description text not null,
  closing_mask_id uuid not null references public.closing_masks(id),
  mask_code_snapshot text not null,
  mask_label_snapshot text not null,
  customer_retained text not null check (customer_retained in ('SIM', 'NÃO')),
  technician_id uuid not null references public.profiles(id),
  technician_name_snapshot text not null,
  supervisor_id uuid not null references public.profiles(id),
  supervisor_name_snapshot text not null,
  validation_status text not null default 'pending' check (validation_status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  validated_by_name text,
  validated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_service_orders_sa_number
  on public.service_orders (sa_number, created_at desc);

create index if not exists idx_service_orders_supervisor
  on public.service_orders (supervisor_id, created_at desc);

create index if not exists idx_service_orders_technician
  on public.service_orders (technician_id, created_at desc);

create table if not exists public.service_order_evidences (
  id uuid primary key default gen_random_uuid(),
  service_order_id uuid not null references public.service_orders(id) on delete cascade,
  slot smallint not null check (slot in (1, 2, 3, 4, 5)),
  title text not null,
  description text not null,
  storage_path text not null,
  file_name text not null,
  sort_order smallint not null default 1,
  created_at timestamptz not null default now(),
  unique (service_order_id, slot)
);

-- -----------------------------------------------------------------------------
-- 2. Trigger de updated_at
-- -----------------------------------------------------------------------------

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_closing_masks_updated_at on public.closing_masks;
create trigger trg_closing_masks_updated_at
  before update on public.closing_masks
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Funções auxiliares SECURITY DEFINER (evitam recursão nas policies RLS)
-- -----------------------------------------------------------------------------

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.current_user_has_perm(perm_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select
        case
          when role = 'admin_lord' then true
          when role = 'technician' then perm_key = 'can_submit_atv'
          when perm_key = 'can_view_all_orders' then
            coalesce((permissions->>'can_view_all_orders')::boolean, false)
            or coalesce((permissions->>'can_validate_all_orders')::boolean, false)
          else
            coalesce((permissions->>perm_key)::boolean, false)
        end
      from public.profiles
      where id = auth.uid() and is_active = true
    ),
    false
  );
$$;

create or replace function public.current_user_supervisor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select supervisor_id from public.profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.can_actor_validate_order(
  order_technician_id uuid,
  order_supervisor_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select
        case
          when actor.role = 'admin_lord' then true
          when actor.role = 'coordinator' then
            author.role in ('supervisor', 'technician')
            and (
              public.current_user_has_perm('can_validate_all_orders')
              or order_supervisor_id = auth.uid()
            )
          when actor.role = 'supervisor' then
            author.role = 'technician'
            and (
              public.current_user_has_perm('can_validate_all_orders')
              or order_supervisor_id = auth.uid()
            )
          else false
        end
      from public.profiles actor
      join public.profiles author on author.id = order_technician_id
      where actor.id = auth.uid()
        and actor.is_active = true
    ),
    false
  );
$$;

revoke all on function public.can_actor_validate_order(uuid, uuid) from public, anon;
grant execute on function public.can_actor_validate_order(uuid, uuid) to authenticated;

create or replace function public.admin_update_user_email(
  target_user_id uuid,
  new_email text
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  normalized_email text;
begin
  if public.current_user_role() <> 'admin_lord' then
    raise exception 'Apenas o ADM Senhor pode alterar e-mails de login.';
  end if;

  normalized_email := lower(btrim(coalesce(new_email, '')));
  if normalized_email = '' or normalized_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;

  if not exists (select 1 from auth.users where id = target_user_id) then
    raise exception 'Usuário não encontrado no Supabase Auth.';
  end if;

  if exists (
    select 1 from auth.users
    where lower(email) = normalized_email
      and id <> target_user_id
  ) or exists (
    select 1 from public.profiles
    where lower(email) = normalized_email
      and id <> target_user_id
  ) then
    raise exception 'Este e-mail já está em uso por outro usuário.';
  end if;

  update auth.users
  set email = normalized_email,
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      email_change = '',
      email_change_token_new = '',
      updated_at = now()
  where id = target_user_id;

  update auth.identities
  set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(normalized_email)),
      updated_at = now()
  where user_id = target_user_id
    and provider = 'email';

  update public.profiles
  set email = normalized_email,
      updated_at = now()
  where id = target_user_id;
end;
$$;

revoke all on function public.admin_update_user_email(uuid, text) from public, anon;
grant execute on function public.admin_update_user_email(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.closing_masks enable row level security;
alter table public.service_orders enable row level security;
alter table public.service_order_evidences enable row level security;

-- PROFILES
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.current_user_role() = 'admin_lord'
    or public.current_user_has_perm('can_manage_all_users')
    or public.current_user_has_perm('can_view_all_orders')
    or supervisor_id = auth.uid()
    or id = public.current_user_supervisor_id()
  );

drop policy if exists "profiles_insert_scoped" on public.profiles;
create policy "profiles_insert_scoped"
  on public.profiles for insert
  to authenticated
  with check (
    public.current_user_role() = 'admin_lord'
    or (
      public.current_user_has_perm('can_manage_all_users')
      and role <> 'admin_lord'
    )
    or (
      public.current_user_role() in ('supervisor', 'coordinator')
      and role = 'technician'
      and supervisor_id = auth.uid()
    )
  );

drop policy if exists "profiles_update_scoped" on public.profiles;
create policy "profiles_update_scoped"
  on public.profiles for update
  to authenticated
  using (
    public.current_user_role() = 'admin_lord'
    or (
      public.current_user_has_perm('can_manage_all_users')
      and role <> 'admin_lord'
    )
    or (
      public.current_user_role() in ('supervisor', 'coordinator')
      and role = 'technician'
      and supervisor_id = auth.uid()
    )
  )
  with check (
    public.current_user_role() = 'admin_lord'
    or (
      public.current_user_has_perm('can_manage_all_users')
      and role <> 'admin_lord'
    )
    or (
      public.current_user_role() in ('supervisor', 'coordinator')
      and role = 'technician'
      and supervisor_id = auth.uid()
    )
  );

-- CLOSING MASKS
drop policy if exists "masks_select_authenticated" on public.closing_masks;
create policy "masks_select_authenticated"
  on public.closing_masks for select
  to authenticated
  using (true);

drop policy if exists "masks_write_authorized" on public.closing_masks;
create policy "masks_write_authorized"
  on public.closing_masks for all
  to authenticated
  using (public.current_user_has_perm('can_manage_masks'))
  with check (public.current_user_has_perm('can_manage_masks'));

-- SERVICE ORDERS
drop policy if exists "orders_select_scoped" on public.service_orders;
create policy "orders_select_scoped"
  on public.service_orders for select
  to authenticated
  using (
    technician_id = auth.uid()
    or supervisor_id = auth.uid()
    or public.current_user_has_perm('can_view_all_orders')
  );

drop policy if exists "orders_insert_authorized" on public.service_orders;
create policy "orders_insert_authorized"
  on public.service_orders for insert
  to authenticated
  with check (
    technician_id = auth.uid()
    and public.current_user_has_perm('can_submit_atv')
    and lower(reporter_email) = lower((select p.email from public.profiles p where p.id = auth.uid()))
  );

drop policy if exists "orders_update_validate" on public.service_orders;
create policy "orders_update_validate"
  on public.service_orders for update
  to authenticated
  using (
    validation_status = 'pending'
    and public.can_actor_validate_order(technician_id, supervisor_id)
  )
  with check (
    validation_status in ('approved', 'rejected')
    and public.can_actor_validate_order(technician_id, supervisor_id)
  );

-- SERVICE ORDER EVIDENCES
drop policy if exists "evidences_select_scoped" on public.service_order_evidences;
create policy "evidences_select_scoped"
  on public.service_order_evidences for select
  to authenticated
  using (
    exists (
      select 1 from public.service_orders o
      where o.id = service_order_id
        and (
          o.technician_id = auth.uid()
          or o.supervisor_id = auth.uid()
          or public.current_user_has_perm('can_view_all_orders')
        )
    )
  );

drop policy if exists "evidences_insert_authorized" on public.service_order_evidences;
create policy "evidences_insert_authorized"
  on public.service_order_evidences for insert
  to authenticated
  with check (
    exists (
      select 1 from public.service_orders o
      where o.id = service_order_id
        and o.technician_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Storage privado: bucket "atv-photos"
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('atv-photos', 'atv-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "atv_photos_upload_auth" on storage.objects;
create policy "atv_photos_upload_auth"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'atv-photos'
    and public.current_user_has_perm('can_submit_atv')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "atv_photos_select_auth" on storage.objects;
create policy "atv_photos_select_auth"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'atv-photos'
    and (
      public.current_user_has_perm('can_view_all_orders')
      or exists (
        select 1
        from public.service_order_evidences e
        join public.service_orders o on o.id = e.service_order_id
        where e.storage_path = storage.objects.name
          and (o.technician_id = auth.uid() or o.supervisor_id = auth.uid())
      )
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- -----------------------------------------------------------------------------
-- 6. Seed inicial das 12 máscaras de encerramento
-- -----------------------------------------------------------------------------

insert into public.closing_masks (code, legacy_ref, reason, full_label, is_active, sort_order)
values
  ('42001', 'COD-01', 'Troca de ONT / Modem com defeito', '42001 — Substituição de equipamento ONT/Modem defeituoso com validação óptica', true, 1),
  ('42EN1', 'COD-02', 'Reconfiguração de rede Wi-Fi e firmware', '42EN1 — Encerramento por ajuste de canal, senha ou atualização de firmware ONT', true, 2),
  ('42075', 'COD-03', 'Limpeza e refeito de conector óptico (APC)', '42075 — Atenuação corrigida após limpeza/substituição de conector de fibra SC/APC', true, 3),
  ('42061', 'COD-04', 'Substituição de cordão óptico interno', '42061 — Troca de patch cord óptico danificado entre PTO e equipamento ONT', true, 4),
  ('42071', 'COD-05', 'Reparo em cabo drop externo', '42071 — Lançamento ou recuperação de cabo drop óptico da CTO até residência', true, 5),
  ('42041', 'COD-06', 'Adequação de PTO (Ponto de Terminação Óptica)', '42041 — Fixação, fusão ou substituição da caixa PTO interna', true, 6),
  ('42051', 'COD-07', 'Troca de fonte de alimentação 12V', '42051 — Substituição de fonte de energia 12V do modem GPON', true, 7),
  ('426N5', 'COD-08', 'Sem falha física identificada no local', '426N5 — Serviço normalizado após teste em campo sem substituição de material', true, 8),
  ('61112', 'COD-09', 'Correção de configuração lógica / PPPoE', '61112 — Restabelecimento de sessão PPPoE e provisionamento GPON', true, 9),
  ('42011', 'COD-10', 'Mudança de ponto interno do modem', '42011 — Reposicionamento interno do equipamento com novo acabamento', true, 10),
  ('42036', 'COD-11', 'Substituição de cabo de rede UTP', '42036 — Troca ou crimpagem de cabo Ethernet RJ45 entre ONT e dispositivo', true, 11),
  ('426P5', 'COD-12', 'Orientação técnica ao cliente sobre uso Wi-Fi', '426P5 — Reparo concluído com orientação de cobertura 2.4GHz / 5GHz ao cliente', true, 12)
on conflict (code) do nothing;

-- -----------------------------------------------------------------------------
-- 7. (Opcional) Vincular seu primeiro ADM Senhor após criar o usuário em Auth:
--    Substitua o UUID e e-mail abaixo e execute separadamente.
-- -----------------------------------------------------------------------------
-- insert into public.profiles (id, full_name, email, role, team_name, permissions, is_active)
-- values (
--   'COLE_AQUI_O_UUID_DO_AUTH_USER',
--   'Seu Nome Completo',
--   'seu.email@empresa.com.br',
--   'admin_lord',
--   'Coordenação Geral',
--   '{
--     "can_view_all_orders": true,
--     "can_validate_all_orders": true,
--     "can_manage_masks": true,
--     "can_manage_all_users": true,
--     "can_submit_atv": true
--   }'::jsonb,
--   true
-- );
