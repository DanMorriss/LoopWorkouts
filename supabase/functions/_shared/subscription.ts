import type Stripe from 'stripe';

/** What's kept of a subscription (save_subscription, in supabase/migrations/). */
export interface SavedSubscription {
    account: string;
    subscription: string;
    is_live: boolean;
    stripe_status: string;
    will_renew: boolean;
    started: string;
    ends: string;
    asked_at: string;
}

/** The parts of the database the functions use, so tests can stand in for it. */
export interface Database {
    customerOf(account: string, live: boolean): Promise<string | null>;
    keepCustomer(account: string, live: boolean, customer: string): Promise<void>;
    /** Whether a membership of the account's runs now, wherever it came from. */
    isMember(account: string): Promise<boolean>;
    save(subscription: SavedSubscription): Promise<void>;
}

/**
 * The statuses with a membership: paid for, in its trial, or with a payment that failed and is
 * being tried again, which Stripe gives up on by itself.
 */
const RUNNING: readonly string[] = ['trialing', 'active', 'past_due'];

export function isRunning(subscription: Stripe.Subscription): boolean {
    return RUNNING.includes(subscription.status);
}

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

/**
 * What to keep of a subscription, as Stripe gave it when asked at `askedAt`; or null for one
 * that isn't a Loop Workouts account's.
 */
export function toSaved(
    subscription: Stripe.Subscription,
    askedAt: Date
): SavedSubscription | null {
    const account = subscription.metadata['user_id'];
    if (!account) {
        return null;
    }
    const running = isRunning(subscription);
    const periodEnd = Math.max(
        ...subscription.items.data.map((item) => item.current_period_end),
        subscription.start_date
    );
    // `cancel_at` too, as Stripe's own pages can set the day rather than the period's end
    const cancelled = subscription.cancel_at_period_end || subscription.cancel_at !== null;
    const now = Math.floor(askedAt.getTime() / 1000);
    return {
        account,
        subscription: subscription.id,
        is_live: subscription.livemode,
        stripe_status: subscription.status,
        will_renew: running && !cancelled,
        started: iso(subscription.start_date),
        ends: iso(
            running
                ? Math.min(periodEnd, subscription.cancel_at ?? periodEnd)
                : Math.min(subscription.ended_at ?? now, now)
        ),
        asked_at: askedAt.toISOString(),
    };
}

/** Asks Stripe what a subscription is now, and keeps the answer. */
export async function sync(stripe: Stripe, database: Database, id: string): Promise<void> {
    const askedAt = new Date();
    const saved = toSaved(await stripe.subscriptions.retrieve(id), askedAt);
    if (saved) {
        await database.save(saved);
    }
}
