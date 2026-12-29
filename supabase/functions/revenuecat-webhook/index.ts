import { answerRevenueCat } from '../_shared/revenuecat.ts';
import { appleDatabase, appleStore, setting } from '../_shared/setup.ts';

declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };

// Where RevenueCat says an Apple membership has changed. It has no sign-in (verify_jwt is off
// in config.jsonc): the password set for it in RevenueCat is checked instead.
const password = setting('REVENUECAT_WEBHOOK_PASSWORD');
if (!appleStore) {
    throw new Error("REVENUECAT_SECRET_KEY isn't set (docs/iphone-payments.md)");
}
const store = appleStore;

Deno.serve((request) => answerRevenueCat(request, store, appleDatabase, password));
