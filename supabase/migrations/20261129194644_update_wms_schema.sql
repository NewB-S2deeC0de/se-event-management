alter table public.users
    drop constraint users_student_code_required;

alter table public.workshops
    alter column organizing_unit drop not null,
    add column speaker text constraint workshops_speaker_length
        check (char_length(btrim(speaker)) between 1 and 200),
    add column category text constraint workshops_category_length
        check (char_length(btrim(category)) between 1 and 100),
    add column banner_path text;

update public.workshops
set category = 'General'
where category is null;

alter table public.workshops
    alter column category set not null;

alter table public.registrations
    add column idempotency_key uuid,
    add column confirmed_at timestamptz,
    add column cancelled_at timestamptz,
    add column cancellation_reason text constraint registrations_cancellation_reason_values
        check (cancellation_reason in ('student_cancelled', 'workshop_cancelled')),
    add constraint registrations_idempotency_key unique (user_id, workshop_id, idempotency_key);

update public.registrations
set confirmed_at = created_at
where status = 'confirmed' and created_at = updated_at;

grant insert (speaker, category, banner_path), update (speaker, category, banner_path)
    on public.workshops to service_role;
