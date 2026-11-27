begin;

create or replace function public.prevent_duplicate_form_contact()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  contact record;
begin
  if new.form_id is null or new.data is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and new.form_id is not distinct from old.form_id then
    if not exists (
      select 1
      from public.form_fields field
      where field.form_id = new.form_id
        and field.type in ('email', 'tel')
        and (
          (
            field.type = 'email'
            and lower(btrim(new.data ->> field.key))
              is distinct from lower(btrim(old.data ->> field.key))
          )
          or (
            field.type = 'tel'
            and right(regexp_replace(coalesce(new.data ->> field.key, ''), '[^0-9]', '', 'g'), 10)
              is distinct from right(regexp_replace(coalesce(old.data ->> field.key, ''), '[^0-9]', '', 'g'), 10)
          )
        )
    ) then
      return new;
    end if;
  end if;

  for contact in
    select contacts.kind, contacts.contact_value
    from (
      select 'email'::text as kind, lower(btrim(new.data ->> field.key)) as contact_value
      from public.form_fields field
      where field.form_id = new.form_id
        and field.type = 'email'

      union

      select 'phone'::text, right(regexp_replace(coalesce(new.data ->> field.key, ''), '[^0-9]', '', 'g'), 10)
      from public.form_fields field
      where field.form_id = new.form_id
        and field.type = 'tel'
    ) contacts
    where contacts.contact_value <> ''
      and (
        contacts.kind <> 'phone'
        or contacts.contact_value ~ '^[6-9][0-9]{9}$'
      )
    order by contacts.kind, contacts.contact_value
  loop
    perform pg_advisory_xact_lock(
      hashtext(new.form_id::text),
      hashtext(contact.kind || ':' || contact.contact_value)
    );

    if exists (
      select 1
      from public.student_registrations existing
      join public.form_fields field
        on field.form_id = existing.form_id
      where existing.form_id = new.form_id
        and existing.id <> new.id
        and (
          (
            contact.kind = 'email'
            and field.type = 'email'
            and lower(btrim(existing.data ->> field.key)) = contact.contact_value
          )
          or (
            contact.kind = 'phone'
            and field.type = 'tel'
            and right(regexp_replace(coalesce(existing.data ->> field.key, ''), '[^0-9]', '', 'g'), 10) = contact.contact_value
          )
        )
    ) then
      if contact.kind = 'phone' then
        raise exception using
          errcode = '23505',
          message = 'This phone or WhatsApp number is already registered for this form.';
      else
        raise exception using
          errcode = '23505',
          message = 'This email address is already registered for this form.';
      end if;
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.prevent_duplicate_form_contact() from public;

drop trigger if exists prevent_duplicate_form_contact
on public.student_registrations;

create trigger prevent_duplicate_form_contact
before insert or update on public.student_registrations
for each row
execute function public.prevent_duplicate_form_contact();

commit;
