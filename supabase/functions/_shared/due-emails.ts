import type Stripe from 'stripe';
import { isRunning, renews } from './subscription.ts';

/** An email about a membership, before it's written (email-words.ts). */
export type DueEmail =
    | { kind: 'joined' }
    | { kind: 'reminder'; early: boolean; renewal: Renewal }
    | { kind: 'cooling-off'; renewal: Renewal; until: Date }
    | { kind: 'cancelled'; ends: Date }
    | { kind: 'kept'; renewal: Renewal };

/** A payment that's coming, or has just come round. */
export interface Renewal {
    on: Date;
    /** The first after a free trial, so nothing's been paid before it. */
    first: boolean;
}

/** One to send, with a key that's the same each time it's worked out, so it's sent once. */
export interface KeyedEmail {
    key: string;
    email: DueEmail;
}

/**
 * How many days before a payment a reminder's sent, at the most (docs/payments.md). A yearly
 * membership has an early one as well. The page to join says these days too, as the law asks
 * (`plan-terms.ts` in the app): change both.
 */
export const REMINDER_DAYS = {
    first: { early: 5, late: 3 },
    later: { early: 28, late: 7 },
} as const;

/** How long after paying someone can change their mind. */
export const COOLING_OFF_DAYS = 14;

/** What's been missed for longer than this is left, rather than sent far too late. */
const LATEST_DAYS = 7;

const DAY = 86_400;
const MONTH = 30.44 * DAY;

/** The subscription's one price, and what's paid each time. */
export function planOf(subscription: Stripe.Subscription) {
    const item = subscription.items.data[0];
    return {
        yearly: item.price.recurring?.interval === 'year',
        amount: (item.price.unit_amount ?? 0) * (item.quantity ?? 1),
        currency: item.price.currency,
        starts: item.current_period_start,
        ends: item.current_period_end,
    };
}

/**
 * The emails a subscription should have had by now, or have now, given the keys of those it's
 * had: some of these may be among them. UK law asks for each but the one for keeping it (Digital Markets, Competition and Consumers Act 2024, sections 257 to
 * 266): what was agreed to, reminders before payments, the right to change your mind after
 * some of them, and that it's cancelled.
 */
export function dueEmails(
    subscription: Stripe.Subscription,
    at: Date,
    sent: string[]
): KeyedEmail[] {
    const now = at.getTime() / 1000;
    const { yearly, starts, ends } = planOf(subscription);
    const { start_date: joined, trial_end: trialEnd, canceled_at: cancelledAt } = subscription;
    // Payments are counted from the first: when the trial ends, or on joining without one
    const firstPayment = trialEnd ?? joined;
    const due: KeyedEmail[] = [];

    if (isRunning(subscription) && now < joined + LATEST_DAYS * DAY) {
        due.push({ key: 'joined', email: { kind: 'joined' } });
    }

    if (renews(subscription) && subscription.status !== 'past_due') {
        const first = subscription.status === 'trialing';
        // Every sixth payment of a monthly one, counting from the last that had a reminder
        const months = Math.round((ends - firstPayment) / MONTH);
        const { early, late } = first ? REMINDER_DAYS.first : REMINDER_DAYS.later;
        const renewal = { on: date(ends), first };
        // The last they heard was that they won't be charged again, and now they will be
        const cancelled = lastCancelled(sent);
        if (cancelled !== null) {
            due.push({ key: `kept:${cancelled}`, email: { kind: 'kept', renewal } });
        }
        if (months % 6 === 0 && now < ends) {
            if (now >= ends - late * DAY) {
                due.push({
                    key: `reminder:${ends}`,
                    email: { kind: 'reminder', early: false, renewal },
                });
            } else if (yearly && now >= ends - early * DAY) {
                due.push({
                    key: `early-reminder:${ends}`,
                    email: { kind: 'reminder', early: true, renewal },
                });
            }
        }
    }

    // After the first payment that follows a trial, and each yearly one after that
    const firstPaid = trialEnd !== null && Math.abs(starts - trialEnd) < DAY;
    const until = starts + COOLING_OFF_DAYS * DAY;
    if (
        subscription.status === 'active' &&
        starts > joined &&
        (firstPaid || yearly) &&
        now < until
    ) {
        due.push({
            key: `cooling-off:${starts}`,
            email: {
                kind: 'cooling-off',
                renewal: { on: date(starts), first: firstPaid },
                until: date(until),
            },
        });
    }

    // Asked for, rather than Stripe giving up on a payment. Cancelled again after being kept,
    // it's another
    if (
        cancelledAt !== null &&
        subscription.cancellation_details?.reason === 'cancellation_requested' &&
        now < cancelledAt + LATEST_DAYS * DAY
    ) {
        due.push({
            key: `cancelled:${cancelledAt}`,
            email: {
                kind: 'cancelled',
                ends: date(subscription.ended_at ?? subscription.cancel_at ?? ends),
            },
        });
    }
    return due;
}

/** When it was last cancelled, of the times an email said so. */
function lastCancelled(sent: string[]): number | null {
    const times = sent
        .filter((key) => key.startsWith('cancelled:'))
        .map((key) => Number(key.split(':')[1]));
    return times.length ? Math.max(...times) : null;
}

const date = (seconds: number) => new Date(seconds * 1000);
