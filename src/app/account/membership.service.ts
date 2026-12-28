import { Service, signal } from '@angular/core';
import type { AccountClient } from './account-client';

/** An account's membership, while it runs (MEM-2). */
export interface Membership {
    /** When it ends, in ms since the epoch; null for free for good. */
    until: number | null;
}

/**
 * What came of a code (MEM-1): it's this account's now; there's no such code; someone else has
 * used it, or it's past its date; the account's free for good already, so it's left unused; or
 * the server couldn't be reached.
 */
export type RedeemResult = 'redeemed' | 'unknown' | 'used' | 'expired' | 'not-needed' | 'failed';

const RESULTS: readonly unknown[] = ['redeemed', 'unknown', 'used', 'expired', 'not-needed'];

/**
 * The signed-in account's membership, as the server has it (`supabase/migrations/`), looked up
 * on each sign-in, and the codes that give one free. Nothing in the app needs one yet.
 */
@Service()
export class MembershipService {
    private readonly _current = signal<Membership | null | undefined>(undefined);
    /**
     * The account's membership; null if it has none; undefined while signed out, not yet
     * looked up, or if the server couldn't be reached.
     */
    readonly current = this._current.asReadonly();

    /** Signed in: looks up the account's. Leaves it unknown if it can't. */
    async signedIn(client: AccountClient) {
        try {
            const { data, error } = await client.rpc('my_membership');
            if (!error) {
                this._current.set(toMembership(data));
            }
        } catch {
            // Offline, say
        }
    }

    signedOut() {
        this._current.set(undefined);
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
            this._current.set(toMembership(membership));
            return status;
        } catch {
            return 'failed';
        }
    }
}

function isRedeemResult(status: unknown): status is RedeemResult {
    return RESULTS.includes(status);
}

/** The server's `{until}`, or null for anything else (not a member). */
function toMembership(data: unknown): Membership | null {
    if (typeof data !== 'object' || data === null) {
        return null;
    }
    const { until } = data as Record<string, unknown>;
    return until === null || typeof until === 'number' ? { until } : null;
}
