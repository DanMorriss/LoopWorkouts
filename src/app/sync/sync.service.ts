import { DestroyRef, DOCUMENT, effect, inject, Service, untracked } from '@angular/core';
import { DeviceDataService } from '../shared/state/device-data.service';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AccountClient, ACCOUNT_CLIENT } from '../account/account-client';
import { ConsentService } from '../account/consent.service';
import { BackupService } from '../shared/backup/backup.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import { ExerciseStore } from '../shared/state/exercise-store.service';
import { HistoryStore } from '../shared/state/history-store.service';
import { SyncClock } from '../shared/state/sync-clock.service';
import {
    changedSince,
    CopyHere,
    emptyCopy,
    goneFrom,
    keyOf,
    keysOf,
    markOf,
    readPulled,
    recordsHere,
    withNotesHere,
    withoutNotes,
} from './sync-records';
import { LAST_SYNCED_KEY, SyncStarter } from './sync-starter.service';

/** What's been sent and fetched, for the account signed in, in localStorage. */
const STATE_KEY = 'sync';

/** A few seconds after a change, so a burst of them goes as one. */
export const CHANGE_DELAY_MS = 3000;
/** After a sync that didn't finish, before trying again. */
export const RETRY_DELAY_MS = 60_000;
/** Records fetched at a time. */
export const PULL_PAGE_SIZE = 500;
/** Records sent at a time. */
export const PUSH_BATCH_SIZE = 200;

interface SyncState {
    /** The account's user id. */
    user: string;
    /** The highest seq fetched: next time, only what's been written since is fetched. */
    seq: number;
    /** Each record's mark (`markOf()`) when it was last sent or fetched, by key. */
    seen: Record<string, string>;
    /**
     * Whether notes went with what was last sent, the account keeping them (SYN-10): once it
     * does again, they're sent again. Missing (true) in a state saved before notes needed it.
     */
    notes: boolean;
}

/**
 * Syncs this device with the account signed in (see docs/features/backup-and-sync.md, Sync):
 * fetches what's been written to the account since last time and merges it in as an import
 * does, then sends what's changed here. It syncs on signing in and opening the app, a few
 * seconds after a change, on coming back online and on coming back to the app. Signing out
 * forgets what was sent and fetched, so the next sign-in merges everything again. Started by
 * `SyncStarter`, which loads its code.
 */
@Service()
export class SyncService {
    private readonly makeClient = inject(ACCOUNT_CLIENT);
    private readonly history = inject(HistoryStore);
    private readonly exercises = inject(ExerciseStore);
    private readonly backup = inject(BackupService);
    private readonly settings = inject(SettingsStore);
    private readonly consent = inject(ConsentService);
    private readonly clock = inject(SyncClock);
    private readonly starter = inject(SyncStarter);
    private readonly status = this.starter.status;
    private readonly deviceData = inject(DeviceDataService);
    private readonly document = inject(DOCUMENT);

    /** Listening to the client for signing in and out, once it's loaded. */
    private connected: Promise<AccountClient> | null = null;
    /** For the account signed in, or null when no one is. */
    private state: SyncState | null = null;
    private running: Promise<void> | null = null;
    /** The sync to run once the one going has finished. */
    private queued: Promise<void> | null = null;
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor() {
        effect(() => {
            this.copyHere();
            untracked(() => this.soon(CHANGE_DELAY_MS));
        });
        const view = this.document.defaultView;
        const online = () => this.soon(0);
        const visible = () => {
            if (this.document.visibilityState === 'visible') {
                this.soon(0);
            }
        };
        view?.addEventListener('online', online);
        this.document.addEventListener('visibilitychange', visible);
        inject(DestroyRef).onDestroy(() => {
            // A sync still going stops at its next step
            this.state = null;
            clearTimeout(this.timer);
            view?.removeEventListener('online', online);
            this.document.removeEventListener('visibilitychange', visible);
        });
        void this.connect().catch(() => undefined);
    }

    /**
     * Syncs now, or once the sync going has finished, as it may have missed a change; settles
     * when it has.
     */
    sync(): Promise<void> {
        clearTimeout(this.timer);
        if (this.running) {
            this.queued ??= this.running.then(() => {
                this.queued = null;
                return this.sync();
            });
            return this.queued;
        }
        this.running = this.run().finally(() => (this.running = null));
        return this.running;
    }

    /**
     * Syncs, then gives whether everything here has been sent: before signing out, which
     * removes it from this device. Not while there are notes the account doesn't keep (SYN-10).
     */
    async syncAll(): Promise<boolean> {
        await this.sync();
        const state = this.state;
        return (
            state !== null &&
            changedSince(recordsHere(this.copyHere()), state.seen).length === 0 &&
            (this.consent.notesKept() || !hasNotes(this.backup.records()))
        );
    }

