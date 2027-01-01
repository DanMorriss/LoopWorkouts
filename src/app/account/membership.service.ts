import { computed, inject, Service, signal } from '@angular/core';
import type { AppleMembership } from '../shared/native/app-store';
import type { AccountClient } from './account-client';
import { AppStoreService } from './app-store.service';
import { Membership, PaidMembership, toMembership } from './membership';
import { recallMembership, rememberMembership, stillRunning } from './remembered-membership';

/**
 * What came of a code (MEM-1): it's this account's now; there's no such code; someone else has
 * used it, or it's past its date; the account's free for good already, or paying, so it's left
 * unused; or the server couldn't be reached.
 */
const RESULTS = ['redeemed', 'unknown', 'used', 'expired', 'not-needed', 'paying'] as const;
export type RedeemResult = (typeof RESULTS)[number] | 'failed';

/**
 * The signed-in account's membership, as the server has it (`supabase/migrations/`), looked up
 * on each sign-in and remembered on this device for when it can't be, with the one this iPhone
 * has from Apple, signed in or not; and the codes that give one free. Starting a workout needs
 * one once StartLock's on.
 */
@Service()
export class MembershipService {
    private readonly fromApple = inject(AppStoreService).membership;
    /** The one remembered here as the app opened, until the account's is looked up. */
    private readonly recalled = recallMembership();
    /** Whose it is, by its id; null signed out. */
    private account = this.recalled?.account ?? null;
    /** The account's, as the server has it, or last had it. */
    private readonly kept = signal<Membership | null | undefined>(this.recalled?.membership);
    /**
     * The membership they have; null if the account has none; undefined with none known of:
     * signed out, or not looked up (yet, or offline) with none remembered.
     */
    readonly current = computed(() => withApple(this.kept(), this.fromApple()));

    /** Whether they've one that's running now, as far as this device knows. */
    isMember(): boolean {
        const current = this.current();
        return !!current && stillRunning(current);
    }

    private readonly _checking = signal(false);
    /** Looking up the account's. */
    readonly checking = this._checking.asReadonly();

    /** Signed in to an account (its id): looks up its membership, giving whether it could. */
    async signedIn(client: AccountClient, account: string): Promise<boolean> {
        if (account !== this.account) {
            // What's remembered is someone else's
            this.signedOut();
            this.account = account;
        }
        return this.lookUp(client);
    }

    /**
     * Looks up the signed-in account's, as it may have changed on the server. Leaves it as it
     * was if it can't, unless that's run out. Gives whether it could.
     */
    async lookUp(client: AccountClient): Promise<boolean> {
        const { account } = this;
        this._checking.set(true);
        const { data, error } = await client.rpc('my_membership').then(
            (result) => result,
            () => ({ data: null, error: true })
        );
        if (!error) {
            this.keep(account, toMembership(data));
        } else {
            // Offline, say
            this.kept.update((kept) => (kept && !stillRunning(kept) ? undefined : kept));
        }
        this._checking.set(false);
        return !error;
    }

    /** `account`'s, from the server, unless someone else has signed in, or they're out, since. */
    private keep(account: string | null, membership: Membership | null) {
        if (account === this.account) {
            this.kept.set(membership);
            rememberMembership(account && membership ? { account, membership } : null);
        }
    }

    /**
     * This iPhone has one from Apple for the signed-in account (MEM-6): has the server ask what
     * it is, so it's on their other devices too. Gives whether it did.
     */
    async boughtFromApple(client: AccountClient): Promise<boolean> {
        try {
            const { data, error } = await client.functions.invoke('billing', {
                body: { action: 'apple' },
            });
            return !error && (data as { status?: unknown } | null)?.status === 'ok';
        } catch {
            return false;
        }
    }

    /** Signed out, rather than only offline: forgets it. */
    signedOut() {
        this.account = null;
        this.kept.set(undefined);
        rememberMembership(null);
    }

    /** Uses a code for the signed-in account. */
    async redeem(client: AccountClient, code: string): Promise<RedeemResult> {
        const { account } = this;
        try {
            const { data, error } = await client.rpc('redeem_membership_code', {
                typed_code: code,
            });
            const { status, membership } = (data ?? {}) as Record<string, unknown>;
            if (error || !isRedeemResult(status)) {
                return 'failed';
            }
            this.keep(account, toMembership(membership));
            return status;
        } catch {
            return 'failed';
        }
    }
}

/** The account's membership together with this iPhone's from Apple, which it hears of first. */
function withApple(
    kept: Membership | null | undefined,
    apple: AppleMembership | null
): Membership | null | undefined {
    if (!apple) {
        return kept;
    }
    const fromApple: PaidMembership = { ...apple, by: 'apple' };
    if (!kept) {
        return { until: apple.until, paid: fromApple };
    }
    return {
        until: kept.until === null ? null : Math.max(kept.until, apple.until),
        // Of one from each, the website's if it renews, as it's the one we can cancel
        paid: kept.paid?.by === 'web' && kept.paid.renews ? kept.paid : fromApple,
    };
}

function isRedeemResult(status: unknown): status is RedeemResult {
    return (RESULTS as readonly unknown[]).includes(status);
}
