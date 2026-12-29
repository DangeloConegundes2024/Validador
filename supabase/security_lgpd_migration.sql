-- =============================================================================
-- Validador (Origin Studio) — Migration de Hardening de Segurança e LGPD
-- Execute este script no SQL Editor do Supabase (idempotente e não destrutivo).
-- NÃO exclui registros nem altera dados existentes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Hardening da função handle_updated_at (search_path fixo)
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

-- -----------------------------------------------------------------------------
-- 2. Reforço da função admin_update_user_email (sinalizador transacional)
-- -----------------------------------------------------------------------------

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

  -- Libera sincronização controlada de e-mail apenas nesta transação
  perform set_config('app.allow_email_sync', 'on', true);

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
-- 3. Proteção contra escalonamento de privilégios em public.profiles
-- -----------------------------------------------------------------------------

create or replace function public.enforce_profile_security()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_role text;
begin
  -- Permite execuções administrativas internas (SQL Editor / service_role) sem JWT
  if auth.uid() is null then
    return new;
  end if;

  actor_role := public.current_user_role();

  -- Bloqueia alteração direta de e-mail fora da RPC admin_update_user_email
  if lower(new.email) is distinct from lower(old.email)
     and current_setting('app.allow_email_sync', true) is distinct from 'on' then
    raise exception 'Alteração direta de e-mail não permitida. Use o fluxo administrativo oficial.';
  end if;

  -- Somente ADM Senhor pode alterar role ou permissions
  if actor_role is distinct from 'admin_lord' then
    if new.role is distinct from old.role then
      raise exception 'Apenas o ADM Senhor pode alterar o perfil de acesso.';
    end if;
    if new.permissions is distinct from old.permissions then
      raise exception 'Apenas o ADM Senhor pode alterar permissões granulares.';
    end if;
  end if;

  -- Impede que ADM Senhor inative ou rebaixe o próprio perfil acidentalmente
  if old.id = auth.uid() and old.role = 'admin_lord' then
    if new.role <> 'admin_lord' or new.is_active = false then
      raise exception 'Não é permitido rebaixar ou inativar o próprio ADM Senhor.';
    end if;
  end if;

  -- Supervisores/coordenadores sem gestão global só gerenciam técnicos da própria equipe
  if actor_role in ('supervisor', 'coordinator')
     and not public.current_user_has_perm('can_manage_all_users') then
    if new.supervisor_id is distinct from auth.uid() then
      raise exception 'Você só pode manter técnicos vinculados à sua própria equipe.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_profile_security on public.profiles;
create trigger trg_enforce_profile_security
  before update on public.profiles
  for each row execute function public.enforce_profile_security();

-- -----------------------------------------------------------------------------
-- 4. Imutabilidade dos dados submetidos nas ATVs (public.service_orders)
-- -----------------------------------------------------------------------------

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

create or replace function public.enforce_service_order_immutable_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_name text;
begin
  if auth.uid() is null then
    return new;
  end if;

  -- Uma vez aprovada ou reprovada, nenhuma alteração posterior é permitida
  if old.validation_status in ('approved', 'rejected') then
    raise exception 'Esta ATV já foi validada anteriormente e está disponível apenas para consulta.';
  end if;

  -- Validação obrigatória por hierarquia
  if not public.can_actor_validate_order(old.technician_id, old.supervisor_id) then
    raise exception 'Seu perfil não possui permissão na hierarquia para validar esta ATV.';
  end if;

  if new.sa_number is distinct from old.sa_number
     or new.reporter_email is distinct from old.reporter_email
     or new.gpon_access is distinct from old.gpon_access
     or new.contact_first_name is distinct from old.contact_first_name
     or new.contact_last_name is distinct from old.contact_last_name
     or new.contact_name is distinct from old.contact_name
     or new.contact_phone is distinct from old.contact_phone
     or new.reported_issue is distinct from old.reported_issue
     or new.solution_description is distinct from old.solution_description
     or new.closing_mask_id is distinct from old.closing_mask_id
     or new.mask_code_snapshot is distinct from old.mask_code_snapshot
     or new.mask_label_snapshot is distinct from old.mask_label_snapshot
     or new.customer_retained is distinct from old.customer_retained
     or new.technician_id is distinct from old.technician_id
     or new.technician_name_snapshot is distinct from old.technician_name_snapshot
     or new.supervisor_id is distinct from old.supervisor_id
     or new.supervisor_name_snapshot is distinct from old.supervisor_name_snapshot
     or new.created_at is distinct from old.created_at then
    raise exception 'Os dados originais da ATV são imutáveis após o envio.';
  end if;

  if new.validation_status not in ('approved', 'rejected') then
    raise exception 'A atualização de status deve ser approved ou rejected.';
  end if;

  if new.validation_status = 'rejected'
     and length(btrim(coalesce(new.rejection_reason, ''))) < 5 then
    raise exception 'Informe o motivo da reprovação (mínimo 5 caracteres).';
  end if;

  select full_name into actor_name
  from public.profiles
  where id = auth.uid() and is_active = true;

  new.validated_by_name := coalesce(actor_name, new.validated_by_name);
  new.validated_at := now();

  return new;
end;
$$;

