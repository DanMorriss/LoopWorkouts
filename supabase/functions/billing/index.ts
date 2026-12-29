import { Billing } from '../_shared/billing.ts';
import { syncApple } from '../_shared/revenuecat.ts';
import {
    appleDatabase,
    appleStore,
    canEmail,
    database,
    live,
    optional,
    stripe,
    supabase,
} from '../_shared/setup.ts';

declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };

// Joining, cancelling and looking after a membership, for the signed-in account that asks
// (docs/features/membership.md, MEM-3 and MEM-4). The page is on another address, hence CORS;
// what's asked for is only ever done to the account whose sign-in comes with it.
const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...CORS, 'content-type': 'application/json' },
    });

Deno.serve(async (request) => {
    if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS });
    }
    const token = request.headers.get('authorization')?.replace(/^Bearer /i, '') ?? '';
    const { data } = await supabase.auth.getUser(token);
    if (!data.user?.email) {
        return json(401, { status: 'signed-out' });
    }
    try {
        const asked = await request.json();
        // The iPhone app has one from Apple for this account. RevenueCat doesn't tell us of one
        // bought as a guest that signing in has just joined to an account (MEM-6)
        if (asked?.action === 'apple' && appleStore) {
            await syncApple(data.user.id, appleStore, appleDatabase);
            return json(200, { status: 'ok' });
        }
        const billing = new Billing(
            stripe,
            database,
            { sales: optional('SALES'), testers: optional('TESTERS'), live, canEmail },
            { id: data.user.id, email: data.user.email },
            request.headers.get('origin')
        );
        return json(200, await billing.answer(asked));
    } catch (error) {
        console.error(error);
        return json(500, { status: 'failed' });
    }
});
