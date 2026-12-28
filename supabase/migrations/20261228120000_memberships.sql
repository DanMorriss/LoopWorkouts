-- Memberships, and the codes that give them free (docs/features/membership.md). Nothing is
-- locked without one yet: this is what paying, on the web and in the apps, will add to.

-- All of it or none: `supabase db push` doesn't run a migration as one transaction itself
begin;

-- Codes that each give one account a free membership, once: made by create_membership_codes()
-- and used by redeem_membership_code(), below. No app can read them.
create table public.membership_codes (
    -- 12 letters and digits, without the dashes it's shown with
    code text primary key check (code ~ '^[0-9A-HJKMNP-TV-Z]{12}$'),
    -- Who it's for, or what, so it's known which are used, e.g. 'Creators, January'
    label text not null check (label <> ''),
    -- How long it's free for; null for good
    months integer check (months between 1 and 120),
    created_at timestamptz not null default now(),
    -- When it can no longer be used, if it hasn't been; null for never
    redeem_by timestamptz,
    redeemed_at timestamptz,
    -- Null again once that account's deleted, though the code stays used
    redeemed_by uuid references auth.users (id) on delete set null
);

create index membership_codes_redeemed_by on public.membership_codes (redeemed_by);

alter table public.membership_codes enable row level security;
-- Not left to row-level security alone, as Supabase may grant new tables to the app by itself
revoke all on public.membership_codes from public, anon, authenticated;

-- What each account has been given or has paid for: an account is a member while any of its
-- memberships runs. Written only by the functions here; deleted with the account.
create table public.memberships (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    -- Where it came from: a code, having signed in during the beta, or who took the payment
    source text not null check (source in ('code', 'beta', 'web', 'apple', 'google')),
    -- The code, for one from a code
    code text unique references public.membership_codes (code),
    created_at timestamptz not null default now(),
    starts_at timestamptz not null default now(),
    -- Null for good
    ends_at timestamptz check (ends_at > starts_at),
    check ((source = 'code') = (code is not null))
);

create index memberships_user on public.memberships (user_id);

alter table public.memberships enable row level security;
revoke all on public.memberships from public, anon, authenticated;

create policy "Read own memberships" on public.memberships
    for select to authenticated
    using ((select auth.uid()) = user_id);

-- my_membership() reads it as the account
grant select on public.memberships to authenticated;

-- The signed-in account's membership, as {until}, when it ends in ms since the epoch, or null
-- for good; or null if it isn't a member now. Of several, back to back or at once, the last to
-- end.
create function public.my_membership() returns jsonb
language sql stable set search_path = '' as $$
    select case when bool_or(starts_at <= now()) then jsonb_build_object(
        'until',
        case when not bool_or(ends_at is null)
            then (extract(epoch from max(ends_at)) * 1000)::bigint
        end
    ) end
    from public.memberships
    where user_id = (select auth.uid()) and (ends_at is null or ends_at > now());
$$;

revoke execute on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- Uses a code, typed any way (dashes, spaces, small letters, an O for a 0), for the signed-in
-- account. Gives {status, membership}, the membership being as my_membership() gives it after:
--   redeemed: it's the account's now, or was already, as when an answer never arrived and
--     it's sent again
--   unknown, used or expired: no such code, someone else has used it, or it's past its date
--   not-needed: the account's free for good already, so the code's left for someone else
-- A free time starts once what the account already has ends, so none of it's lost. A code has
-- 60 random bits, too many to guess, so tries aren't counted.
create function public.redeem_membership_code(typed_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := auth.uid();
    found_code public.membership_codes;
    outcome text;
    begins timestamptz;
begin
    if me is null then
        raise exception 'Not signed in';
    end if;
    -- One at a time for an account, so two codes at once don't start at the same time
    perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
    -- And for a code, so only one account gets it
    select * into found_code
        from public.membership_codes
        where code = translate(
            regexp_replace(upper(left(typed_code, 100)), '[^0-9A-Z]', '', 'g'), 'OIL', '011'
        )
        for update;
    if found_code.code is null then
        outcome := 'unknown';
    elsif found_code.redeemed_by = me then
        outcome := 'redeemed';
    elsif found_code.redeemed_at is not null then
        outcome := 'used';
    elsif found_code.redeem_by <= now() then
        outcome := 'expired';
    elsif exists (
        select from public.memberships where user_id = me and ends_at is null
    ) then
        outcome := 'not-needed';
    else
        select greatest(now(), max(ends_at)) into begins
            from public.memberships where user_id = me;
        -- One that's for good starts now, whatever else there is
        if found_code.months is null then
            begins := now();
        end if;
        insert into public.memberships (user_id, source, code, starts_at, ends_at)
        values (
            me, 'code', found_code.code, begins, begins + make_interval(months => found_code.months)
        );
        update public.membership_codes
            set redeemed_at = now(), redeemed_by = me
            where code = found_code.code;
        outcome := 'redeemed';
    end if;
    return jsonb_build_object('status', outcome, 'membership', public.my_membership());
end;
$$;

revoke execute on function public.redeem_membership_code(text) from public, anon;
grant execute on function public.redeem_membership_code(text) to authenticated;

-- Makes codes, for Dan to run in Supabase's SQL editor; no app can. Gives them as they're
-- shown, e.g. K7QM-2XVD-9RTA:
--   select * from create_membership_codes(5, 'Creators, January', 12);  -- a free year each
--   select * from create_membership_codes(1, 'Sam', null);              -- free for good
--   select * from create_membership_codes(5, 'Creators, January', 12, '2027-03-31');
create function public.create_membership_codes(
    how_many integer,
    label text,
    months integer,
    redeem_by timestamptz default null
)
returns table (code text)
language plpgsql set search_path = '' as $$
declare
    -- No I, L, O or U, which are easily misread: 32, so each takes 5 bits of a random byte
    letters constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    random_bytes bytea;
    made text;
begin
    if how_many is null or how_many not between 1 and 500 then
        raise exception 'Make 1 to 500 codes at a time';
    end if;
    for i in 1..how_many loop
        -- Postgres's own strong randomness; bytes 6 to 8 are left out, as parts of them are
        -- the same in every UUID
        random_bytes := uuid_send(gen_random_uuid());
        select string_agg(
            substr(letters, (get_byte(random_bytes, place) & 31) + 1, 1), '' order by place
        )
            into made
            from unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14]) as place;
        insert into public.membership_codes (code, label, months, redeem_by)
        values (
            made,
            create_membership_codes.label,
            create_membership_codes.months,
            create_membership_codes.redeem_by
        );
        code := substr(made, 1, 4) || '-' || substr(made, 5, 4) || '-' || substr(made, 9, 4);
        return next;
    end loop;
end;
$$;

revoke execute on function public.create_membership_codes(integer, text, integer, timestamptz)
    from public, anon, authenticated;

commit;
