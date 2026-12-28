import type Stripe from 'stripe';
import { type Database, isRunning, sync, toSaved } from './subscription.ts';

/** How long the first membership's free for. In the App Store too, when the iPhone app sells it. */
export const TRIAL_DAYS = 7;

const PLANS = {
    monthly: 'membership_monthly',
    yearly: 'membership_yearly',
} as const;
type Plan = keyof typeof PLANS;

/** Where the page asking may be, to send people back to. */
const SITES = [
    'https://www.loopworkouts.com',
    'http://localhost:4200',
    'http://localhost:4401',
    'http://127.0.0.1:4300',
];
const RETURN_PATH = '/account/membership';

export interface Account {
    id: string;
    email: string;
}

export interface Settings {
    /** Who can join: no one, those in `testers`, or everyone. */
    sales: string | undefined;
    /** Emails, with commas between them. */
    testers: string | undefined;
    /** Whether Stripe's key takes real money. */
    live: boolean;
    /** Whether the emails the law asks for can be sent. */
    canEmail: boolean;
}

/**
 * Whether this account can join yet. Stripe's sandbox takes made-up cards, so it's only ever
 * for testers: opened to everyone, it would give memberships away. Nor does it open to everyone
 * without the emails the law asks for.
 */
export function canJoin(account: Account, { sales, testers, live, canEmail }: Settings): boolean {
    if (sales === 'open' && live && canEmail) {
        return true;
    }
    if (sales !== 'open' && sales !== 'testers') {
        return false;
    }
    return (testers ?? '')
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .includes(account.email.toLowerCase());
}

/** What the app asked for, and what it's told: always 200, with a `status` the page has words for. */
type Answer = { status: string } & Record<string, unknown>;

export class Billing {
    private readonly stripe: Stripe;
    private readonly database: Database;
    private readonly settings: Settings;
    private readonly account: Account;
    private readonly origin: string | null;

    // Not `private readonly` in the brackets, which Node can't run as it is, for the tests
    constructor(
        stripe: Stripe,
        database: Database,
        settings: Settings,
        account: Account,
        origin: string | null
    ) {
        this.stripe = stripe;
        this.database = database;
        this.settings = settings;
        this.account = account;
        this.origin = origin;
    }

    async answer(body: unknown): Promise<Answer> {
        const { action, plan } = (body ?? {}) as Record<string, unknown>;
        switch (action) {
            case 'offer':
                return this.offer();
            case 'join':
                return plan === 'monthly' || plan === 'yearly'
                    ? this.join(plan)
                    : { status: 'unknown' };
            case 'refresh':
                await this.refresh();
                return { status: 'ok' };
            case 'cancel':
                return this.setRenewing(false);
            case 'keep':
                return this.setRenewing(true);
            case 'manage':
                return this.manage();
            default:
                return { status: 'unknown' };
        }
    }

    /** The plans and their prices, from Stripe, so the page can't say one and charge another. */
    private async offer(): Promise<Answer> {
        if (!canJoin(this.account, this.settings)) {
            return { status: 'closed' };
        }
        const [prices, earlier] = await Promise.all([this.prices(), this.subscriptions()]);
        return {
            status: 'open',
            plans: prices.map(({ plan, price }) => ({
                plan,
                amount: price.unit_amount,
                currency: price.currency,
            })),
            trialDays: earlier.length ? 0 : TRIAL_DAYS,
        };
    }

    /** Gives the address of Stripe's page to join on. */
    private async join(plan: Plan): Promise<Answer> {
        if (!canJoin(this.account, this.settings)) {
            return { status: 'closed' };
        }
        const customer = await this.customer();
        const earlier = await this.subscriptions();
        const running = earlier.find(isRunning);
        if (running) {
            // Joined already, in another tab, say, before Stripe's message got here
            await sync(this.stripe, this.database, running.id);
            return { status: 'member' };
        }
        if (await this.database.isMember(this.account.id)) {
            return { status: 'member' };
        }
        // A page left open from before could be paid on as well as this one, so it's closed
        const open = await this.stripe.checkout.sessions.list({ customer, status: 'open' });
        await Promise.all(open.data.map(({ id }) => this.stripe.checkout.sessions.expire(id)));
        const chosen = (await this.prices()).find((each) => each.plan === plan);
        if (!chosen) {
            throw new Error(`No price for ${plan}`);
        }
        const back = this.returnUrl();
        const session = await this.stripe.checkout.sessions.create({
            mode: 'subscription',
            customer,
            client_reference_id: this.account.id,
            line_items: [{ price: chosen.price.id, quantity: 1 }],
            // Stripe's the seller, and works out and pays the tax
            managed_payments: { enabled: true },
            subscription_data: {
                metadata: { user_id: this.account.id },
                ...(earlier.length ? {} : { trial_period_days: TRIAL_DAYS }),
            },
            success_url: `${back}?joined`,
            cancel_url: back,
        });
        return { status: 'ok', url: session.url };
    }

    /** Asks Stripe about all the account's subscriptions, not waiting for its messages. */
    private async refresh() {
        const askedAt = new Date();
        for (const subscription of await this.subscriptions()) {
            const saved = toSaved(subscription, askedAt);
            if (saved) {
                await this.database.save(saved);
            }
        }
    }

    /** Cancels from the end of what's paid for, or the trial; or, before then, keeps it after all. */
    private async setRenewing(renew: boolean): Promise<Answer> {
        const running = (await this.subscriptions()).filter(isRunning);
        for (const { id, cancel_at, cancel_at_period_end } of running) {
            // One given a day to end is kept by taking that away, which can't be set with the other
            const byDay = renew && cancel_at !== null && !cancel_at_period_end;
            await this.stripe.subscriptions.update(
                id,
                byDay ? { cancel_at: '' } : { cancel_at_period_end: !renew }
            );
            await sync(this.stripe, this.database, id);
        }
        return { status: running.length ? 'ok' : 'none' };
    }

    /** Gives the address of Stripe's page for the card and receipts. */
    private async manage(): Promise<Answer> {
        const customer = await this.database.customerOf(this.account.id, this.settings.live);
        if (!customer) {
            return { status: 'none' };
        }
        const session = await this.stripe.billingPortal.sessions.create({
            customer,
            return_url: this.returnUrl(),
        });
        return { status: 'ok', url: session.url };
    }

    private async prices() {
        const { data } = await this.stripe.prices.list({
            lookup_keys: Object.values(PLANS),
            active: true,
        });
        return (Object.keys(PLANS) as Plan[]).flatMap((plan) => {
            const price = data.find(({ lookup_key }) => lookup_key === PLANS[plan]);
            return price ? [{ plan, price }] : [];
        });
    }

    /** All the account has ever had, newest first. */
    private async subscriptions(): Promise<Stripe.Subscription[]> {
        const customer = await this.database.customerOf(this.account.id, this.settings.live);
        if (!customer) {
            return [];
        }
        return (await this.stripe.subscriptions.list({ customer, status: 'all', limit: 100 })).data;
    }

    private async customer(): Promise<string> {
        const { id, email } = this.account;
        const { live } = this.settings;
        const kept = await this.database.customerOf(id, live);
        if (kept) {
            return kept;
        }
        // Asked for twice at once, Stripe gives the same one for the same key
        const made = await this.stripe.customers.create(
            { email, metadata: { user_id: id } },
            { idempotencyKey: `customer-${id}` }
        );
        await this.database.keepCustomer(id, live, made.id);
        return made.id;
    }

    private returnUrl(): string {
        const site = this.origin && SITES.includes(this.origin) ? this.origin : SITES[0];
        return site + RETURN_PATH;
    }
}
