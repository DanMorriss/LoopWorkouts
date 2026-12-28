import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type Stripe from 'stripe';
import { dueEmails } from './due-emails.ts';
import { toHtml, toText, wordsFor } from './email-words.ts';
import { type Message, resend, sendAllDue, sendDue } from './emails.ts';
import type { Database, SentEmail } from './subscription.ts';

const at = (iso: string) => new Date(iso);
const seconds = (iso: string) => at(iso).getTime() / 1000;
const JOINED = '2026-12-28T16:00:00Z';
const FIRST = '2027-01-04T16:00:00Z';

/** A subscription in its trial, unless told otherwise. */
function subscription(
    interval: 'month' | 'year',
    changes: Record<string, unknown> = {},
    period: [string, string] = [JOINED, FIRST]
): Stripe.Subscription {
    return {
        id: 'sub_1',
        status: 'trialing',
        livemode: true,
        metadata: { user_id: 'account-1' },
        start_date: seconds(JOINED),
        trial_end: seconds(FIRST),
        ended_at: null,
        cancel_at: null,
        cancel_at_period_end: false,
        canceled_at: null,
        cancellation_details: { reason: null },
        items: {
            data: [
                {
                    quantity: 1,
                    current_period_start: seconds(period[0]),
                    current_period_end: seconds(period[1]),
                    price: {
                        unit_amount: interval === 'year' ? 2499 : 299,
                        currency: 'gbp',
                        recurring: { interval },
                    },
                },
            ],
        },
        ...changes,
    } as unknown as Stripe.Subscription;
}
const paid = (interval: 'month' | 'year', period: [string, string], changes = {}) =>
    subscription(interval, { status: 'active', ...changes }, period);

const kinds = (each: Stripe.Subscription, when: string) =>
    dueEmails(each, at(when), []).map(({ key }) => key.split(':')[0]);

describe('which emails are due', () => {
    it('says what was agreed to, straight away', () => {
        assert.deepEqual(kinds(subscription('month'), JOINED), ['joined']);
        assert.deepEqual(kinds(subscription('month', { status: 'incomplete' }), JOINED), []);
    });

    it('reminds before the first payment: twice for a year, once for a month', () => {
        const before = (interval: 'month' | 'year', when: string) =>
            kinds(subscription(interval), when).filter((kind) => kind !== 'joined');
        assert.deepEqual(before('year', '2026-12-30T15:00:00Z'), []);
        assert.deepEqual(before('year', '2026-12-30T17:00:00Z'), ['early-reminder']);
        assert.deepEqual(before('month', '2026-12-30T17:00:00Z'), []);
        for (const interval of ['month', 'year'] as const) {
            assert.deepEqual(before(interval, '2027-01-01T17:00:00Z'), ['reminder']);
            // Too late to do anything about it
            assert.deepEqual(before(interval, '2027-01-04T17:00:00Z'), []);
        }
    });

    it('reminds before every sixth monthly payment after that, and no others', () => {
        const reminded = [];
        for (let month = 1; month <= 13; month++) {
            const start = new Date(Date.UTC(2027, month - 1, 4, 16)).toISOString();
            const end = new Date(Date.UTC(2027, month, 4, 16)).toISOString();
            const day = new Date(Date.UTC(2027, month, 1)).toISOString();
            if (kinds(paid('month', [start, end]), day).includes('reminder')) {
                reminded.push(end.slice(0, 10));
            }
        }
        assert.deepEqual(reminded, ['2027-07-04', '2028-01-04']);
    });

    it('counts six months from joining without a trial', () => {
        const from = (period: [string, string], when: string) =>
            kinds(
                paid('month', period, {
                    trial_end: null,
                    start_date: seconds('2027-01-31T10:00:00Z'),
                }),
                when
            );
        assert.deepEqual(
            from(['2027-06-30T10:00:00Z', '2027-07-31T10:00:00Z'], '2027-07-26T10:00:00Z'),
            ['reminder']
        );
        assert.deepEqual(
            from(['2027-05-31T10:00:00Z', '2027-06-30T10:00:00Z'], '2027-06-26T10:00:00Z'),
            []
        );
    });

    it('reminds twice before each yearly payment', () => {
        const year = paid('year', [FIRST, '2028-01-04T16:00:00Z']);
        assert.deepEqual(kinds(year, '2027-12-01T00:00:00Z'), []);
        assert.deepEqual(kinds(year, '2027-12-08T00:00:00Z'), ['early-reminder']);
        assert.deepEqual(kinds(year, '2027-12-30T00:00:00Z'), ['reminder']);
    });

    it('does not remind someone who has cancelled', () => {
        const cancelled = subscription('year', { cancel_at: seconds(FIRST) });
        assert.deepEqual(kinds(cancelled, '2027-01-02T00:00:00Z'), ['joined']);
    });

    it('says a new 14 days have begun, after the first payment and each yearly one', () => {
        const day = '2027-01-04T17:00:00Z';
        for (const interval of ['month', 'year'] as const) {
            assert.deepEqual(kinds(paid(interval, [FIRST, '2028-01-04T16:00:00Z']), day), [
                'cooling-off',
            ]);
        }
        const second: [string, string] = ['2027-02-04T16:00:00Z', '2027-03-04T16:00:00Z'];
        assert.deepEqual(kinds(paid('month', second), '2027-02-04T17:00:00Z'), []);
        const renewed: [string, string] = ['2028-01-04T16:00:00Z', '2029-01-04T16:00:00Z'];
        assert.deepEqual(kinds(paid('year', renewed), '2028-01-04T17:00:00Z'), ['cooling-off']);
        assert.deepEqual(kinds(paid('year', renewed), '2028-01-19T00:00:00Z'), []);
    });

    it('says it is cancelled, each time it is, but not when a payment gave up', () => {
        const cancelled = (reason: string, when: string) =>
            subscription('month', {
                cancel_at: seconds(FIRST),
                canceled_at: seconds(when),
                cancellation_details: { reason },
            });
        const keys = (each: Stripe.Subscription) =>
            dueEmails(each, at('2026-12-30T12:00:00Z'), [])
                .map(({ key }) => key)
                .filter((key) => key !== 'joined');
        const once = keys(cancelled('cancellation_requested', '2026-12-29T10:00:00Z'));
        const again = keys(cancelled('cancellation_requested', '2026-12-30T10:00:00Z'));
        assert.equal(once.length, 1);
        assert.notDeepEqual(once, again);
        assert.deepEqual(keys(cancelled('payment_failed', '2026-12-29T10:00:00Z')), []);
    });

    it('says it is kept, once for each time an email said it was cancelled', () => {
        const kept = (each: Stripe.Subscription, sent: string[]) =>
            dueEmails(each, at('2026-12-29T12:00:00Z'), sent)
                .map(({ key }) => key)
                .filter((key) => key.startsWith('kept'));
        assert.deepEqual(kept(subscription('year'), ['joined']), []);
        assert.deepEqual(kept(subscription('year'), ['cancelled:20', 'cancelled:100']), [
            'kept:100',
        ]);
        const cancelled = subscription('year', { cancel_at: seconds(FIRST) });
        assert.deepEqual(kept(cancelled, ['cancelled:100']), []);
        const failing = subscription('year', { status: 'past_due' });
        assert.deepEqual(kept(failing, ['cancelled:100']), []);
    });
});

