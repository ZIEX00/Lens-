create extension if not exists pgcrypto;

create table if not exists public.dashboard_admins (
    user_id uuid primary key references auth.users(id) on delete cascade,
    created_at timestamptz not null default now()
);

create or replace function public.is_dashboard_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.dashboard_admins
        where user_id = auth.uid()
    );
$$;

revoke all on function public.is_dashboard_admin() from public;
grant execute on function public.is_dashboard_admin() to anon, authenticated;

create table if not exists public.dashboard_user_access (
    user_id uuid primary key references auth.users(id) on delete cascade,
    email text not null,
    role text not null check (role in ('admin', 'editor', 'viewer')),
    permissions jsonb not null,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (
        jsonb_typeof(permissions) = 'object'
        and coalesce(permissions ->> 'dashboard', 'none') in ('none', 'view', 'edit')
        and coalesce(permissions ->> 'messages', 'none') in ('none', 'view', 'edit')
        and coalesce(permissions ->> 'reviews', 'none') in ('none', 'view', 'edit')
        and coalesce(permissions ->> 'chatbot', 'none') in ('none', 'view', 'edit')
    )
);

alter table public.dashboard_user_access enable row level security;
revoke all on public.dashboard_user_access from anon, authenticated;

create or replace function public.dashboard_can(p_section text, p_action text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.is_dashboard_admin()
        or exists (
            select 1
            from public.dashboard_user_access access
            where access.user_id = auth.uid()
              and access.is_active
              and (
                  (p_action = 'view' and coalesce(access.permissions ->> p_section, 'none') in ('view', 'edit'))
                  or (p_action = 'edit' and access.permissions ->> p_section = 'edit')
              )
        );
$$;

create or replace function public.get_dashboard_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    access_record jsonb;
begin
    if public.is_dashboard_admin() then
        return jsonb_build_object(
            'is_owner', true,
            'role', 'admin',
            'is_active', true,
            'permissions', jsonb_build_object(
                'dashboard', 'edit',
                'messages', 'edit',
                'reviews', 'edit',
                'chatbot', 'edit'
            )
        );
    end if;

    select jsonb_build_object(
        'is_owner', false,
        'role', access.role,
        'is_active', access.is_active,
        'permissions', access.permissions
    )
    into access_record
    from public.dashboard_user_access access
    where access.user_id = auth.uid()
      and access.is_active;

    if access_record is null then
        return null;
    end if;

    if not exists (
        select 1
        from jsonb_each_text(access_record -> 'permissions') permission
        where permission.value in ('view', 'edit')
    ) then
        return null;
    end if;

    return access_record;
end;
$$;

create or replace function public.admin_list_dashboard_users()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    user_list jsonb;
begin
    if not public.is_dashboard_admin() then
        raise exception 'Only the protected dashboard owner can manage users'
            using errcode = '42501';
    end if;

    select coalesce(jsonb_agg(account order by account ->> 'email'), '[]'::jsonb)
    into user_list
    from (
        select jsonb_build_object(
            'user_id', auth_user.id,
            'email', auth_user.email,
            'role', 'admin',
            'is_active', true,
            'is_owner', true,
            'permissions', jsonb_build_object(
                'dashboard', 'edit',
                'messages', 'edit',
                'reviews', 'edit',
                'chatbot', 'edit'
            )
        ) as account
        from public.dashboard_admins protected_admin
        join auth.users auth_user on auth_user.id = protected_admin.user_id

        union all

        select jsonb_build_object(
            'user_id', access.user_id,
            'email', access.email,
            'role', access.role,
            'is_active', access.is_active,
            'is_owner', false,
            'permissions', access.permissions
        ) as account
        from public.dashboard_user_access access
        where not exists (
            select 1
            from public.dashboard_admins protected_admin
            where protected_admin.user_id = access.user_id
        )
    ) accounts;

    return user_list;
end;
$$;

create or replace function public.admin_set_dashboard_user(
    p_email text,
    p_role text,
    p_permissions jsonb,
    p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    target_user_id uuid;
    target_email text;
    target_email_confirmed boolean;
begin
    if not public.is_dashboard_admin() then
        raise exception 'Only the protected dashboard owner can manage users'
            using errcode = '42501';
    end if;

    if p_role is null or p_role not in ('admin', 'editor', 'viewer') then
        raise exception 'Invalid dashboard role' using errcode = '22023';
    end if;

    if p_permissions is null or jsonb_typeof(p_permissions) is distinct from 'object' then
        raise exception 'Invalid dashboard permissions' using errcode = '22023';
    end if;

    if not (p_permissions ?& array['dashboard', 'messages', 'reviews', 'chatbot']) then
        raise exception 'Invalid dashboard permissions' using errcode = '22023';
    end if;

    if exists (
        select 1
        from jsonb_each_text(p_permissions) permission
        where permission.key not in ('dashboard', 'messages', 'reviews', 'chatbot')
           or permission.value not in ('none', 'view', 'edit')
    ) then
        raise exception 'Invalid dashboard permissions' using errcode = '22023';
    end if;

    if p_is_active is null then
        raise exception 'User activation state is required' using errcode = '22023';
    end if;

    if p_is_active and not exists (
        select 1
        from jsonb_each_text(p_permissions) permission
        where permission.value in ('view', 'edit')
    ) then
        raise exception 'An active user must have access to at least one section'
            using errcode = '22023';
    end if;

    select auth_user.id, auth_user.email, auth_user.email_confirmed_at is not null
    into target_user_id, target_email, target_email_confirmed
    from auth.users auth_user
    where lower(auth_user.email) = lower(trim(p_email))
    limit 1;

    if target_user_id is null then
        return jsonb_build_object('found', false);
    end if;

    if exists (
        select 1
        from public.dashboard_admins protected_admin
        where protected_admin.user_id = target_user_id
    ) then
        raise exception 'The protected dashboard owner cannot be changed here'
            using errcode = '42501';
    end if;

    insert into public.dashboard_user_access (user_id, email, role, permissions, is_active)
    values (target_user_id, target_email, p_role, p_permissions, p_is_active)
    on conflict (user_id) do update
        set email = excluded.email,
            role = excluded.role,
            permissions = excluded.permissions,
            is_active = excluded.is_active,
            updated_at = now();

    return jsonb_build_object(
        'found', true,
        'user_id', target_user_id,
        'email', target_email,
        'email_confirmed', target_email_confirmed
    );
end;
$$;

revoke all on function public.dashboard_can(text, text) from public, anon;
revoke all on function public.get_dashboard_access() from public, anon;
revoke all on function public.admin_list_dashboard_users() from public, anon;
revoke all on function public.admin_set_dashboard_user(text, text, jsonb, boolean) from public, anon;
grant execute on function public.dashboard_can(text, text) to anon, authenticated;
grant execute on function public.get_dashboard_access() to authenticated;
grant execute on function public.admin_list_dashboard_users() to authenticated;
grant execute on function public.admin_set_dashboard_user(text, text, jsonb, boolean) to authenticated;

create table if not exists public.contact_requests (
    id uuid primary key default gen_random_uuid(),
    owner_uid uuid not null,
    type text not null check (type in ('project', 'quick', 'chatbot', 'support-chat')),
    name text not null default '',
    email text not null default '',
    brand text not null default '',
    platforms text[] not null default '{}',
    content_type text not null default '',
    message text not null default '',
    package_name text not null default '',
    package_price text not null default '',
    discount_percent text not null default '',
    coupon_code text not null default '',
    discount_used boolean not null default false,
    contact text not null default '',
    preferred_channel text not null default '',
    topic text not null default '',
    status text not null default 'new' check (status in ('new', 'open', 'accepted', 'resolved')),
    unread_for_admin boolean not null default true,
    rating integer check (rating between 1 and 5),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    resolved_at timestamptz
);

create index if not exists contact_requests_created_at_idx on public.contact_requests (created_at desc);
create index if not exists contact_requests_owner_uid_idx on public.contact_requests (owner_uid);
create index if not exists contact_requests_type_idx on public.contact_requests (type);

create table if not exists public.chat_messages (
    id uuid primary key default gen_random_uuid(),
    request_id uuid not null references public.contact_requests(id) on delete cascade,
    sender text not null check (sender in ('client', 'admin')),
    message text not null default '',
    attachment_path text not null default '',
    attachment_name text not null default '',
    created_at timestamptz not null default now()
);

create index if not exists chat_messages_request_created_idx on public.chat_messages (request_id, created_at);

create table if not exists public.reviews (
    id uuid primary key default gen_random_uuid(),
    owner_uid uuid not null,
    name text not null check (char_length(name) between 1 and 100),
    service text not null,
    country text not null default '',
    image_url text not null default '',
    flag_url text not null default '',
    message text not null default '',
    rating integer not null default 0 check (rating between 0 and 5),
    type text not null check (type in ('audio', 'written')),
    audio_url text not null default '',
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz
);

alter table public.reviews add column if not exists owner_uid uuid;
alter table public.reviews add column if not exists country text not null default '';
alter table public.reviews add column if not exists image_url text not null default '';
alter table public.reviews add column if not exists flag_url text not null default '';
alter table public.reviews add column if not exists audio_url text not null default '';
alter table public.reviews add column if not exists reviewed_at timestamptz;

create index if not exists reviews_status_created_at_idx on public.reviews (status, created_at desc);

create table if not exists public.site_stats (
    id boolean primary key default true check (id),
    visits bigint not null default 0 check (visits >= 0)
);

insert into public.site_stats (id, visits)
values (true, 0)
on conflict (id) do nothing;

create or replace function public.increment_site_visits()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
    updated_visits bigint;
begin
    insert into public.site_stats (id, visits)
    values (true, 1)
    on conflict (id) do update
        set visits = public.site_stats.visits + 1
    returning visits into updated_visits;

    return updated_visits;
end;
$$;

revoke all on function public.increment_site_visits() from public, authenticated;
grant execute on function public.increment_site_visits() to anon;

alter table public.dashboard_admins enable row level security;
alter table public.contact_requests enable row level security;
alter table public.chat_messages enable row level security;
alter table public.reviews enable row level security;
alter table public.site_stats enable row level security;

revoke all on public.dashboard_admins from anon, authenticated;
revoke all on public.contact_requests from anon, authenticated;
revoke all on public.chat_messages from anon, authenticated;
revoke all on public.reviews from anon, authenticated;
revoke all on public.site_stats from anon, authenticated;

grant select, insert, update, delete on public.contact_requests to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant select, insert, update, delete on public.reviews to anon, authenticated;
grant select on public.site_stats to authenticated;

drop policy if exists "Public can submit reviews" on public.reviews;
drop policy if exists "Public can read approved reviews" on public.reviews;
drop policy if exists "Dashboard can read reviews" on public.reviews;
drop policy if exists "Dashboard can moderate reviews" on public.reviews;
drop policy if exists "Dashboard can delete reviews" on public.reviews;
drop policy if exists "reviews_public_read_approved" on public.reviews;
drop policy if exists "reviews_submit_pending" on public.reviews;
drop policy if exists "reviews_admin_manage" on public.reviews;

create policy "reviews_public_read_approved"
on public.reviews for select to anon, authenticated
using (status = 'approved' or public.dashboard_can('reviews', 'view'));

create policy "reviews_submit_pending"
on public.reviews for insert to authenticated
with check (
    public.dashboard_can('reviews', 'edit')
    or (owner_uid = auth.uid() and status = 'pending')
);

create policy "reviews_admin_manage"
on public.reviews for all to authenticated
using (public.dashboard_can('reviews', 'edit'))
with check (public.dashboard_can('reviews', 'edit'));

drop policy if exists "contact_requests_owner_or_admin_read" on public.contact_requests;
drop policy if exists "contact_requests_owner_insert" on public.contact_requests;
drop policy if exists "contact_requests_owner_or_admin_update" on public.contact_requests;
drop policy if exists "contact_requests_admin_delete" on public.contact_requests;

create policy "contact_requests_owner_or_admin_read"
on public.contact_requests for select to authenticated
using (
    owner_uid = auth.uid()
    or public.dashboard_can(
        case when type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
        'view'
    )
);

create policy "contact_requests_owner_insert"
on public.contact_requests for insert to authenticated
with check (
    owner_uid = auth.uid()
    and status in ('new', 'open')
    and unread_for_admin = true
);

create policy "contact_requests_owner_or_admin_update"
on public.contact_requests for update to authenticated
using (
    owner_uid = auth.uid()
    or public.dashboard_can(
        case when type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
        'edit'
    )
)
with check (
    owner_uid = auth.uid()
    or public.dashboard_can(
        case when type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
        'edit'
    )
);

create policy "contact_requests_admin_delete"
on public.contact_requests for delete to authenticated
using (
    public.dashboard_can(
        case when type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
        'edit'
    )
);

drop policy if exists "chat_messages_owner_or_admin_read" on public.chat_messages;
drop policy if exists "chat_messages_owner_or_admin_insert" on public.chat_messages;
drop policy if exists "chat_messages_admin_delete" on public.chat_messages;

create policy "chat_messages_owner_or_admin_read"
on public.chat_messages for select to authenticated
using (
    exists (
        select 1 from public.contact_requests request
        where request.id = request_id
          and (
              request.owner_uid = auth.uid()
              or public.dashboard_can(
                  case when request.type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
                  'view'
              )
          )
    )
);

create policy "chat_messages_owner_or_admin_insert"
on public.chat_messages for insert to authenticated
with check (
    (
        sender = 'admin'
        and exists (
            select 1 from public.contact_requests request
            where request.id = request_id
              and public.dashboard_can(
                  case when request.type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
                  'edit'
              )
        )
    )
    or (
        sender = 'client'
        and exists (
            select 1 from public.contact_requests request
            where request.id = request_id and request.owner_uid = auth.uid()
        )
    )
);

create policy "chat_messages_admin_delete"
on public.chat_messages for delete to authenticated
using (
    exists (
        select 1 from public.contact_requests request
        where request.id = request_id
          and public.dashboard_can(
              case when request.type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
              'edit'
          )
    )
);

drop policy if exists "site_stats_admin_read" on public.site_stats;
create policy "site_stats_admin_read"
on public.site_stats for select to authenticated
using (public.dashboard_can('dashboard', 'view'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
    ('lens', 'lens', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'audio/webm']),
    ('chat-attachments', 'chat-attachments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Allow public review audio uploads" on storage.objects;
drop policy if exists "Allow public review audio reads" on storage.objects;
drop policy if exists "Allow public review image uploads" on storage.objects;
drop policy if exists "Allow public review image reads" on storage.objects;
drop policy if exists "Allow dashboard review file deletes" on storage.objects;
drop policy if exists "lens_review_uploads" on storage.objects;
drop policy if exists "lens_admin_review_delete" on storage.objects;
drop policy if exists "chat_attachments_owner_upload" on storage.objects;
drop policy if exists "chat_attachments_owner_or_admin_read" on storage.objects;

create policy "lens_review_uploads"
on storage.objects for insert to authenticated
with check (
    bucket_id = 'lens'
    and (storage.foldername(name))[1] = 'reviews'
    and (storage.foldername(name))[2] = auth.uid()::text
);

create policy "lens_admin_review_delete"
on storage.objects for delete to authenticated
using (bucket_id = 'lens' and public.dashboard_can('reviews', 'edit'));

create policy "chat_attachments_owner_upload"
on storage.objects for insert to authenticated
with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "chat_attachments_owner_or_admin_read"
on storage.objects for select to authenticated
using (
    bucket_id = 'chat-attachments'
    and (
        (
            (storage.foldername(name))[1] = auth.uid()::text
            and exists (
                select 1 from public.contact_requests request
                where request.id::text = (storage.foldername(name))[2]
                  and request.owner_uid = auth.uid()
            )
        )
        or exists (
            select 1 from public.contact_requests request
            where request.id::text = (storage.foldername(name))[2]
              and public.dashboard_can(
                  case when request.type in ('chatbot', 'support-chat') then 'chatbot' else 'messages' end,
                  'view'
              )
        )
    )
);

do $$
declare
    table_name text;
begin
    foreach table_name in array array['contact_requests', 'chat_messages', 'reviews', 'site_stats']
    loop
        if not exists (
            select 1
            from pg_publication_tables
            where pubname = 'supabase_realtime'
              and schemaname = 'public'
              and tablename = table_name
        ) then
            execute format('alter publication supabase_realtime add table public.%I', table_name);
        end if;
    end loop;
end;
$$;

create table if not exists public.dashboard_activity_logs (
    id bigint generated always as identity primary key,
    actor_id uuid,
    actor_email text not null default '',
    section text not null check (section in ('dashboard', 'messages', 'reviews', 'chatbot', 'users')),
    action text not null check (action in ('insert', 'update', 'delete', 'message', 'login')),
    record_id text not null default '',
    details jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists dashboard_activity_logs_created_at_idx
    on public.dashboard_activity_logs (created_at desc);
create index if not exists dashboard_activity_logs_actor_created_at_idx
    on public.dashboard_activity_logs (actor_id, created_at desc);

alter table public.dashboard_activity_logs enable row level security;
revoke all on public.dashboard_activity_logs from anon, authenticated;
grant select on public.dashboard_activity_logs to authenticated;
drop policy if exists "dashboard_owner_read_activity_logs" on public.dashboard_activity_logs;
create policy "dashboard_owner_read_activity_logs"
on public.dashboard_activity_logs for select to authenticated
using (public.is_dashboard_admin());

create or replace function public.capture_dashboard_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    actor_id uuid := auth.uid();
    actor_email text;
    activity_section text := tg_argv[0];
    activity_action text;
    record_before jsonb := '{}'::jsonb;
    record_after jsonb := '{}'::jsonb;
    activity_record_id text;
begin
    if actor_id is null then
        if tg_op = 'DELETE' then return old; else return new; end if;
    end if;

    if tg_table_name = 'dashboard_user_access' then
        if not public.is_dashboard_admin() then
            if tg_op = 'DELETE' then return old; else return new; end if;
        end if;
    elsif tg_table_name = 'contact_requests' then
        if tg_op = 'DELETE' then
            activity_section := case
                when old.type in ('chatbot', 'support-chat') then 'chatbot'
                else 'messages'
            end;
        else
            activity_section := case
                when new.type in ('chatbot', 'support-chat') then 'chatbot'
                else 'messages'
            end;
        end if;
        if not public.dashboard_can(activity_section, 'edit') then
            if tg_op = 'DELETE' then return old; else return new; end if;
        end if;
    elsif tg_table_name = 'chat_messages' then
        if tg_op <> 'INSERT' or new.sender <> 'admin' then
            return new;
        end if;
        select case
            when request.type in ('chatbot', 'support-chat') then 'chatbot'
            else 'messages'
        end
        into activity_section
        from public.contact_requests request
        where request.id = new.request_id;
        if activity_section is null or not public.dashboard_can(activity_section, 'edit') then
            return new;
        end if;
    elsif not public.dashboard_can(activity_section, 'edit') then
        if tg_op = 'DELETE' then return old; else return new; end if;
    end if;

    if tg_op <> 'DELETE' then
        record_after := to_jsonb(new)
            - 'owner_uid' - 'audio_url' - 'image_url' - 'flag_url'
            - 'attachment_path' - 'attachment_name';
    end if;
    if tg_op <> 'INSERT' then
        record_before := to_jsonb(old)
            - 'owner_uid' - 'audio_url' - 'image_url' - 'flag_url'
            - 'attachment_path' - 'attachment_name';
    end if;
    if tg_op = 'UPDATE' and record_before = record_after then
        return new;
    end if;

    activity_action := case
        when tg_table_name = 'chat_messages' then 'message'
        when tg_op = 'INSERT' then 'insert'
        when tg_op = 'UPDATE' then 'update'
        else 'delete'
    end;
    activity_record_id := coalesce(
        record_after ->> 'id',
        record_after ->> 'user_id',
        record_before ->> 'id',
        record_before ->> 'user_id',
        ''
    );
    select auth_user.email
    into actor_email
    from auth.users auth_user
    where auth_user.id = actor_id;

    insert into public.dashboard_activity_logs (
        actor_id, actor_email, section, action, record_id, details
    )
    values (
        actor_id,
        coalesce(actor_email, ''),
        activity_section,
        activity_action,
        activity_record_id,
        jsonb_build_object('before', record_before, 'after', record_after)
    );

    if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

revoke all on function public.capture_dashboard_activity() from public, anon, authenticated;

drop trigger if exists dashboard_activity_contact_requests on public.contact_requests;
create trigger dashboard_activity_contact_requests
after insert or update or delete on public.contact_requests
for each row execute function public.capture_dashboard_activity('messages');

drop trigger if exists dashboard_activity_reviews on public.reviews;
create trigger dashboard_activity_reviews
after insert or update or delete on public.reviews
for each row execute function public.capture_dashboard_activity('reviews');

drop trigger if exists dashboard_activity_user_access on public.dashboard_user_access;
create trigger dashboard_activity_user_access
after insert or update or delete on public.dashboard_user_access
for each row execute function public.capture_dashboard_activity('users');

drop trigger if exists dashboard_activity_chat_messages on public.chat_messages;
create trigger dashboard_activity_chat_messages
after insert on public.chat_messages
for each row execute function public.capture_dashboard_activity('messages');

create or replace function public.log_dashboard_login()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    actor_id uuid := auth.uid();
    actor_email text;
begin
    if actor_id is null or public.get_dashboard_access() is null then
        raise exception 'Dashboard access is required to record a login'
            using errcode = '42501';
    end if;

    select auth_user.email
    into actor_email
    from auth.users auth_user
    where auth_user.id = actor_id;

    insert into public.dashboard_activity_logs (
        actor_id, actor_email, section, action, details
    )
    values (
        actor_id,
        coalesce(actor_email, ''),
        'dashboard',
        'login',
        jsonb_build_object('before', '{}'::jsonb, 'after', jsonb_build_object('signed_in', true))
    );
end;
$$;

revoke all on function public.log_dashboard_login() from public, anon, authenticated;
grant execute on function public.log_dashboard_login() to authenticated;
