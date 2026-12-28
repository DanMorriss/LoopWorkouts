import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import Stripe from 'stripe';
import { Billing, canJoin, type Settings } from './billing.ts';
import type { Emails } from './emails.ts';
import { type Database, type SavedSubscription, type SentEmail, toSaved } from './subscription.ts';
import { answerWebhook } from './webhook.ts';

// The server side of paying, against stand-ins for Stripe and the database. Run by Node
// (`npm run test:functions`), though Supabase runs the functions with Deno.

const NOW = Math.floor(Date.now() / 1000);
const DAY = 86_400;
const ACCOUNT = { id: 'account-1', email: 'Me@example.com' };
const TESTING: Settings = {
    sales: 'testers',
    testers: 'sam@example.com, me@example.com',
    live: false,
    canEmail: false,
};

function subscription(changes: Record<string, unknown> = {}): Stripe.Subscription {
    return {
        id: 'sub_1',
        status: 'active',
        livemode: false,
        metadata: { user_id: ACCOUNT.id },
        start_date: NOW - DAY,
        ended_at: null,
        cancel_at: null,
        cancel_at_period_end: false,
        trial_end: null,
        canceled_at: null,
        items: {
            data: [
                {
                    current_period_start: NOW - DAY,
                    current_period_end: NOW + 30 * DAY,
                    price: { unit_amount: 299, currency: 'gbp', recurring: { interval: 'month' } },
                },
            ],
        },
        ...changes,
    } as unknown as Stripe.Subscription;
}

/** Stripe, with what it has, and what it was asked to do. */
function fakeStripe() {
    const state = {
        subscriptions: [] as Stripe.Subscription[],
        openSessions: [] as string[],
        expired: [] as string[],
        sessions: [] as Record<string, unknown>[],
        customers: [] as unknown[][],
        updates: [] as unknown[][],
    };
    const real = new Stripe('sk_test_none');
    const stripe = {
        webhooks: real.webhooks,
        customers: {
            create: async (...args: unknown[]) => {
                state.customers.push(args);
                return { id: 'cus_1' };
            },
        },
        prices: {
            list: async () => ({
                data: [
                    {
                        id: 'price_y',
                        lookup_key: 'membership_yearly',
                        unit_amount: 2499,
                        currency: 'gbp',
                    },
                    {
                        id: 'price_m',
                        lookup_key: 'membership_monthly',
                        unit_amount: 299,
                        currency: 'gbp',
                    },
                ],
            }),
        },
        subscriptions: {
            list: async () => ({ data: state.subscriptions }),
            retrieve: async (id: string) => {
                const found = state.subscriptions.find((each) => each.id === id);
                if (!found) {
                    throw new Error('No such subscription');
                }
                return found;
            },
            update: async (id: string, change: Record<string, unknown>) => {
                state.updates.push([id, change]);
                state.subscriptions = state.subscriptions.map((each) =>
                    each.id === id
                        ? ({
                              ...each,
                              ...change,
                              ...(change['cancel_at'] === '' && { cancel_at: null }),
                          } as Stripe.Subscription)
                        : each
                );
            },
        },
        checkout: {
            sessions: {
                list: async () => ({ data: state.openSessions.map((id) => ({ id })) }),
                expire: async (id: string) => state.expired.push(id),
                create: async (params: Record<string, unknown>) => {
                    state.sessions.push(params);
                    return { url: 'https://checkout.stripe.com/pay' };
                },
            },
        },
        billingPortal: {
            sessions: { create: async () => ({ url: 'https://billing.stripe.com/p' }) },
        },
    } as unknown as Stripe;
    return { stripe, state };
}