describe('what they say', () => {
    const words = (each: Stripe.Subscription, when: string, kind: string, had: string[] = []) => {
        const { email } = dueEmails(each, at(when), had).find(({ key }) => key.startsWith(kind))!;
        const written = wordsFor(email, each, '1 High Street, Anytown');
        return { ...written, text: toText(written), html: toHtml(written) };
    };

    it('has everything agreed to in the first', () => {
        const { text } = words(subscription('year'), JOINED, 'joined');
        for (const part of [
            'Nothing until 4 January 2027. Then £24.99 on that day, and every year after it.',
            'about £2.08 a month',
            'twice in the 5 days before your first payment, and twice in the 28 days before each yearly payment',
            'until the end of 11 January 2027',
            'your first payment and each yearly renewal',
            'Dan Morriss, 1 High Street, Anytown',
        ]) {
            assert.ok(text.includes(part), part);
        }
    });

    it('has the date, the amount and how to cancel in a reminder', () => {
        const { subject, text } = words(subscription('year'), '2027-01-02T00:00:00Z', 'reminder');
        assert.equal(subject, "Your free trial ends on 4 January 2027: you'll be charged £24.99");
        assert.ok(text.includes("Do it before 4 January 2027 and you won't be charged."));
        assert.ok(text.includes('The next payment after this one is on 4 January 2028.'));
        assert.ok(!text.includes('same as last time'));
    });

    it('says when the 14 days end', () => {
        const { subject } = words(
            paid('month', [FIRST, '2027-02-04T16:00:00Z']),
            '2027-01-04T17:00:00Z',
            'cooling-off'
        );
        assert.equal(
            subject,
            'You have until 18 January 2027 to change your mind and get a refund'
        );
    });

    it('says when a cancelled one ends', () => {
        const each = subscription('month', {
            cancel_at: seconds(FIRST),
            canceled_at: seconds(JOINED),
            cancellation_details: { reason: 'cancellation_requested' },
        });
        assert.ok(words(each, JOINED, 'cancelled').text.includes('It ends on 4 January 2027'));
    });

    it('says when a kept one is next charged, and how much', () => {
        const { text } = words(subscription('year'), JOINED, 'kept', ['cancelled:1']);
        assert.ok(text.includes('£24.99 on 4 January 2027, when your free trial ends.'));
        assert.ok(text.includes('press Cancel membership'));
    });

    it('is safe as HTML', () => {
        const html = toHtml({ subject: '', parts: [{ heading: 'A & B', text: '<script>' }] });
        assert.equal(html, '<p><strong>A &amp; B</strong><br>&lt;script&gt;</p>');
    });
});

