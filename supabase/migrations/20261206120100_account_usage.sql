-- What each account stores, kept as a running total rather than counted on every push, and
-- old deletions pruned, so they don't count against an account for good.

-- All of it or none: `supabase db push` doesn't run a migration as one transaction itself, and
-- the lock below needs one
begin;

-- Nothing writes records while this runs, so the totals below start right
lock table public.records in share row exclusive mode;

-- Each account's records and their size (their data as JSON text, a deletion's being 0), kept
-- up to date by the triggers below; and the highest seq of the deletions pruned from it, so
-- a device that hadn't fetched them yet knows to fetch everything again. Read by the account
-- only through pull_records() and written only by the triggers and push_records(); deleted
-- with the account.
create table if not exists public.account_usage (
    user_id uuid primary key references auth.users (id) on delete cascade,
    record_count bigint not null default 0,
    total_bytes bigint not null default 0,
    pruned_through_seq bigint not null default 0
);

alter table public.account_usage enable row level security;

drop policy if exists "Read own usage" on public.account_usage;
create policy "Read own usage" on public.account_usage
    for select to authenticated
    using ((select auth.uid()) = user_id);

-- pull_records() reads it as the account, so without this every fetch would fail where Supabase
-- doesn't grant new tables by itself
grant select on public.account_usage to authenticated;

-- Records written: an account's first adds its row. A transition table can only be on a
-- trigger for one event, so there are three
create or replace function public.account_usage_inserted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    insert into public.account_usage as u (user_id, record_count, total_bytes)
    select user_id, count(*), coalesce(sum(octet_length(data::text)), 0)
    from new_rows
    group by user_id
    on conflict (user_id) do update
        set record_count = u.record_count + excluded.record_count,
            total_bytes = u.total_bytes + excluded.total_bytes;
    return null;
end;
$$;

create or replace function public.account_usage_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    update public.account_usage as u
        set total_bytes = u.total_bytes + change.bytes
        from (
            select user_id, sum(bytes) as bytes
            from (
                select user_id, coalesce(octet_length(data::text), 0) as bytes from new_rows
                union all
                select user_id, -coalesce(octet_length(data::text), 0) from old_rows
            ) as rows
            group by user_id
        ) as change
        where u.user_id = change.user_id;
    return null;
end;
$$;

-- Only updates: when the account itself is deleted, its row may have gone first
create or replace function public.account_usage_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    update public.account_usage as u
        set record_count = u.record_count - change.records,
            total_bytes = u.total_bytes - change.bytes
        from (
            select user_id, count(*) as records,
                coalesce(sum(octet_length(data::text)), 0) as bytes
            from old_rows
            group by user_id
        ) as change
        where u.user_id = change.user_id;
    return null;
end;
$$;

revoke execute on function public.account_usage_inserted() from public, anon, authenticated;
revoke execute on function public.account_usage_updated() from public, anon, authenticated;
revoke execute on function public.account_usage_deleted() from public, anon, authenticated;

drop trigger if exists account_usage_inserted on public.records;
create trigger account_usage_inserted after insert on public.records
    referencing new table as new_rows
    for each statement execute function public.account_usage_inserted();

drop trigger if exists account_usage_updated on public.records;
create trigger account_usage_updated after update on public.records
    referencing old table as old_rows new table as new_rows
    for each statement execute function public.account_usage_updated();

drop trigger if exists account_usage_deleted on public.records;
create trigger account_usage_deleted after delete on public.records
    referencing old table as old_rows
    for each statement execute function public.account_usage_deleted();

-- The totals so far
insert into public.account_usage as u (user_id, record_count, total_bytes)
select user_id, count(*), coalesce(sum(octet_length(data::text)), 0)
from public.records
group by user_id
on conflict (user_id) do update
    set record_count = excluded.record_count, total_bytes = excluded.total_bytes;

-- For finding an account's old deletions
create index if not exists records_user_deleted on public.records (user_id, deleted_at)
    where deleted_at is not null;