function fakeDatabase() {
    const state = {
        customer: null as string | null,
        member: false,
        saved: [] as SavedSubscription[],
        failing: false,
        email: 'me@example.com' as string | null,
        kept: [] as SentEmail[],
        toCheck: [] as string[],
    };
    const database: Database = {
        customerOf: async () => state.customer,
        keepCustomer: async (_account, _live, customer) => {
            state.customer = customer;
        },
        isMember: async () => state.member,
        emailOf: async () => state.email,
        emailsSent: async (id) =>
            state.kept.filter((each) => each.subscription_id === id).map(({ key }) => key),
        keepEmail: async (email) => {
            state.kept.push(email);
        },
        subscriptionsToCheck: async () => state.toCheck,
        save: async (saved) => {
            if (state.failing) {
                throw new Error('down');
            }
            state.saved.push(saved);
        },
    };
    return { database, state };
}

let stripe: ReturnType<typeof fakeStripe>;
let db: ReturnType<typeof fakeDatabase>;
const billing = (settings = TESTING, origin: string | null = 'https://www.loopworkouts.com') =>
    new Billing(stripe.stripe, db.database, settings, ACCOUNT, origin);

beforeEach(() => {
    stripe = fakeStripe();
    db = fakeDatabase();
});

describe('who can join', () => {
    it('is no one until sales are set, then testers, then everyone', () => {
        const other = { id: '2', email: 'other@example.com' };
        assert.equal(canJoin(ACCOUNT, { ...TESTING, sales: undefined }), false);
        assert.equal(canJoin(ACCOUNT, TESTING), true);
        assert.equal(canJoin(other, TESTING), false);
        assert.equal(
            canJoin(other, { ...TESTING, sales: 'open', live: true, canEmail: true }),
            true
        );
        // Not without the emails the law asks for
        assert.equal(canJoin(other, { ...TESTING, sales: 'open', live: true }), false);
    });

    it("is never everyone in Stripe's sandbox, which takes made-up cards", () => {
        const open: Settings = { sales: 'open', testers: '', live: false, canEmail: true };
        assert.equal(canJoin(ACCOUNT, open), false);
    });

    it('gives no prices, and no way to pay, to anyone else', async () => {
        const closed = billing({ ...TESTING, testers: '' });
        assert.deepEqual(await closed.answer({ action: 'offer' }), { status: 'closed' });
        assert.deepEqual(await closed.answer({ action: 'join', plan: 'yearly' }), {
            status: 'closed',
        });
        assert.equal(stripe.state.sessions.length, 0);
    });
});

describe('joining', () => {
    it("offers Stripe's prices, monthly first, with the trial", async () => {
        assert.deepEqual(await billing().answer({ action: 'offer' }), {
            status: 'open',
            plans: [
                { plan: 'monthly', amount: 299, currency: 'gbp' },
                { plan: 'yearly', amount: 2499, currency: 'gbp' },
            ],
            trialDays: 7,
        });
    });

    it("opens Stripe's page, with Stripe as the seller, for this account", async () => {
        const answer = await billing().answer({ action: 'join', plan: 'yearly' });

        assert.deepEqual(answer, { status: 'ok', url: 'https://checkout.stripe.com/pay' });
        const [session] = stripe.state.sessions;
        assert.deepEqual(session['managed_payments'], { enabled: true });
        assert.deepEqual(session['line_items'], [{ price: 'price_y', quantity: 1 }]);
        assert.deepEqual(session['subscription_data'], {
            metadata: { user_id: ACCOUNT.id },
            trial_period_days: 7,
        });
        assert.equal(session['customer'], 'cus_1');
        assert.equal(
            session['success_url'],
            'https://www.loopworkouts.com/account/membership?joined'
        );
        assert.equal(db.state.customer, 'cus_1');
    });

    it('gives the trial once', async () => {
        db.state.customer = 'cus_1';
        stripe.state.subscriptions = [subscription({ status: 'canceled', ended_at: NOW - 10 })];

        const offer = await billing().answer({ action: 'offer' });
        await billing().answer({ action: 'join', plan: 'monthly' });

        assert.equal(offer['trialDays'], 0);
        assert.deepEqual(stripe.state.sessions[0]['subscription_data'], {
            metadata: { user_id: ACCOUNT.id },
        });
    });

    it("can't be done twice: joined already, or with another page left open", async () => {
        db.state.customer = 'cus_1';
        stripe.state.openSessions = ['cs_old'];
        await billing().answer({ action: 'join', plan: 'monthly' });
        assert.deepEqual(stripe.state.expired, ['cs_old']);

        // Stripe knows, though its message hasn't got here
        stripe.state.subscriptions = [subscription()];
        assert.deepEqual(await billing().answer({ action: 'join', plan: 'monthly' }), {
            status: 'member',
        });
        assert.equal(stripe.state.sessions.length, 1);
        assert.equal(db.state.saved.length, 1);
    });

    it('is turned down with a free membership running', async () => {
        db.state.member = true;
        assert.deepEqual(await billing().answer({ action: 'join', plan: 'monthly' }), {
            status: 'member',
        });
        assert.equal(stripe.state.sessions.length, 0);
    });

    it("comes back only to Loop Workouts' own addresses", async () => {
        await billing(TESTING, 'https://evil.example').answer({ action: 'join', plan: 'monthly' });
        assert.equal(
            stripe.state.sessions[0]['cancel_url'],
            'https://www.loopworkouts.com/account/membership'
        );
    });

    it('knows nothing else', async () => {
        for (const body of [
            null,
            {},
            { action: 'constructor' },
            { action: 'join', plan: 'gold' },
        ]) {
            assert.deepEqual(await billing().answer(body), { status: 'unknown' });
        }
    });
});