describe('sending them', () => {
    let sent: { message: Message; key: string }[];
    let kept: SentEmail[];
    let address: string | null;
    let failing: boolean;
    const database = {
        emailOf: async () => address,
        emailsSent: async () => kept.map(({ key }) => key),
        keepEmail: async (email: SentEmail) => void kept.push(email),
        subscriptionsToCheck: async () => ['sub_gone', 'sub_1'],
        save: async () => undefined,
    } as unknown as Database;
    const emails = {
        address: '1 High Street',
        send: async (message: Message, key: string) => {
            if (failing) {
                throw new Error('down');
            }
            sent.push({ message, key });
            return 'email-1';
        },
    };

    beforeEach(() => {
        sent = [];
        kept = [];
        address = 'me@example.com';
        failing = false;
    });

    it('sends each once, to the address the account has now, and keeps what it said', async () => {
        await sendDue(subscription('month'), emails, database, at(JOINED));
        await sendDue(subscription('month'), emails, database, at(JOINED));

        assert.equal(sent.length, 1);
        assert.equal(sent[0].key, 'sub_1/joined');
        assert.equal(sent[0].message.to, 'me@example.com');
        assert.equal(kept[0].body, sent[0].message.text);
    });

    it('goes back and forth with cancelling and keeping, an email for each', async () => {
        const cancelled = (when: string) =>
            subscription('month', {
                cancel_at: seconds(FIRST),
                canceled_at: seconds(when),
                cancellation_details: { reason: 'cancellation_requested' },
            });
        const kept = subscription('month');
        for (const each of [
            kept,
            cancelled('2026-12-28T17:00:00Z'),
            kept,
            kept,
            cancelled('2026-12-28T18:00:00Z'),
            kept,
        ]) {
            await sendDue(each, emails, database, at('2026-12-28T19:00:00Z'));
        }
        assert.deepEqual(
            sent.map(({ key }) => key.split(/[/:]/)[1]),
            ['joined', 'cancelled', 'kept', 'cancelled', 'kept']
        );
    });

    it('says so in the subject when it is only a test', async () => {
        await sendDue(subscription('month', { livemode: false }), emails, database, at(JOINED));
        assert.match(sent[0].message.subject, /^\[Test\] /);
    });

    it('sends nothing for an account that is gone, and tries again after failing', async () => {
        address = null;
        await sendDue(subscription('month'), emails, database, at(JOINED));
        address = 'me@example.com';
        failing = true;
        await assert.rejects(sendDue(subscription('month'), emails, database, at(JOINED)));
        assert.equal(kept.length, 0);
        failing = false;
        await sendDue(subscription('month'), emails, database, at(JOINED));
        assert.equal(sent.length, 1);
    });

    it('goes on to the others when one fails', async (test) => {
        test.mock.method(console, 'error', () => undefined);
        const now = Date.now() / 1000;
        const each = subscription('month', { start_date: now, trial_end: now + 7 * 86_400 });
        const stripe = {
            subscriptions: {
                retrieve: async (id: string) => {
                    if (id === 'sub_gone') {
                        throw new Error('No such subscription');
                    }
                    return each;
                },
            },
        } as unknown as Stripe;
        assert.equal(await sendAllDue(stripe, emails, database, true), 1);
        assert.ok(sent.length >= 1);
    });

    it('asks Resend once for each key, and knows one sent before', async () => {
        const answers = [
            new Response('{"id":"abc"}', { status: 200 }),
            new Response('{"name":"invalid_idempotent_request"}', { status: 409 }),
            new Response('{"name":"concurrent_idempotent_requests"}', { status: 409 }),
        ];
        const asked: RequestInit[] = [];
        const send = resend('key', (async (_url: string, init: RequestInit) => {
            asked.push(init);
            return answers.shift()!;
        }) as typeof fetch);
        const message = { to: 'me@example.com', subject: 's', text: 't', html: 'h' };

        assert.equal(await send(message, 'sub_1/joined'), 'abc');
        assert.equal(
            (asked[0].headers as Record<string, string>)['idempotency-key'],
            'sub_1/joined'
        );
        assert.equal(await send(message, 'sub_1/joined'), null);
        await assert.rejects(send(message, 'sub_1/joined'), /409/);
    });
});
