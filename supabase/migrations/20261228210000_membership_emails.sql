-- The emails about a membership paid for on the website, which UK law asks for
-- (docs/payments.md): which have been sent, and asking every six hours for the ones that are
-- due. supabase/functions/ works them out and sends them.

-- All of it or none: `supabase db push` doesn't run a migration as one transaction itself
begin;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Each email sent, so it's sent once, and can be shown to have been. Deleted with the account.
create table public.membership_emails (
    subscription_id text not null,
    -- Which it is, and for which payment, e.g. reminder:1799079732
    key text not null,
    user_id uuid not null references auth.users (id) on delete cascade,
    subject text not null,
    body text not null,
    resend_id text,
    sent_at timestamptz not null default now(),
    primary key (subscription_id, key)
);

create index membership_emails_user on public.membership_emails (user_id);

alter table public.membership_emails enable row level security;
revoke all on public.membership_emails from public, anon, authenticated;
grant select, insert, update on public.membership_emails to service_role;

-- What the database proves itself with to the function, made here so nobody has to know it
select vault.create_secret(
    replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    'membership_emails_key',
    'Sent with each request for membership-emails'
);

create function public.is_membership_emails_key(given text) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select from vault.decrypted_secrets
        where name = 'membership_emails_key' and decrypted_secret = given
    );
$$;

revoke execute on function public.is_membership_emails_key(text)
    from public, anon, authenticated;
grant execute on function public.is_membership_emails_key(text) to service_role;

-- The address is the project's, as in src/app/account/account-client.ts
select cron.schedule(
    'membership-emails',
    '17 */6 * * *',
    $$
    select net.http_post(
        url := 'https://cpgacyzlfyskifzhkotu.supabase.co/functions/v1/membership-emails',
        headers := jsonb_build_object(
            'content-type', 'application/json',
            'x-membership-emails-key', (
                select decrypted_secret from vault.decrypted_secrets
                where name = 'membership_emails_key'
            )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
    );
    $$
);

commit;
