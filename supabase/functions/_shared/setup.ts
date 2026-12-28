import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { appleDatabaseOf } from './apple-database.ts';
import { databaseOf } from './database.ts';
import { type Emails, resend } from './emails.ts';
import { revenueCat } from './revenuecat.ts';

// The part that needs Supabase's own servers (Deno): kept to reading what's set there and
// making the clients, as the tests, run by Node, leave it out.
declare const Deno: { env: { get(name: string): string | undefined } };

export function setting(name: string): string {
    const value = Deno.env.get(name);
    if (!value) {
        throw new Error(`${name} isn't set (docs/payments.md)`);
    }
    return value;
}

export const optional = (name: string) => Deno.env.get(name);

export const supabase = createClient(
    setting('SUPABASE_URL'),
    setting('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } }
);
export const database = databaseOf(supabase);
export const appleDatabase = appleDatabaseOf(supabase, database);

const appleKey = optional('REVENUECAT_SECRET_KEY');
/** RevenueCat, which knows who's paid Apple; null until it's set up (docs/iphone-payments.md). */
export const appleStore = appleKey ? revenueCat(appleKey) : null;

const key = setting('STRIPE_SECRET_KEY');
export const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
/** Real money, rather than Stripe's sandbox: sk_live_ or rk_live_, not sk_test_. */
export const live = /^[a-z]+_live_/.test(key);

const resendKey = optional('RESEND_API_KEY');
const address = optional('BUSINESS_ADDRESS') ?? '';
/** Null until it's set up, and nothing's sent. */
export const emails: Emails | null = resendKey ? { send: resend(resendKey), address } : null;
/** Whether the emails the law asks for can be sent, as it asks: not opened to everyone without. */
export const canEmail = emails !== null && address !== '';
