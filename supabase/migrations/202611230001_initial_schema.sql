create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  created_at timestamptz not null default now()
);

create table public.registration_forms (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  event_identifier text not null default 'student-enquiry',
  centre_identifier text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.form_fields (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.registration_forms (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  label text not null,
  type text not null check (type in ('text', 'email', 'tel', 'date', 'number', 'select', 'textarea', 'checkbox')),
  section text not null,
  required boolean not null default false,
  placeholder text,
  options text[],
  condition_key text,
  condition_value text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (form_id, key)
);

create table public.student_registrations (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.registration_forms (id) on delete restrict,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  registration_source text not null default 'direct',
  event_identifier text not null,
  centre_identifier text,
  submission_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.registration_events (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.student_registrations (id) on delete cascade,
  source text not null,
  created_at timestamptz not null default now()
);

create index registration_forms_active_slug_idx on public.registration_forms (slug) where is_active;
create index form_fields_form_position_idx on public.form_fields (form_id, position);
create index student_registrations_form_created_idx on public.student_registrations (form_id, created_at desc);
create index student_registrations_created_idx on public.student_registrations (created_at desc);
create index student_registrations_district_idx on public.student_registrations ((data ->> 'district'));
create index student_registrations_course_idx on public.student_registrations ((coalesce(data ->> 'interested_course', data ->> 'course')));
create index student_registrations_email_idx on public.student_registrations ((lower(data ->> 'email_address')));
create index student_registrations_mobile_idx on public.student_registrations ((data ->> 'mobile_number'));
create index registration_events_registration_created_idx on public.registration_events (registration_id, created_at desc);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger registration_forms_set_updated_at
before update on public.registration_forms
for each row execute function public.set_updated_at();

create trigger student_registrations_set_updated_at
before update on public.student_registrations
for each row execute function public.set_updated_at();

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.registration_forms enable row level security;
alter table public.form_fields enable row level security;
alter table public.student_registrations enable row level security;
alter table public.registration_events enable row level security;

create policy "Profiles are visible to their owner or administrators"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "Public can view active registration forms"
on public.registration_forms for select to anon, authenticated
using (is_active or (select public.is_admin()));

create policy "Administrators manage registration forms"
on public.registration_forms for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Public can view fields on active registration forms"
on public.form_fields for select to anon, authenticated
using (
  exists (
    select 1 from public.registration_forms
    where registration_forms.id = form_fields.form_id
      and (registration_forms.is_active or (select public.is_admin()))
  )
);

create policy "Administrators manage form fields"
on public.form_fields for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Administrators manage student registrations"
on public.student_registrations for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Administrators manage registration events"
on public.registration_events for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

grant select on public.registration_forms, public.form_fields to anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.student_registrations, public.registration_events to authenticated;
grant insert, update, delete on public.registration_forms, public.form_fields,
  public.student_registrations, public.registration_events to authenticated;

create function public.submit_public_registration(
  p_slug text,
  p_data jsonb,
  p_source text,
  p_submission_token uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_form public.registration_forms%rowtype;
  field_config public.form_fields%rowtype;
  new_registration_id uuid;
  field_value text;
  clean_source text;
begin
  if p_submission_token is null then
    raise exception 'A valid submission token is required.';
  end if;

  select id into new_registration_id
  from public.student_registrations
  where submission_token = p_submission_token;
  if new_registration_id is not null then
    return new_registration_id;
  end if;

  if p_data is null or jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 65536 then
    raise exception 'Registration data is invalid or too large.';
  end if;

  select * into target_form
  from public.registration_forms
  where slug = p_slug and is_active;
  if not found then
    raise exception 'This registration form is not active.';
  end if;

  if not exists (select 1 from public.form_fields where form_id = target_form.id) then
    raise exception 'This registration form is not configured.';
  end if;

  for field_config in
    select * from public.form_fields where form_id = target_form.id
  loop
    if field_config.condition_key is not null
      and coalesce(p_data ->> field_config.condition_key, '') is distinct from coalesce(field_config.condition_value, '') then
      continue;
    end if;
    field_value := p_data ->> field_config.key;
    if field_config.required and (
      field_value is null
      or btrim(field_value) = ''
      or (field_config.type = 'checkbox' and field_value <> 'true')
    ) then
      raise exception '% is required.', field_config.label;
    end if;

    if field_config.type = 'tel' and coalesce(btrim(field_value), '') <> '' then
      if regexp_replace(field_value, '\D', '', 'g') !~ '^[6-9][0-9]{9}$' then
        raise exception '% must be a valid 10-digit Indian mobile number.', field_config.label;
      end if;
    end if;

    if field_config.type = 'email' and coalesce(btrim(field_value), '') <> '' then
      if field_value !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
        raise exception '% must be a valid email address.', field_config.label;
      end if;
    end if;
  end loop;

  clean_source := left(coalesce(nullif(btrim(p_source), ''), 'direct'), 80);

  insert into public.student_registrations (
    form_id,
    data,
    registration_source,
    event_identifier,
    centre_identifier,
    submission_token
  )
  values (
    target_form.id,
    p_data,
    clean_source,
    target_form.event_identifier,
    target_form.centre_identifier,
    p_submission_token
  )
  returning id into new_registration_id;

  insert into public.registration_events (registration_id, source)
  values (new_registration_id, clean_source);

  return new_registration_id;
end;
$$;

create function public.save_registration_form(
  p_form_id uuid,
  p_title text,
  p_slug text,
  p_description text,
  p_event_identifier text,
  p_centre_identifier text,
  p_is_active boolean,
  p_fields jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_form_id uuid;
  field jsonb;
  field_key text;
  field_type text;
begin
  if not (select public.is_admin()) then
    raise exception 'Administrator access is required.';
  end if;
  if nullif(btrim(p_title), '') is null
    or coalesce(p_slug, '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or nullif(btrim(p_event_identifier), '') is null then
    raise exception 'Form title, slug, and event identifier are required.';
  end if;
  if jsonb_typeof(p_fields) is distinct from 'array' or jsonb_array_length(p_fields) < 1 or jsonb_array_length(p_fields) > 100 then
    raise exception 'A form must contain between 1 and 100 fields.';
  end if;

  for field in select value from jsonb_array_elements(p_fields)
  loop
    field_key := field ->> 'key';
    field_type := field ->> 'type';
    if coalesce(field_key, '') !~ '^[a-z][a-z0-9_]*$'
      or nullif(btrim(field ->> 'label'), '') is null
      or nullif(btrim(field ->> 'section'), '') is null
      or coalesce(field_type, '') not in ('text', 'email', 'tel', 'date', 'number', 'select', 'textarea', 'checkbox') then
      raise exception 'A form field is invalid.';
    end if;
    if field ->> 'condition_key' is not null and (
      field ->> 'condition_key' = field_key
      or nullif(field ->> 'condition_value', '') is null
      or not exists (
        select 1
        from jsonb_array_elements(p_fields) as candidates(candidate_field)
        where candidate_field ->> 'key' = field ->> 'condition_key'
      )
    ) then
      raise exception 'Conditional form fields must reference another field and a value.';
    end if;
    if field_type = 'select' and jsonb_typeof(field -> 'options') is distinct from 'array' then
      raise exception 'Dropdown fields must include an options array.';
    end if;
  end loop;

  if exists (
    select candidate_field ->> 'key'
    from jsonb_array_elements(p_fields) as candidates(candidate_field)
    group by candidate_field ->> 'key'
    having count(*) > 1
  ) then
    raise exception 'Form field keys must be unique.';
  end if;

  if p_form_id is null then
    insert into public.registration_forms (
      title, slug, description, event_identifier, centre_identifier, is_active
    )
    values (
      btrim(p_title), p_slug, nullif(btrim(p_description), ''),
      btrim(p_event_identifier), nullif(btrim(p_centre_identifier), ''), p_is_active
    )
    returning id into saved_form_id;
  else
    update public.registration_forms
    set title = btrim(p_title),
        slug = p_slug,
        description = nullif(btrim(p_description), ''),
        event_identifier = btrim(p_event_identifier),
        centre_identifier = nullif(btrim(p_centre_identifier), ''),
        is_active = p_is_active
    where id = p_form_id
    returning id into saved_form_id;
    if saved_form_id is null then
      raise exception 'Registration form not found.';
    end if;
    delete from public.form_fields where form_id = saved_form_id;
  end if;

  insert into public.form_fields (
    form_id, key, label, type, section, required, placeholder, options, condition_key, condition_value, position
  )
  select
    saved_form_id,
    field ->> 'key',
    btrim(field ->> 'label'),
    field ->> 'type',
    btrim(field ->> 'section'),
    coalesce((field ->> 'required')::boolean, false),
    nullif(field ->> 'placeholder', ''),
    case
      when jsonb_typeof(field -> 'options') = 'array'
        then array(select jsonb_array_elements_text(field -> 'options'))
      else null
    end,
    nullif(field ->> 'condition_key', ''),
    nullif(field ->> 'condition_value', ''),
    (field ->> 'position')::integer
  from jsonb_array_elements(p_fields) with ordinality as fields(field, ordinal);

  return saved_form_id;
end;
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on function public.submit_public_registration(text, jsonb, text, uuid) from public;
grant execute on function public.submit_public_registration(text, jsonb, text, uuid) to anon, authenticated;
revoke all on function public.save_registration_form(uuid, text, text, text, text, text, boolean, jsonb) from public;
grant execute on function public.save_registration_form(uuid, text, text, text, text, text, boolean, jsonb) to authenticated;

do $$
declare
  starter_form_id uuid;
begin
  insert into public.registration_forms (title, slug, description, event_identifier, is_active)
  values (
    'G-TEC Student Registration',
    'student-registration',
    'Share a few details and our team will help you find the right learning path.',
    'student-enquiry',
    true
  )
  on conflict (slug) do update set slug = excluded.slug
  returning id into starter_form_id;

  insert into public.form_fields (form_id, key, label, type, section, required, placeholder, options, position)
  values
    (starter_form_id, 'full_name', 'Full name', 'text', 'Personal details', true, 'As shown on your documents', null, 0),
    (starter_form_id, 'date_of_birth', 'Date of birth', 'date', 'Personal details', false, null, null, 1),
    (starter_form_id, 'gender', 'Gender', 'select', 'Personal details', false, 'Select gender', array['Female', 'Male', 'Prefer not to say'], 2),
    (starter_form_id, 'mobile_number', 'Mobile number', 'tel', 'Personal details', true, '10-digit Indian mobile number', null, 3),
    (starter_form_id, 'whatsapp_number', 'WhatsApp number', 'tel', 'Personal details', false, 'If different from mobile number', null, 4),
    (starter_form_id, 'email_address', 'Email address', 'email', 'Personal details', true, 'you@example.com', null, 5),
    (starter_form_id, 'address', 'Address', 'textarea', 'Personal details', false, 'House name, street and town', null, 6),
    (starter_form_id, 'college', 'College / institution', 'text', 'Academic details', true, 'Your institution', null, 7),
    (starter_form_id, 'university', 'University', 'text', 'Academic details', false, 'Your university', null, 8),
    (starter_form_id, 'course', 'Current course', 'text', 'Academic details', true, 'e.g. B.Com, BCA', null, 9),
    (starter_form_id, 'department', 'Department', 'text', 'Academic details', false, 'Your department', null, 10),
    (starter_form_id, 'current_year', 'Current year / semester', 'text', 'Academic details', false, 'e.g. 2nd year', null, 11),
    (starter_form_id, 'district', 'District', 'text', 'Academic details', true, 'Your district', null, 12),
    (starter_form_id, 'graduation_year', 'Expected graduation year', 'number', 'Academic details', false, 'e.g. 2027', null, 13),
    (starter_form_id, 'interested_course', 'Course of interest at G-TEC', 'text', 'Registration preferences', true, 'Course you would like to explore', null, 14),
    (starter_form_id, 'preferred_centre', 'Preferred G-TEC centre', 'text', 'Registration preferences', true, 'Preferred centre', null, 15),
    (starter_form_id, 'learning_mode', 'Preferred learning mode', 'select', 'Registration preferences', false, 'Choose a mode', array['In person', 'Online', 'Hybrid', 'Not sure yet'], 16),
    (starter_form_id, 'referral_source', 'How did you hear about G-TEC?', 'select', 'Registration preferences', false, 'Select one', array['College / institution', 'Friend or family', 'Social media', 'G-TEC centre', 'Event', 'Other'], 17),
    (starter_form_id, 'comments', 'Additional comments', 'textarea', 'Additional information', false, 'Anything else you would like us to know?', null, 18),
    (starter_form_id, 'data_consent', 'I consent to G-TEC using my information to contact me about this registration.', 'checkbox', 'Additional information', true, null, null, 19)
  on conflict (form_id, key) do nothing;
end;
$$;
