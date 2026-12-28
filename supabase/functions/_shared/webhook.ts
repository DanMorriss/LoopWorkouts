import Stripe from 'stripe';
import { type Emails, sendDue } from './emails.ts';
import { type Database, sync } from './subscription.ts';

/** The subscription an event is about, or null if it isn't about one. */
export function subscriptionOf(event: Stripe.Event): string | null {
    switch (event.type) {
        case 'checkout.session.completed': {
            const { subscription } = event.data.object;
            return typeof subscription === 'string' ? subscription : (subscription?.id ?? null);
        }
        case 'customer.subscription.created':
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted':
        case 'customer.subscription.paused':
        case 'customer.subscription.resumed':
            return event.data.object.id;
        default:
            return null;
    }
}

/**
 * Stripe telling us something's changed. Only that it has, and to which subscription, is taken
 * from the message, once its signature shows it's Stripe's: what the subscription is now is
 * asked for, so messages can come twice, late or out of order. Then any email that's due is
 * sent, such as that it's cancelled. An error has Stripe send it again.
 */
export async function answerWebhook(
    request: Request,
    stripe: Stripe,
    database: Database,
    secret: string,
    emails: Emails | null
): Promise<Response> {
    const signature = request.headers.get('stripe-signature');
    const body = await request.text();
    let event: Stripe.Event;
    try {
        event = await stripe.webhooks.constructEventAsync(
            body,
            signature ?? '',
            secret,
            undefined,
            Stripe.createSubtleCryptoProvider()
        );
    } catch {
        return new Response('Not signed by Stripe', { status: 400 });
    }
    const subscription = subscriptionOf(event);
    if (subscription) {
        try {
            const now = await sync(stripe, database, subscription);
            if (emails) {
                await sendDue(now, emails, database, new Date());
            }
        } catch (error) {
            console.error(`${event.type} ${event.id} wasn't kept`, error);
            return new Response('Try again', { status: 500 });
        }
    }
    return new Response('ok');
}
