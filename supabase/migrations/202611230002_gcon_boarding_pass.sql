begin;

do $$
declare
  target_form_id uuid;
begin
  select id
  into target_form_id
  from public.registration_forms
  where slug = 'student-registration';

  if target_form_id is null then
    raise exception 'The starter student-registration form was not found. Apply the initial schema migration first.';
  end if;

  update public.registration_forms
  set title = 'G-CON 2026 Global Boarding Pass',
      description = 'Exclusively for G-TEC Alumni & Students. Select your preferences below to claim your Global Boarding Pass and unlock your mystery booth reward.',
      event_identifier = 'gcon-2026',
      centre_identifier = 'kozhikode-trade-centre',
      is_active = true
  where id = target_form_id;

  delete from public.form_fields
  where form_id = target_form_id;

  insert into public.form_fields (
    form_id, key, label, type, section, required, placeholder, options, position
  )
  values
    (
      target_form_id, 'destination', 'Target destination', 'select',
      'Your Study Goals', true, null,
      array['United Kingdom', 'Germany', 'Ireland', 'Canada', 'Australia', 'Europe / Undecided'], 0
    ),
    (
      target_form_id, 'destination_code', 'Destination airport code', 'text',
      'Your Study Goals', false, null, null, 1
    ),
    (
      target_form_id, 'status', 'Current status', 'select',
      'Your Study Goals', true, null,
      array['Final Year Student', 'Graduated', 'Working Professional'], 2
    ),
    (
      target_form_id, 'intake', 'Target intake', 'select',
      'Your Study Goals', true, null,
      array['May 2027', 'Sept 2027', 'Jan 2028'], 3
    ),
    (
      target_form_id, 'full_name', 'Full name', 'text',
      'Passenger Details', true, 'As shown on your documents', null, 4
    ),
    (
      target_form_id, 'whatsapp_number', 'WhatsApp number', 'tel',
      'Passenger Details', true, '10-digit Indian mobile number', null, 5
    ),
    (
      target_form_id, 'pass_id', 'Boarding pass ID', 'text',
      'Boarding Pass', true, null, null, 6
    ),
    (
      target_form_id, 'selected_prize', 'Unlocked booth perk', 'text',
      'Boarding Pass', true, null, null, 7
    );
end;
$$;

create or replace function public.submit_gcon_registration(
  p_slug text,
  p_data jsonb,
  p_source text,
  p_submission_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_form public.registration_forms%rowtype;
  existing_registration public.student_registrations%rowtype;
  new_registration_id uuid := gen_random_uuid();
  clean_data jsonb;
  clean_source text;
  destination_code text;
  pass_id text;
  prize_options text[] := array[
    '₹50L Scholarship Priority + Free Travel Luggage Tag',
    '₹50L Scholarship Priority + Free Premium Passport Cover',
    '₹50L Scholarship Priority + Fast-Track Spot Profile Check'
  ];
  selected_prize text;
begin
  select *
  into target_form
  from public.registration_forms
  where slug = p_slug
    and is_active
    and event_identifier = 'gcon-2026';

  if not found then
    raise exception 'This G-CON registration form is unavailable.';
  end if;

  if p_submission_token is null then
    raise exception 'A valid submission token is required.';
  end if;

  select *
  into existing_registration
  from public.student_registrations
  where submission_token = p_submission_token
    and form_id = target_form.id;

  if found then
    return jsonb_build_object(
      'id', existing_registration.id,
      'data', existing_registration.data
    );
  end if;

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Registration details are invalid.';
  end if;

  if length(btrim(coalesce(p_data ->> 'full_name', ''))) < 2
    or length(btrim(p_data ->> 'full_name')) > 160 then
    raise exception 'Enter a valid full name.';
  end if;

  if coalesce(p_data ->> 'whatsapp_number', '') !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit Indian mobile number.';
  end if;

  destination_code := case p_data ->> 'destination'
    when 'United Kingdom' then 'LON'
    when 'Germany' then 'BER'
    when 'Ireland' then 'DUB'
    when 'Canada' then 'YYZ'
    when 'Australia' then 'SYD'
    when 'Europe / Undecided' then 'EUR'
    else null
  end;
  if destination_code is null then
    raise exception 'Select a valid study destination.';
  end if;

  if coalesce(p_data ->> 'status', '') not in (
    'Final Year Student', 'Graduated', 'Working Professional'
  ) then
    raise exception 'Select a valid current status.';
  end if;

  if coalesce(p_data ->> 'intake', '') not in (
    'May 2027', 'Sept 2027', 'Jan 2028'
  ) then
    raise exception 'Select a valid target intake.';
  end if;

  pass_id := 'GCON-26-' || upper(substr(replace(new_registration_id::text, '-', ''), 1, 8));
  selected_prize := prize_options[1 + floor(random() * array_length(prize_options, 1))::integer];
  clean_source := left(coalesce(nullif(btrim(p_source), ''), 'direct'), 80);
  clean_data := jsonb_build_object(
    'destination', p_data ->> 'destination',
    'destination_code', destination_code,
    'status', p_data ->> 'status',
    'intake', p_data ->> 'intake',
    'full_name', btrim(p_data ->> 'full_name'),
    'whatsapp_number', p_data ->> 'whatsapp_number',
    'pass_id', pass_id,
    'selected_prize', selected_prize
  );

  insert into public.student_registrations (
    id,
    form_id,
    data,
    registration_source,
    event_identifier,
    centre_identifier,
    submission_token
  )
  values (
    new_registration_id,
    target_form.id,
    clean_data,
    clean_source,
    target_form.event_identifier,
    target_form.centre_identifier,
    p_submission_token
  );

  insert into public.registration_events (registration_id, source)
  values (new_registration_id, clean_source);

  return jsonb_build_object('id', new_registration_id, 'data', clean_data);
end;
$$;

revoke all on function public.submit_gcon_registration(text, jsonb, text, uuid) from public;
grant execute on function public.submit_gcon_registration(text, jsonb, text, uuid) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