-- Sync sends changes: a list of {kind, id, updated_at, deleted_at, data, version}, a deletion
-- having deleted_at (and updated_at the same). Each is kept only if it's newer than the copy
-- here, a deletion winning a tie, as the app merges. A date more than a minute ahead of the
-- server's clock (a device's clock running fast) is taken as now. Gives the server's time,
-- so the device can date its changes by it.
--
-- Limits, so one account can't fill the database (anyone can make one): at most 500 changes
-- a call (the app sends 200), an id of at most 200 characters, a record of at most 64 kB, and
-- an account of at most 20,000 records and 20 MB (of JSON, as account_usage counts it). Over any
-- of them, nothing is written and it says why; far above what anyone's workouts need.
--
-- First, the account's deletions older than 90 days go, so they don't count against it for
-- good; a device that hadn't fetched them yet fetches everything again instead
-- (pull_records(), below).
--
-- Notes may mention health, so without the account's consent to keeping them (SYN-10, in
-- public.consents) an exercise's note isn't kept and a history entry is kept without
-- its note.
create or replace function public.push_records(changes jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := auth.uid();
    server_now bigint := public.now_ms();
    notes_kept boolean;
    usage public.account_usage;
begin
    if me is null then
        raise exception 'Not signed in';
    end if;
    if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 500 then
        raise exception 'Too many changes at once';
    end if;
    if exists (
        select from jsonb_array_elements(changes) as c
        where length(c ->> 'id') > 200 or pg_column_size(c -> 'data') > 65536
    ) then
        raise exception 'Record too large';
    end if;
    -- One write at a time for each account, so its rows' seq goes up in the order they're
    -- written, and a device that's fetched up to a seq can't miss one below it
    perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
    with pruned as (
        delete from public.records
        where user_id = me
            and deleted_at is not null
            and deleted_at < server_now - 90::bigint * 24 * 60 * 60 * 1000
        returning seq
    )
    update public.account_usage
        set pruned_through_seq = greatest(pruned_through_seq, (select max(seq) from pruned))
        where user_id = me and exists (select from pruned);
    notes_kept := exists (select from public.consents n where n.user_id = me);
    insert into public.records as r (user_id, kind, id, updated_at, deleted_at, data, version)
    select distinct on (c.kind, c.id)
        me,
        c.kind,
        c.id,
        case when c.updated_at > server_now + 60000 then server_now else c.updated_at end,
        case when c.deleted_at > server_now + 60000 then server_now else c.deleted_at end,
        case
            when c.deleted_at is not null then null
            when c.kind = 'history' and not notes_kept then c.data - 'note'
            else c.data
        end,
        coalesce(c.version, 7)
    from jsonb_to_recordset(changes) as c(
        kind text, id text, updated_at bigint, deleted_at bigint, data jsonb, version integer
    )
    where c.kind in ('workout', 'history', 'exercise', 'exercise-note', 'hidden-exercise', 'ready-made-favourite', 'ready-made-change', 'library-order', 'plan', 'profile', 'body-weight')
        -- Body weight is health data: kept only while the account consents to it (CAL-6)
        and (c.kind <> 'body-weight'
            or exists (select from public.body_weight_consents w where w.user_id = me))
        -- So are notes (SYN-10): a deletion of one is still kept
        and (c.kind <> 'exercise-note' or c.deleted_at is not null or notes_kept)
        and c.id <> ''
        and c.updated_at > 0
        and (c.deleted_at is not null or c.data is not null)
    order by c.kind, c.id, c.updated_at desc
    on conflict (user_id, kind, id) do update
        set updated_at = excluded.updated_at,
            deleted_at = excluded.deleted_at,
            data = excluded.data,
            version = excluded.version
        where excluded.updated_at > r.updated_at
            or (excluded.updated_at = r.updated_at
                and excluded.deleted_at is not null and r.deleted_at is null);
    -- Kept up to date by the triggers above, so there's no counting the account's records.
    -- Raising undoes the write above
    select * into usage from public.account_usage where user_id = me;
    if usage.record_count > 20000 or usage.total_bytes > 20 * 1024 * 1024 then
        raise exception 'Account storage full';
    end if;
    return server_now;
end;
$$;

revoke execute on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;

-- Sync fetches changes: the account's records written since seq `after`, oldest first, up to
-- `page_size` of them, with the server's time, and `pruned_through`, the highest seq of the
-- deletions pruned from the account (push_records(), above), or 0. A device that's fetched
-- only up to a seq below it has missed some: it fetches everything from 0 instead, takes what
-- it had fetched before and isn't there any more as deleted, and goes on from
-- `pruned_through` if it's fetched no further.
create or replace function public.pull_records(after bigint, page_size integer default 500)
returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'now', public.now_ms(),
        'pruned_through', coalesce((
            select pruned_through_seq
            from public.account_usage
            where user_id = (select auth.uid())
        ), 0),
        'records', coalesce(jsonb_agg(to_jsonb(page) order by page.seq), '[]'::jsonb)
    )
    from (
        select kind, id, updated_at, deleted_at, data, version, seq
        from public.records
        where user_id = (select auth.uid()) and seq > after
        order by seq
        limit least(greatest(page_size, 1), 1000)
    ) as page;
$$;

revoke execute on function public.pull_records(bigint, integer) from public, anon;
grant execute on function public.pull_records(bigint, integer) to authenticated;

commit;