describe('looking after it', () => {
    beforeEach(() => (db.state.customer = 'cus_1'));

    it('cancels from the end of what is paid for, and keeps it after all', async () => {
        stripe.state.subscriptions = [subscription()];

        assert.deepEqual(await billing().answer({ action: 'cancel' }), { status: 'ok' });
        assert.deepEqual(stripe.state.updates[0], ['sub_1', { cancel_at_period_end: true }]);
        assert.equal(db.state.saved[0].will_renew, false);
        assert.equal(db.state.saved[0].ends, new Date((NOW + 30 * DAY) * 1000).toISOString());

        await billing().answer({ action: 'keep' });
        assert.equal(db.state.saved[1].will_renew, true);
    });

    it('keeps one cancelled from a day', async () => {
        stripe.state.subscriptions = [subscription({ cancel_at: NOW + DAY })];
        await billing().answer({ action: 'keep' });
        assert.deepEqual(stripe.state.updates[0], ['sub_1', { cancel_at: '' }]);
        assert.equal(db.state.saved[0].will_renew, true);
    });

    it('can be cancelled whether or not anyone can join', async () => {
        stripe.state.subscriptions = [subscription()];
        const closed = billing({ ...TESTING, sales: undefined });
        assert.deepEqual(await closed.answer({ action: 'cancel' }), { status: 'ok' });
    });

    it('says when there is nothing to cancel or manage', async () => {
        assert.deepEqual(await billing().answer({ action: 'cancel' }), { status: 'none' });
        db.state.customer = null;
        assert.deepEqual(await billing().answer({ action: 'manage' }), { status: 'none' });
    });

    it('asks Stripe afresh', async () => {
        stripe.state.subscriptions = [
            subscription(),
            subscription({ id: 'sub_0', status: 'canceled' }),
        ];
        await billing().answer({ action: 'refresh' });
        assert.deepEqual(
            db.state.saved.map((saved) => [saved.subscription, saved.stripe_status]),
            [
                ['sub_1', 'active'],
                ['sub_0', 'canceled'],
            ]
        );
    });
});

