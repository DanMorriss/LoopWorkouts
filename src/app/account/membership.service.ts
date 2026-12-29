import { computed, inject, Service, signal } from '@angular/core';
import type { AppleMembership } from '../shared/native/app-store';
import type { AccountClient } from './account-client';
import { AppStoreService } from './app-store.service';

/** A membership, while it runs (MEM-2). */
export interface Membership {
    /** When it ends, in ms since the epoch; null for free for good. */
    until: number | null;
    /** One that's paid for: on the website, through Stripe (MEM-4), or through Apple (MEM-6). */
    paid?: PaidMembership;
}

export interface PaidMembership {
    /** When it's next paid for, or ends if it doesn't renew, in ms since the epoch. */
    until: number;
    /** Whether it's paid for again then; not once it's cancelled. */
    renews: boolean;
    /** `trialing` in its free trial, `past_due` with a payment failed, or `active`. */
    status: string;
    /** Who takes the payment, so who can cancel it. */
    by: 'web' | 'apple';
}

/**
 * What came of a code (MEM-1): it's this account's now; there's no such code; someone else has
 * used it, or it's past its date; the account's free for good already, or paying, so it's left
 * unused; or the server couldn't be reached.
 */
const RESULTS = ['redeemed', 'unknown', 'used', 'expired', 'not-needed', 'paying'] as const;
export type RedeemResult = (typeof RESULTS)[number] | 'failed';

/**
 * The signed-in account's membership, as the server has it (`supabase/migrations/`), looked up
 * on each sign-in, with the one this iPhone has from Apple, signed in or not; and the codes that
 * give one free. Nothing in the app needs one yet.
 */
@Service()
export class MembershipService {
    private readonly fromApple = inject(AppStoreService).membership;
    /** The account's, as the server has it. */
    private readonly kept = signal<Membership | null | undefined>(undefined);
    /**
     * The membership they have; null if the account has none; undefined with none known of:
     * signed out, not yet looked up, or the server couldn't be reached.
     */
    readonly current = computed(() => withApple(this.kept(), this.fromApple()));

    private readonly _checking = signal(false);
    /** Looking up the account's. */
    readonly checking = this._checking.asReadonly();

    /** Signed in, or changed on the server: looks up the account's. Leaves it as it was if it can't. */
    async signedIn(client: AccountClient) {
        this._checking.set(true);
        try {
            const { data, error } = await client.rpc('my_membership');
            if (!error) {
                this.kept.set(toMembership(data));
            }
        } catch {
            // Offline, say
        }
        this._checking.set(false);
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

    signedOut() {
        this.kept.set(undefined);
    }

    /** Uses a code for the signed-in account. */
    async redeem(client: AccountClient, code: string): Promise<RedeemResult> {
        try {
            const { data, error } = await client.rpc('redeem_membership_code', {
                typed_code: code,
            });
            const { status, membership } = (data ?? {}) as Record<string, unknown>;
            if (error || !isRedeemResult(status)) {
                return 'failed';
            }
            this.kept.set(toMembership(membership));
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

/** The server's `{until}`, or null for anything else (not a member). */
function toMembership(data: unknown): Membership | null {
    if (typeof data !== 'object' || data === null) {
        return null;
    }
    const { until, paid } = data as Record<string, unknown>;
    if (until !== null && typeof until !== 'number') {
        return null;
    }
    // Before the server said who, there was only the website
    return isPaid(paid) ? { until, paid: { ...paid, by: paid.by ?? 'web' } } : { until };
}

function isPaid(paid: unknown): paid is Omit<PaidMembership, 'by'> & Partial<PaidMembership> {
    const { until, renews, status } = (paid ?? {}) as Record<string, unknown>;
    return typeof until === 'number' && typeof renews === 'boolean' && typeof status === 'string';
}
