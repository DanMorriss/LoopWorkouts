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

/** The server's `{until, paid}`, or null for anything else (not a member). */
export function toMembership(data: unknown): Membership | null {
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