describe('what is kept of a subscription', () => {
    const at = new Date(NOW * 1000);
    const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

    it('runs to the end of the trial, the paid time, or a payment being tried again', () => {
        for (const status of ['trialing', 'active', 'past_due']) {
            const saved = toSaved(subscription({ status }), at)!;
            assert.equal(saved.ends, iso(NOW + 30 * DAY), status);
            assert.equal(saved.will_renew, true, status);
        }
    });

    it('is over once Stripe has given up, or it was cancelled at once', () => {
        const ended = toSaved(subscription({ status: 'canceled', ended_at: NOW - 60 }), at)!;
        assert.equal(ended.ends, iso(NOW - 60));
        assert.equal(ended.will_renew, false);
        for (const status of ['unpaid', 'paused', 'incomplete', 'incomplete_expired']) {
            assert.equal(toSaved(subscription({ status }), at)!.ends, iso(NOW), status);
        }
    });

    it("leaves alone one that isn't an account's", () => {
        assert.equal(toSaved(subscription({ metadata: {} }), at), null);
    });
});

describe("Stripe's messages", () => {
    const SECRET = 'whsec_test';
    const signer = new Stripe('sk_test_none');

    async function send(
        type: string,
        object: unknown,
        secret = SECRET,
        emails: Emails | null = null
    ) {
        const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
        const signature = await signer.webhooks.generateTestHeaderStringAsync({ payload, secret });
        const request = new Request('https://example.com', {
            method: 'POST',
            body: payload,
            headers: { 'stripe-signature': signature },
        });
        return (await answerWebhook(request, stripe.stripe, db.database, SECRET, emails)).status;
    }

    it('keep what the subscription is now, not what the message says', async () => {
        stripe.state.subscriptions = [subscription({ status: 'canceled', ended_at: NOW - 5 })];

        // Late: from when it was still running
        assert.equal(await send('customer.subscription.updated', subscription()), 200);
        assert.equal(db.state.saved[0].stripe_status, 'canceled');
    });

    it('come from paying too', async () => {
        stripe.state.subscriptions = [subscription()];
        const paid = { object: 'checkout.session', subscription: 'sub_1' };
        assert.equal(await send('checkout.session.completed', paid), 200);
        assert.equal(db.state.saved[0].subscription, 'sub_1');
    });

    it('have the emails that are due sent, and are sent again if one fails', async (test) => {
        test.mock.method(console, 'error', () => undefined);
        const cancelled = {
            cancel_at: NOW + 7 * DAY,
            canceled_at: Math.floor(Date.now() / 1000),
            cancellation_details: { reason: 'cancellation_requested' },
        };
        stripe.state.subscriptions = [subscription(cancelled)];
        let down = true;
        const emails: Emails = {
            address: '',
            send: async () => {
                if (down) {
                    throw new Error('down');
                }
                return 'email-1';
            },
        };
        assert.equal(
            await send('customer.subscription.updated', { id: 'sub_1' }, SECRET, emails),
            500
        );
        down = false;
        assert.equal(
            await send('customer.subscription.updated', { id: 'sub_1' }, SECRET, emails),
            200
        );
        assert.ok(db.state.kept.some(({ key }) => key.startsWith('cancelled:')));
    });

    it("are turned away unless they're signed by Stripe", async () => {
        stripe.state.subscriptions = [subscription()];
        assert.equal(
            await send('customer.subscription.updated', subscription(), 'whsec_other'),
            400
        );
        const unsigned = new Request('https://example.com', { method: 'POST', body: '{}' });
        assert.equal(
            (await answerWebhook(unsigned, stripe.stripe, db.database, SECRET, null)).status,
            400
        );
        assert.equal(db.state.saved.length, 0);
    });

    it("are sent again when they can't be kept", async (test) => {
        test.mock.method(console, 'error', () => undefined);
        stripe.state.subscriptions = [subscription()];
        db.state.failing = true;
        assert.equal(await send('customer.subscription.updated', subscription()), 500);
    });

    it('about anything else are let go', async () => {
        assert.equal(await send('invoice.paid', { id: 'in_1' }), 200);
        assert.equal(db.state.saved.length, 0);
    });
});