    private soon(delayMs: number) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.sync(), delayMs);
    }

    private connect(): Promise<AccountClient> {
        this.connected ??= this.makeClient().then(
            (client) => {
                client.auth.onAuthStateChange((event, session) => {
                    // Not from inside the client's own callback, which mustn't call it back
                    setTimeout(() => this.follow(event, session));
                });
                return client;
            },
            (error: unknown) => {
                this.connected = null;
                throw error;
            }
        );
        return this.connected;
    }

    private follow(event: AuthChangeEvent, session: Session | null) {
        if (event === 'SIGNED_OUT') {
            this.forget();
            // Not from Sign out here: the account deleted on another device, say, or the
            // sign-in not renewed. What's here is the account's, so it goes, as on signing out
            if (!this.starter.leaving) {
                void this.deviceData.clear({ leaving: 'ended' });
            }
        }
        const user = session?.user.id ?? null;
        if (user === null) {
            this.state = null;
            return;
        }
        if (this.state?.user !== user) {
            this.state = loadState(user);
            this.soon(0);
        }
    }

    /** What was sent and fetched, when this device last synced: the next sign-in starts afresh. */
    private forget() {
        this.state = null;
        localStorage.removeItem(STATE_KEY);
        localStorage.removeItem(LAST_SYNCED_KEY);
        this.status.set({ syncing: false, lastSyncedAt: null, problem: null });
    }

    private async run() {
        let client: AccountClient;
        try {
            client = await this.connect();
        } catch {
            this.failed();
            return;
        }
        const state = this.state;
        if (state === null) {
            return;
        }
        this.status.update((status) => ({ ...status, syncing: true }));
        try {
            // What's pulled is linked to the built-in exercises by name, so they're needed too
            await Promise.all([this.history.ready, this.exercises.load()]);
            const tooNew = await this.pull(client, state);
            await this.push(client, state);
            if (state !== this.state) {
                return;
            }
            const lastSyncedAt = Date.now();
            localStorage.setItem(LAST_SYNCED_KEY, String(lastSyncedAt));
            this.status.set({ syncing: false, lastSyncedAt, problem: tooNew ? 'update' : null });
        } catch {
            if (state === this.state) {
                this.failed();
            }
        } finally {
            if (state === this.state) {
                saveState(state);
            }
        }
    }

    private failed() {
        const offline = this.document.defaultView?.navigator.onLine === false;
        this.status.update((status) => ({
            ...status,
            syncing: false,
            problem: offline ? 'offline' : 'failed',
        }));
        // Coming back online syncs straight away
        this.soon(RETRY_DELAY_MS);
    }

    /**
     * Fetches what's been written to the account since `state.seq` and merges it in. Gives
     * whether some of it was written by a newer version of the app: that's fetched again
     * next time, until the app's updated. If deletions this device hadn't fetched have been
     * pruned from the account (it's fetched only up to a seq below `pruned_through`), it
     * fetches everything instead, and then removes what it had synced before that isn't there
     * any more (`forgetGone()`).
     */
    private async pull(client: AccountClient, state: SyncState): Promise<boolean> {
        let tooNewAt: number | null = null;
        let after = state.seq;
        // Everything's fetched from the start, so what isn't fetched isn't there
        let everything = after === 0;
        const onServer = new Set<string>();
        for (;;) {
            const sentAt = Date.now();
            const { data, error } = await client.rpc('pull_records', {
                after,
                page_size: PULL_PAGE_SIZE,
            });
            if (error) {
                throw error;
            }
            const page = readPage(data);
            this.clock.heard(page.now, sentAt, Date.now());
            if (state !== this.state) {
                return false;
            }
            if (!everything && after < page.prunedThrough) {
                everything = true;
                after = 0;
                tooNewAt = null;
                continue;
            }
            if (everything) {
                keysOf(page.records).forEach((key) => onServer.add(key));
            }
            const pulled = readPulled(page.records);
            // Notes the account doesn't keep come back without them: the device's stay
            if (!this.consent.notesKept()) {
                pulled.copy.history = withNotesHere(pulled.copy.history, this.history.entries());
            }
            this.backup.merge(pulled.copy);
            // A record that's here as fetched needn't go back; one changed here since, that
            // won the merge, is sent
            const here = new Map(
                recordsHere(this.copyHere()).map((record) => [keyOf(record), markOf(record)])
            );
            for (const record of pulled.read) {
                if (here.get(keyOf(record)) === markOf(record)) {
                    state.seen[keyOf(record)] = markOf(record);
                }
            }
            if (pulled.tooNewAt !== null) {
                tooNewAt = Math.min(tooNewAt ?? Infinity, pulled.tooNewAt);
            }
            after = pulled.lastSeq ?? after;
            // Fetched everything there is, so it's past what was pruned
            if (everything && page.records.length < PULL_PAGE_SIZE) {
                after = Math.max(after, page.prunedThrough);
            }
            state.seq = tooNewAt === null ? after : Math.min(after, tooNewAt - 1);
            if (page.records.length < PULL_PAGE_SIZE) {
                if (everything) {
                    this.forgetGone(state, onServer);
                }
                return tooNewAt !== null;
            }
        }
    }

    /**
     * After fetching everything, removes what was synced before and hasn't changed here since,
     * but isn't on the server: it was deleted on another device, and the deletion pruned. What
     * was changed here since is sent instead. Each removal leaves a deletion here, already
     * synced, and what's in neither place is forgotten from `seen`.
     */
    private forgetGone(state: SyncState, onServer: ReadonlySet<string>) {
        const gone = goneFrom(onServer, recordsHere(this.copyHere()), state.seen);
        if (gone.length > 0) {
            this.backup.merge({ ...emptyCopy(), deleted: gone });
        }
        const here = new Map(
            recordsHere(this.copyHere()).map((record) => [keyOf(record), markOf(record)])
        );
        for (const deletion of gone) {
            const key = keyOf(deletion);
            state.seen[key] = here.get(key) ?? state.seen[key];
        }
        for (const key of Object.keys(state.seen)) {
            if (!onServer.has(key) && !here.has(key)) {
                delete state.seen[key];
            }
        }
    }

    /**
     * Sends what's changed here since it was last sent or fetched. Notes go only once the
     * account's answer on keeping them is known (SYN-10); and once it keeps them, having not,
     * they're all sent again.
     */
    private async push(client: AccountClient, state: SyncState) {
        if (this.consent.given() === undefined) {
            await this.consent.checkNotes(client);
            if (this.consent.given() === undefined) {
                throw new Error('Not known whether the account keeps notes');
            }
        }
        const notes = this.consent.notesKept();
        if (notes && !state.notes) {
            this.history.redateNoted();
            for (const key of Object.keys(state.seen)) {
                if (key.startsWith('exercise-note:')) {
                    delete state.seen[key];
                }
            }
        }
        state.notes = notes;
        const changed = changedSince(recordsHere(this.copyHere()), state.seen);
        for (let i = 0; i < changed.length && state === this.state; i += PUSH_BATCH_SIZE) {
            const batch = changed.slice(i, i + PUSH_BATCH_SIZE);
            const sentAt = Date.now();
            const { data, error } = await client.rpc('push_records', { changes: batch });
            if (error) {
                throw error;
            }
            const now = Number(data);
            if (Number.isSafeInteger(now)) {
                this.clock.heard(now, sentAt, Date.now());
            }
            for (const record of batch) {
                state.seen[keyOf(record)] = markOf(record);
            }
        }
    }

    /** What syncs from here: notes only while the account keeps them (SYN-10). */
    private copyHere(): CopyHere {
        const copy: CopyHere = {
            ...this.backup.records(),
            profile: this.settings.profile(),
            bodyWeight: this.keptBodyWeight(),
        };
        return this.consent.notesKept() ? copy : withoutNotes(copy);
    }

    /** The body weight, to keep with the account only with its consent (CAL-6). */
    private keptBodyWeight() {
        return this.consent.weightGiven() ? this.settings.bodyWeightRecord() : null;
    }
}

