-- Memberships paid for on the website, through Stripe (docs/features/membership.md). Stripe
-- knows what each is; the functions in supabase/functions/ ask it, and keep the answer here.

-- All of it or none: `supabase db push` doesn't run a migration as one transaction itself
begin;

-- Each account's customer in Stripe, one in its sandbox (not live) and one for real. Read and
-- written only by the functions, with the secret key.
create table public.stripe_customers (
    user_id uuid not null references auth.users (id) on delete cascade,
    live boolean not null,
    customer_id text not null unique,
    created_at timestamptz not null default now(),
    primary key (user_id, live)
);

alter table public.stripe_customers enable row level security;
revoke all on public.stripe_customers from public, anon, authenticated;
grant select, insert on public.stripe_customers to service_role;

alter table public.memberships
    -- For one from the website: its subscription in Stripe
    add column subscription_id text unique,
    -- Paid for with real money, rather than in Stripe's sandbox
    add column live boolean not null default true,
    -- What Stripe says of it: trialing, active, past_due, canceled and so on
    add column status text,
    -- Whether it takes another payment when it ends, until it's cancelled
    add column renews boolean not null default false,
    -- When Stripe was asked, so an answer that's older than what's here changes nothing
    add column checked_at timestamptz,
    add constraint memberships_web_subscription
        check ((source = 'web') = (subscription_id is not null));

grant select on public.memberships to service_role;

-- What Stripe says a subscription is now, for the account it's for. Any number of times, in
-- any order: the newest answer stands.
create function public.save_subscription(
    account uuid,
    subscription text,
    is_live boolean,
    stripe_status text,
    will_renew boolean,
    started timestamptz,
    ends timestamptz,
    asked_at timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
begin
    -- An account deleted since: nothing to keep
    if not exists (select from auth.users where id = account) then
        return;
    end if;
    insert into public.memberships as kept (
        user_id, source, subscription_id, live, status, renews, starts_at, ends_at, checked_at
    )
    values (
        account, 'web', subscription, is_live, stripe_status, will_renew, started,
        -- One that ends as it starts is over, but a membership has to last some time
        greatest(ends, started + interval '1 second'), asked_at
    )
    on conflict (subscription_id) do update set
        status = excluded.status,
        renews = excluded.renews,
        starts_at = excluded.starts_at,
        ends_at = excluded.ends_at,
        checked_at = excluded.checked_at
    -- Never moved to another account
    where kept.user_id = excluded.user_id and kept.checked_at <= excluded.checked_at;
end;
$$;

revoke execute on function public.save_subscription(
    uuid, text, boolean, text, boolean, timestamptz, timestamptz, timestamptz
) from public, anon, authenticated;
grant execute on function public.save_subscription(
    uuid, text, boolean, text, boolean, timestamptz, timestamptz, timestamptz
) to service_role;

-- As before, {until}, and for one paid for on the website that's running, {paid} too: whether
-- it `renews`, and its `status` in Stripe.
create or replace function public.my_membership() returns jsonb
language sql stable set search_path = '' as $$
    with running as (
        select * from public.memberships
        where user_id = (select auth.uid()) and (ends_at is null or ends_at > now())
    )
    select case when bool_or(starts_at <= now()) then jsonb_build_object(
        'until',
        case when not bool_or(ends_at is null)
            then (extract(epoch from max(ends_at)) * 1000)::bigint
        end,
        'paid',
        (
            select jsonb_build_object(
                'until', (extract(epoch from ends_at) * 1000)::bigint,
                'renews', renews,
                'status', status
            )
            from running
            where source = 'web'
            order by renews desc, ends_at desc
            limit 1
        )
    ) end
    from running;
$$;

-- A code's free time would run while a membership that renews is paid for, and be lost, so
-- it's kept for after: `paying`, with the code left unused. Otherwise as it was.
alter function public.redeem_membership_code(text) rename to redeem_unpaid_membership_code;
revoke execute on function public.redeem_unpaid_membership_code(text)
    from public, anon, authenticated;

create function public.redeem_membership_code(typed_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    if exists (
        select from public.memberships
        where user_id = auth.uid() and renews and ends_at > now()
    ) then
        return jsonb_build_object('status', 'paying', 'membership', public.my_membership());
    end if;
    return public.redeem_unpaid_membership_code(typed_code);
end;
$$;

revoke execute on function public.redeem_membership_code(text) from public, anon;
grant execute on function public.redeem_membership_code(text) to authenticated;

-- Delete account (SYN-8), as before, but not while a membership renews: Stripe would go on
-- taking payments for an account that's gone. It's cancelled first.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is null then
        raise exception 'Not signed in';
    end if;
    if exists (
        select from public.memberships
        where user_id = auth.uid() and renews and ends_at > now()
    ) then
        raise exception 'Cancel the membership first';
    end if;
    delete from auth.users where id = auth.uid();
end;
$$;

commit;
