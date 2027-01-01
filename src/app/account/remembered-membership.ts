import { Membership, toMembership } from './membership';

/** Where the account's membership is kept on this device, for when the server can't be asked. */
const MEMBERSHIP_KEY = 'membership';

/**
 * How long one that renews still counts after the day it was due to, while the server can't be
 * asked whether it did. One that doesn't renew ends on its day.
 */
const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

/** An account's membership (the account by its id), as the server last had it. */
interface RememberedMembership {
    account: string;
    membership: Membership;
}

/** Whether it's still running, as far as can be told without the server. */
export function stillRunning({ until, paid }: Membership, now = Date.now()): boolean {
    return until === null || now < until + (paid?.renews ? GRACE_MS : 0);
}

/** The one kept on this device, if it's still running. */
export function recallMembership(): RememberedMembership | null {
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(MEMBERSHIP_KEY) ?? 'null');
        const { account, membership: data } = (kept ?? {}) as Record<string, unknown>;
        const membership = toMembership(data);
        return typeof account === 'string' && membership && stillRunning(membership)
            ? { account, membership }
            : null;
    } catch {
        // Storage blocked, or not one of ours
        return null;
    }
}

/** Keeps it on this device, in place of any before; null for none. */
export function rememberMembership(remembered: RememberedMembership | null) {
    try {
        if (remembered) {
            localStorage.setItem(MEMBERSHIP_KEY, JSON.stringify(remembered));
        } else {
            localStorage.removeItem(MEMBERSHIP_KEY);
        }
    } catch {
        // Storage blocked or full: it's looked up again next time the app opens
    }
}
