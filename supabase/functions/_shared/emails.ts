import type Stripe from 'stripe';
import { dueEmails } from './due-emails.ts';
import { toHtml, toText, wordsFor } from './email-words.ts';
import { type Database, sync } from './subscription.ts';

/** The address sign-in emails come from too, set up in Resend. */
const FROM = 'Loop Workouts <membership@mail.loopworkouts.com>';
const REPLY_TO = 'dan@loopworkouts.com';

export interface Message {
    to: string;
    subject: string;
    text: string;
    html: string;
}

/** Sends an email, once for each key however often it's asked, and gives Resend's id for it. */
export type Send = (message: Message, key: string) => Promise<string | null>;

/** Sending through Resend. */
export function resend(apiKey: string, request: typeof fetch = fetch): Send {
    return async (message, key) => {
        const answer = await request('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                authorization: `Bearer ${apiKey}`,
                'content-type': 'application/json',
                'idempotency-key': key,
            },
            body: JSON.stringify({ from: FROM, reply_to: REPLY_TO, ...message }),
        });
        const { id, name } = (await answer.json().catch(() => ({}))) as Record<string, unknown>;
        if (answer.ok) {
            return typeof id === 'string' ? id : null;
        }
        // Sent under this key already, in other words: the first one stands
        if (answer.status === 409 && name === 'invalid_idempotent_request') {
            return null;
        }
        throw new Error(`Resend answered ${answer.status} ${String(name)}`);
    };
}

export interface Emails {
    send: Send;
    /** The business's address, or empty until it's set (docs/payments.md). */
    address: string;
}

/**
 * Sends a subscription's emails that are due and haven't been. Each is kept once it's sent, as
 * it's for the business to show that it was. Failing part way, those left are sent next time.
 */
export async function sendDue(
    subscription: Stripe.Subscription,
    { send, address }: Emails,
    database: Database,
    now: Date
): Promise<void> {
    const account = subscription.metadata['user_id'];
    if (!account) {
        return;
    }
    const sent = await database.emailsSent(subscription.id);
    const left = dueEmails(subscription, now, sent).filter(({ key }) => !sent.includes(key));
    // None for an account deleted since
    const to = left.length ? await database.emailOf(account) : null;
    if (!to) {
        return;
    }
    for (const { key, email } of left) {
        const words = wordsFor(email, subscription, address);
        const subject = subscription.livemode ? words.subject : `[Test] ${words.subject}`;
        const text = toText(words);
        const id = await send(
            { to, subject, text, html: toHtml(words) },
            `${subscription.id}/${key}`
        );
        await database.keepEmail({
            subscription_id: subscription.id,
            key,
            user_id: account,
            subject,
            body: text,
            resend_id: id,
        });
    }
}

/**
 * Goes through the memberships paid for, for the reminders that are due, and any email that
 * couldn't be sent at the time. Gives how many couldn't be looked at.
 */
export async function sendAllDue(
    stripe: Stripe,
    emails: Emails,
    database: Database,
    live: boolean
): Promise<number> {
    let failed = 0;
    for (const id of await database.subscriptionsToCheck(live)) {
        try {
            await sendDue(await sync(stripe, database, id), emails, database, new Date());
        } catch (error) {
            console.error(`Emails for ${id} weren't all sent`, error);
            failed++;
        }
    }
    return failed;
}
