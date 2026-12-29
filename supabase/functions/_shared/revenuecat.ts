/** What an account has from Apple, as it's kept (save_apple_membership, in supabase/migrations/). */
export interface SavedApple {
    account: string;
    is_live: boolean;
    asked_at: string;
    /** Left out with the rest when it has nothing. */
    apple_status?: 'trialing' | 'active' | 'past_due' | 'expired' | 'refunded';
    will_renew?: boolean;
    started?: string;
    ends?: string;
}

/** The parts of the database this uses, so tests can stand in for it. */
export interface AppleDatabase {
    /** The account's email address, or null if it's been deleted. */
    emailOf(account: string): Promise<string | null>;
    saveApple(membership: SavedApple): Promise<void>;
    /** Accounts whose membership should have renewed by now, but hasn't been heard about. */
    appleToCheck(): Promise<string[]>;
    /** Accounts deleted here, for RevenueCat to delete too. */
    accountsDeleted(): Promise<string[]>;
    forgotten(account: string): Promise<void>;
}

/** A subscription, as RevenueCat gives it: only what's used here. */
export interface AppleSubscription {
    store: string;
    is_sandbox: boolean;
    period_type: string;
    original_purchase_date: string;
    purchase_date: string;
    expires_date: string | null;
    grace_period_expires_date: string | null;
    unsubscribe_detected_at: string | null;
    billing_issues_detected_at: string | null;
    refunded_at: string | null;
}

export interface RevenueCat {
    subscriptionsOf(account: string): Promise<AppleSubscription[]>;
    /** Deletes what RevenueCat has of an account. */
    forget(account: string): Promise<void>;
}

/** RevenueCat's API, with its secret key. */
export function revenueCat(key: string, ask: typeof fetch = fetch): RevenueCat {
    const send = (method: string, account: string) =>
        ask(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(account)}`, {
            method,
            headers: { authorization: `Bearer ${key}` },
        });
    return {
        async subscriptionsOf(account) {
            const response = await send('GET', account);
            if (!response.ok) {
                throw new Error(`RevenueCat answered ${response.status}`);
            }
            const { subscriber } = (await response.json()) as {
                subscriber: { subscriptions: Record<string, AppleSubscription> };
            };
            return Object.values(subscriber.subscriptions);
        },
        async forget(account) {
            const response = await send('DELETE', account);
            // 404: it never knew them, or has forgotten them already
            if (!response.ok && response.status !== 404) {
                throw new Error(`RevenueCat answered ${response.status}`);
            }
        },
    };
}

const ACCOUNT = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * The accounts a message is about: everyone it names, as a membership moved between two (a
 * TRANSFER) changes both. Someone who's never signed in has a random id of RevenueCat's, which
 * isn't an account's.
 */
export function accountsOf(event: Record<string, unknown>): string[] {
    const named = [
        'app_user_id',
        'original_app_user_id',
        'aliases',
        'transferred_from',
        'transferred_to',
    ].flatMap((key) => event[key]);
    return [
        ...new Set(named.filter((id): id is string => typeof id === 'string' && ACCOUNT.test(id))),
    ];
}

/** When a subscription ends: Apple gives some days' grace while a failed payment's tried again. */
function endOf(subscription: AppleSubscription): number {
    const { refunded_at, expires_date, grace_period_expires_date } = subscription;
    if (refunded_at) {
        return Date.parse(refunded_at);
    }
    return Math.max(
        Date.parse(expires_date ?? ''),
        Date.parse(grace_period_expires_date ?? '') || 0
    );
}

/**
 * What to keep of what RevenueCat said when asked at `askedAt`: for real purchases, and apart
 * from them pretend ones, the subscription that lasts longest.
 */
export function toSavedApple(
    account: string,
    subscriptions: AppleSubscription[],
    askedAt: Date
): SavedApple[] {
    const asked_at = askedAt.toISOString();
    return [true, false].map((is_live) => {
        const [last] = subscriptions
            .filter((each) => each.store === 'app_store' && each.is_sandbox !== is_live)
            .filter((each) => !Number.isNaN(endOf(each)))
            .sort((a, b) => endOf(b) - endOf(a));
        if (!last) {
            return { account, is_live, asked_at };
        }
        const ends = endOf(last);
        const running = ends > askedAt.getTime();
        return {
            account,
            is_live,
            asked_at,
            apple_status: statusOf(last, running),
            will_renew: running && !last.unsubscribe_detected_at && !last.refunded_at,
            started: new Date(last.original_purchase_date ?? last.purchase_date).toISOString(),
            ends: new Date(ends).toISOString(),
        };
    });
}

function statusOf(subscription: AppleSubscription, running: boolean) {
    if (subscription.refunded_at) {
        return 'refunded';
    }
    if (!running) {
        return 'expired';
    }
    if (subscription.billing_issues_detected_at) {
        return 'past_due';
    }
    return subscription.period_type.toLowerCase() === 'trial' ? 'trialing' : 'active';
}

/** Asks RevenueCat what an account has now, and keeps the answer. */
export async function syncApple(account: string, store: RevenueCat, database: AppleDatabase) {
    // Not one that's been deleted: asking would have RevenueCat make it again
    if ((await database.emailOf(account)) === null) {
        return;
    }
    const askedAt = new Date();
    const subscriptions = await store.subscriptionsOf(account);
    for (const saved of toSavedApple(account, subscriptions, askedAt)) {
        await database.saveApple(saved);
    }
}

/**
 * RevenueCat telling us something's changed. Only whom it's about is taken from the message,
 * once its password shows it's RevenueCat's: what they have now is asked for, so messages can
 * come twice, late or out of order. An error has RevenueCat send it again.
 */
export async function answerRevenueCat(
    request: Request,
    store: RevenueCat,
    database: AppleDatabase,
    password: string
): Promise<Response> {
    if (request.headers.get('authorization') !== password) {
        return new Response('Not allowed', { status: 401 });
    }
    let event: Record<string, unknown>;
    try {
        ({ event } = await request.json());
        if (typeof event !== 'object' || event === null) {
            throw new Error('No event');
        }
    } catch {
        return new Response('Not a message', { status: 400 });
    }
    try {
        for (const account of accountsOf(event)) {
            await syncApple(account, store, database);
        }
    } catch (error) {
        console.error(`${event['type']} ${event['id']} wasn't kept`, error);
        return new Response('Try again', { status: 500 });
    }
    return new Response('ok');
}

/**
 * What's done every six hours, whatever RevenueCat has said: asks about memberships that
 * should have renewed, in case a message was lost, and has it forget accounts deleted here.
 * Before RevenueCat's set up (no `store`) it has nothing of them. Gives how many failed.
 */
export async function tidyApple(store: RevenueCat | null, database: AppleDatabase) {
    let failed = 0;
    const each = async (accounts: string[], action: (account: string) => Promise<void>) => {
        for (const account of accounts) {
            try {
                await action(account);
            } catch (error) {
                failed++;
                console.error('An Apple membership was left for next time', error);
            }
        }
    };
    if (store) {
        await each(await database.appleToCheck(), (account) => syncApple(account, store, database));
    }
    await each(await database.accountsDeleted(), async (account) => {
        await store?.forget(account);
        await database.forgotten(account);
    });
    return failed;
}
