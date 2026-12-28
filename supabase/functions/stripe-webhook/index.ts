import { database, emails, setting, stripe } from '../_shared/setup.ts';
import { answerWebhook } from '../_shared/webhook.ts';

declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };

// Where Stripe says a subscription has changed. It has no sign-in (verify_jwt is off in
// config.jsonc): Stripe's signature on each message is checked instead.
const secret = setting('STRIPE_WEBHOOK_SECRET');

Deno.serve((request) => answerWebhook(request, stripe, database, secret, emails));
