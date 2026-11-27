begin;

create or replace function public.prevent_duplicate_gcon_registration()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_phone text;
begin
  if new.event_identifier is distinct from 'gcon-2026' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.event_identifier is not distinct from old.event_identifier
      and new.data ->> 'whatsapp_number' is not distinct from old.data ->> 'whatsapp_number' then
      return new;
    end if;
  end if;

  normalized_phone := right(
    regexp_replace(coalesce(new.data ->> 'whatsapp_number', ''), '[^0-9]', '', 'g'),
    10
  );
  if normalized_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit Indian mobile number.';
  end if;

  perform pg_advisory_xact_lock(hashtext(new.event_identifier), hashtext(normalized_phone));

  if exists (
    select 1
    from public.student_registrations existing
    where existing.event_identifier = new.event_identifier
      and existing.id <> new.id
      and right(
        regexp_replace(coalesce(existing.data ->> 'whatsapp_number', ''), '[^0-9]', '', 'g'),
        10
      ) = normalized_phone
  ) then
    raise exception using
      errcode = '23505',
      message = 'This WhatsApp number is already registered for G-CON 2026.';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_duplicate_gcon_registration() from public;

drop trigger if exists prevent_duplicate_gcon_registration
on public.student_registrations;

create trigger prevent_duplicate_gcon_registration
before insert or update on public.student_registrations
for each row
execute function public.prevent_duplicate_gcon_registration();

commit;