drop trigger if exists trg_enforce_service_order_immutable on public.service_orders;
create trigger trg_enforce_service_order_immutable
  before update on public.service_orders
  for each row execute function public.enforce_service_order_immutable_fields();

-- -----------------------------------------------------------------------------
-- 5. RLS de inserção de ATVs com e-mail vinculado ao perfil autenticado
-- -----------------------------------------------------------------------------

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

-- -----------------------------------------------------------------------------
-- 6. Constraints de tamanho/formato (NOT VALID = não quebra dados antigos)
-- -----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'chk_orders_phone_digits'
  ) then
    alter table public.service_orders
      add constraint chk_orders_phone_digits
      check (contact_phone ~ '^\d{10,13}$') not valid;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_orders_text_lengths'
  ) then
    alter table public.service_orders
      add constraint chk_orders_text_lengths
      check (
        length(contact_first_name) between 2 and 80
        and length(contact_last_name) between 2 and 80
        and length(reported_issue) between 5 and 2000
        and length(solution_description) between 5 and 2000
        and length(coalesce(rejection_reason, '')) <= 1000
      ) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chk_masks_lengths'
  ) then
    alter table public.closing_masks
      add constraint chk_masks_lengths
      check (
        length(code) between 2 and 30
        and length(reason) between 3 and 200
        and length(full_label) between 3 and 300
      ) not valid;
  end if;
end $$;

-- Índice para consultas filtradas por status de validação
create index if not exists idx_service_orders_status_created
  on public.service_orders (validation_status, created_at desc);

-- -----------------------------------------------------------------------------
-- 7. Limites de segurança no bucket privado "atv-photos"
-- -----------------------------------------------------------------------------

update storage.buckets
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'atv-photos';

-- -----------------------------------------------------------------------------
-- 8. Trilha de auditoria append-only (LGPD Art. 37 — sem dados sensíveis/PII)
-- -----------------------------------------------------------------------------

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at
  on public.audit_logs (created_at desc);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_select_admin_only" on public.audit_logs;
create policy "audit_logs_select_admin_only"
  on public.audit_logs for select
  to authenticated
  using (public.current_user_role() = 'admin_lord');

-- Nenhum cliente autenticado ou anônimo pode inserir/alterar/apagar logs diretamente
revoke insert, update, delete on public.audit_logs from public, anon, authenticated;

create or replace function public.log_security_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := '{}'::jsonb;
  act text;
begin
  if tg_table_name = 'profiles' then
    if tg_op = 'INSERT' then
      act := 'profile_created';
      meta := jsonb_build_object('role', new.role, 'is_active', new.is_active);
    elsif tg_op = 'UPDATE' then
      act := 'profile_updated';
      meta := jsonb_build_object(
        'role_changed', (new.role is distinct from old.role),
        'email_changed', (lower(new.email) is distinct from lower(old.email)),
        'active_changed', (new.is_active is distinct from old.is_active),
        'permissions_changed', (new.permissions is distinct from old.permissions),
        'new_role', new.role,
        'is_active', new.is_active
      );
    end if;
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
    values (auth.uid(), act, 'profile', new.id, meta);

  elsif tg_table_name = 'service_orders' and tg_op = 'UPDATE' then
    if new.validation_status is distinct from old.validation_status then
      insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
      values (
        auth.uid(),
        'order_validated',
        'service_order',
        new.id,
        jsonb_build_object(
          'sa_number', new.sa_number,
          'previous_status', old.validation_status,
          'new_status', new.validation_status
        )
      );
    end if;

  elsif tg_table_name = 'closing_masks' then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
    values (
      auth.uid(),
      case when tg_op = 'INSERT' then 'mask_created' else 'mask_updated' end,
      'closing_mask',
      new.id,
      jsonb_build_object('code', new.code, 'is_active', new.is_active)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_audit_profiles on public.profiles;
create trigger trg_audit_profiles
  after insert or update on public.profiles
  for each row execute function public.log_security_event();

drop trigger if exists trg_audit_service_orders on public.service_orders;
create trigger trg_audit_service_orders
  after update on public.service_orders
  for each row execute function public.log_security_event();

drop trigger if exists trg_audit_closing_masks on public.closing_masks;
create trigger trg_audit_closing_masks
  after insert or update on public.closing_masks
  for each row execute function public.log_security_event();

-- =============================================================================
-- PLANO DE ROLLBACK MANUAL (execute somente se necessário reverter)
-- =============================================================================
-- drop trigger if exists trg_enforce_profile_security on public.profiles;
-- drop trigger if exists trg_enforce_service_order_immutable on public.service_orders;
-- drop trigger if exists trg_audit_profiles on public.profiles;
-- drop trigger if exists trg_audit_service_orders on public.service_orders;
-- drop trigger if exists trg_audit_closing_masks on public.closing_masks;
-- alter table public.service_orders drop constraint if exists chk_orders_phone_digits;
-- alter table public.service_orders drop constraint if exists chk_orders_text_lengths;
-- alter table public.closing_masks drop constraint if exists chk_masks_lengths;
-- drop table if exists public.audit_logs;
-- drop function if exists public.log_security_event();
-- drop function if exists public.enforce_profile_security();
-- drop function if exists public.enforce_service_order_immutable_fields();
-- drop function if exists public.can_actor_validate_order(uuid, uuid);
