-- Memberships paid for in the iPhone app, through Apple (docs/iphone-payments.md). RevenueCat
-- knows what each is; the functions in supabase/functions/ ask it, and keep the answer here.

-- All of it or none: `supabase db push` doesn't run a migration as one transaction itself
begin;

-- One for each account, and one more for pretend purchases (TestFlight and App Review), which
-- aren't `live`: RevenueCat's asked about an account, not about each purchase
create unique index memberships_apple on public.memberships (user_id, live)
    where source = 'apple';

-- What RevenueCat says an account has from Apple now, or with no status, that it has nothing:
-- it's been moved to another account, say. Any number of times, in any order: the newest
-- answer stands.
create function public.save_apple_membership(
    account uuid,
    is_live boolean,
    asked_at timestamptz,
    apple_status text default null,
    will_renew boolean default false,
    started timestamptz default null,
    ends timestamptz default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if apple_status is null then
        update public.memberships
            set status = 'moved', renews = false, checked_at = asked_at,
                ends_at = greatest(least(ends_at, asked_at), starts_at + interval '1 second')
            where user_id = account and source = 'apple' and live = is_live
                and checked_at <= asked_at;
        return;
    end if;
    -- An account deleted since: nothing to keep
    if not exists (select from auth.users where id = account) then
        return;
    end if;
    insert into public.memberships as kept (
        user_id, source, live, status, renews, starts_at, ends_at, checked_at
    )
    values (
        account, 'apple', is_live, apple_status, will_renew, started,
        -- One that ends as it starts is over, but a membership has to last some time
        greatest(ends, started + interval '1 second'), asked_at
    )
    on conflict (user_id, live) where source = 'apple' do update set
        status = excluded.status,
        renews = excluded.renews,
        starts_at = excluded.starts_at,
        ends_at = excluded.ends_at,
        checked_at = excluded.checked_at
    where kept.checked_at <= excluded.checked_at;
end;
$$;

revoke execute on function public.save_apple_membership(
    uuid, boolean, timestamptz, text, boolean, timestamptz, timestamptz
) from public, anon, authenticated;
grant execute on function public.save_apple_membership(
    uuid, boolean, timestamptz, text, boolean, timestamptz, timestamptz
) to service_role;

-- As before, with who takes the payment, `by`: web or apple. Of one from each, the one that
-- renews, and the website's first, as it's the one we can cancel. A pretend purchase from Apple
-- gives nothing here: the iPhone it was made on has it from RevenueCat.
create or replace function public.my_membership() returns jsonb
language sql stable set search_path = '' as $$
    with running as (
        select * from public.memberships
        where user_id = (select auth.uid())
            and (ends_at is null or ends_at > now())
            and (source <> 'apple' or live)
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
                'status', status,
                'by', source
            )
            from running
            where source in ('web', 'apple')
            order by renews desc, source = 'web' desc, ends_at desc
            limit 1
        )
    ) end
    from running;
$$;

-- As before, but a pretend purchase from Apple doesn't stop a code being used
create or replace function public.redeem_membership_code(typed_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    if exists (
        select from public.memberships
        where user_id = auth.uid() and renews and ends_at > now()
            and (source <> 'apple' or live)
    ) then
        return jsonb_build_object('status', 'paying', 'membership', public.my_membership());
    end if;
    return public.redeem_unpaid_membership_code(typed_code);
end;
$$;

-- Accounts that have been deleted, for the functions to have RevenueCat delete too, then
-- taken off here
create table public.revenuecat_deletions (
    user_id uuid primary key,
    deleted_at timestamptz not null default now()
);

alter table public.revenuecat_deletions enable row level security;
revoke all on public.revenuecat_deletions from public, anon, authenticated;
grant select, delete on public.revenuecat_deletions to service_role;

-- Delete account (SYN-8), as before, but refused only while one from the website renews. Apple's
-- can't be cancelled by us, so the app says it goes on until it's cancelled with Apple.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is null then
        raise exception 'Not signed in';
    end if;
    if exists (
        select from public.memberships
        where user_id = auth.uid() and source = 'web' and renews and ends_at > now()
    ) then
        raise exception 'Cancel the membership first';
    end if;
    insert into public.revenuecat_deletions (user_id) values (auth.uid())
        on conflict do nothing;
    delete from auth.users where id = auth.uid();
end;
$$;

commit;