/** Whether there are notes here: on exercises, or on workouts in the history. */
function hasNotes({ exerciseNotes, history }: Pick<CopyHere, 'exerciseNotes' | 'history'>) {
    return exerciseNotes.length > 0 || history.some((entry) => entry.note !== undefined);
}

/** A page of `pull_records()`. */
function readPage(data: unknown): { now: number; records: unknown[]; prunedThrough: number } {
    const page = (data ?? {}) as Record<string, unknown>;
    if (!Number.isSafeInteger(page['now']) || !Array.isArray(page['records'])) {
        throw new Error('Not a page of records');
    }
    return {
        now: page['now'] as number,
        records: page['records'],
        prunedThrough: Number.isSafeInteger(page['pruned_through'])
            ? (page['pruned_through'] as number)
            : 0,
    };
}

function loadState(user: string): SyncState {
    try {
        const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null') as Partial<SyncState>;
        if (
            saved?.user === user &&
            Number.isSafeInteger(saved.seq) &&
            typeof saved.seen === 'object' &&
            saved.seen !== null
        ) {
            return { user, seq: saved.seq!, seen: saved.seen, notes: saved.notes !== false };
        }
    } catch {
        // Unreadable: start afresh
    }
    return { user, seq: 0, seen: {}, notes: false };
}

function saveState(state: SyncState) {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
}
