import type Stripe from 'stripe';
import { COOLING_OFF_DAYS, type DueEmail, planOf, REMINDER_DAYS } from './due-emails.ts';

/** An email's words: a subject, and parts of it, each with a heading or none. */
export interface Words {
    subject: string;
    parts: { heading?: string; text: string }[];
}

const MEMBERSHIP_URL = 'https://www.loopworkouts.com/account/membership';
const CONTACT = 'dan@loopworkouts.com';

const day = (date: Date) =>
    date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/London',
    });

const money = (amount: number, currency: string) =>
    new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency.toUpperCase() }).format(
        amount / 100
    );

/** What each email says. `address` is the business's, which the law has the first one give. */
export function wordsFor(
    email: DueEmail,
    subscription: Stripe.Subscription,
    address: string
): Words {
    switch (email.kind) {
        case 'joined':
            return joined(subscription, address);
        case 'reminder':
            return reminder(email, subscription);
        case 'cooling-off':
            return coolingOff(email, subscription);
        case 'cancelled':
            return cancelled(email);
        case 'kept':
            return kept(email, subscription);
    }
}

const cancelling = (by: string) =>
    `Go to ${MEMBERSHIP_URL} and press Cancel membership, or email ${CONTACT}. ${by}`;

/** The price in the ways it's said: "£24.99", "every year". */
function priceOf(subscription: Stripe.Subscription) {
    const { amount, currency, yearly } = planOf(subscription);
    return { price: money(amount, currency), period: yearly ? 'year' : 'month', yearly };
}

function joined(subscription: Stripe.Subscription, address: string): Words {
    const { price, period, yearly } = priceOf(subscription);
    const { amount, currency } = planOf(subscription);
    const start = new Date(subscription.start_date * 1000);
    const trialEnd = subscription.trial_end;
    const first = trialEnd === null ? start : new Date(trialEnd * 1000);
    const { first: before, later } = REMINDER_DAYS;
    const reminders = [
        ...(trialEnd === null
            ? []
            : [
                  yearly
                      ? `twice in the ${before.early} days before your first payment`
                      : `in the ${before.late} days before your first payment`,
              ]),
        yearly
            ? `twice in the ${later.early} days before each yearly payment`
            : `in the ${later.late} days before every sixth monthly payment`,
    ];
    const again = [
        ...(trialEnd === null ? [] : ['your first payment']),
        ...(yearly ? ['each yearly renewal'] : []),
    ].join(' and ');
    return {
        subject: "Your Loop Workouts membership: what you've agreed to",
        parts: [
            { text: "Thanks for joining. Keep this email: it's the record of what you agreed to." },
            {
                heading: 'What you pay',
                text:
                    (trialEnd === null
                        ? `${price} on ${day(first)}, then ${price} every ${period}.`
                        : `Nothing until ${day(first)}. Then ${price} on that day, and every ${period} after it.`) +
                    ' Tax is included, and there are no other charges.' +
                    (yearly ? ` That's about ${money(amount / 12, currency)} a month.` : ''),
            },
            {
                heading: 'How long it lasts',
                text: 'It renews by itself until you cancel.',
            },
            {
                heading: 'The least you can pay',
                text:
                    trialEnd === null
                        ? `${price}, for the first ${period}.`
                        : `Nothing, if you cancel before ${day(first)}. After that, ${price}.`,
            },
            {
                heading: 'Cancelling',
                text: cancelling(
                    'You can do it at any time, with no notice, and keep your membership until the end of the time you have.'
                ),
            },
            {
                heading: 'Reminders',
                text: `We'll email you ${reminders.join(', and ')}.`,
            },
            {
                heading: 'Changing your mind',
                text:
                    `You have ${COOLING_OFF_DAYS} days from joining, until the end of ${day(addDays(start, COOLING_OFF_DAYS))}, to change your mind` +
                    (again
                        ? `, and ${COOLING_OFF_DAYS} days again from ${again}. We'll email you when each of those begins`
                        : '') +
                    `. Email ${CONTACT} to say so. Your membership ends, and we refund all of that payment within 14 days. Using the app doesn't lose you the right, or any of the refund.`,
            },
            {
                heading: 'What you get',
                text: "Loop Workouts, a workout app and interval timer, on the web and in the iPhone and Android apps, wherever you sign in. It starts straight away. It needs an up-to-date browser or phone, and there's no limit on how many devices you use.",
            },
            {
                heading: 'If something goes wrong',
                text: `Email ${CONTACT} and Dan will answer. By law, digital content has to be of satisfactory quality, fit for its purpose and as described: the Consumer Rights Act 2015 says what you can ask for if it isn't.`,
            },
            {
                heading: 'Who you bought it from',
                text: `Loop Workouts, run by Dan Morriss${address ? `, ${address}` : ''}. ${CONTACT}. The payment is taken by Stripe, which sells the membership for us and appears as Onelink.`,
            },
        ],
    };
}

function reminder(
    { renewal: { on, first }, early }: Extract<DueEmail, { kind: 'reminder' }>,
    subscription: Stripe.Subscription
): Words {
    const { price, period, yearly } = priceOf(subscription);
    const next = addMonths(on, yearly ? 12 : 1);
    return {
        subject: first
            ? `Your free trial ends on ${day(on)}: you'll be charged ${price}`
            : `Your membership renews on ${day(on)}: you'll be charged ${price}`,
        parts: [
            {
                text:
                    `You'll be charged ${price} on ${day(on)} for your Loop Workouts membership, unless you cancel before then.` +
                    (first ? ' Your free trial ends that day.' : ''),
            },
            {
                heading: 'If you want to keep it',
                text: 'Do nothing.' + (early ? " We'll remind you once more before then." : ''),
            },
            {
                heading: "If you don't",
                text: cancelling(`Do it before ${day(on)} and you won't be charged.`),
            },
            {
                heading: "What you'll pay",
                text:
                    `${price} on ${day(on)}` +
                    (first ? '. ' : `, the same as last time (${price}). `) +
                    `Then at least ${price} every ${period}, until you cancel. The next payment after this one is on ${day(next)}. If you don't cancel before ${day(on)}, the least you'll pay in all is ${price}.`,
            },
        ],
    };
}

/** Sent by itself, as the law asks: nothing else goes in it. */
function coolingOff(
    { renewal: { on, first }, until }: Extract<DueEmail, { kind: 'cooling-off' }>,
    subscription: Stripe.Subscription
): Words {
    const { price } = priceOf(subscription);
    const cancelAt = subscription.cancel_at;
    return {
        subject: `You have until ${day(until)} to change your mind and get a refund`,
        parts: [
            {
                text:
                    `Your ${first ? 'first' : 'yearly'} payment of ${price} for Loop Workouts was due on ${day(on)}, and your membership is carrying on` +
                    (cancelAt === null ? '.' : ` until ${day(new Date(cancelAt * 1000))}.`),
            },
            {
                heading: 'Your right to change your mind',
                text: `You can cancel for a refund from ${day(on)} until the end of ${day(until)}, ${COOLING_OFF_DAYS} days after it was due.`,
            },
            {
                heading: 'How',
                text: `Reply to this email, or email ${CONTACT}, saying you want to cancel for a refund. You don't have to say why.`,
            },
            {
                heading: 'What happens then',
                text: `Your membership ends, and we refund all of the ${price} within 14 days. Using the app doesn't lose you the right, or any of the refund. After ${day(until)} you can still cancel at any time, but without a refund.`,
            },
        ],
    };
}

function cancelled({ ends }: Extract<DueEmail, { kind: 'cancelled' }>): Words {
    return {
        subject: "You've cancelled your Loop Workouts membership",
        parts: [
            {
                text: `This confirms that you've cancelled your membership. It ends on ${day(ends)}, and you won't be charged again.`,
            },
            {
                heading: 'Your workouts and history',
                text: 'They stay with your account.',
            },
            {
                heading: "If you didn't mean to",
                text: `Until it ends, you can go to ${MEMBERSHIP_URL} and press Keep my membership.`,
            },
        ],
    };
}

function kept(
    { renewal: { on, first } }: Extract<DueEmail, { kind: 'kept' }>,
    subscription: Stripe.Subscription
): Words {
    const { price, period } = priceOf(subscription);
    return {
        subject: "You've kept your Loop Workouts membership",
        parts: [
            {
                text: "Your membership is no longer cancelled. It carries on, and you'll be charged again, whatever our last email said.",
            },
            {
                heading: "What you'll pay",
                text:
                    `${price} on ${day(on)}${first ? ', when your free trial ends' : ''}. ` +
                    `Then ${price} every ${period}, until you cancel.`,
            },
            {
                heading: 'If you change your mind',
                text: cancelling(`Do it before ${day(on)} and you won't be charged.`),
            },
        ],
    };
}

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);

/** The same day `months` on, or the month's last if it's shorter, as Stripe does it. */
function addMonths(date: Date, months: number): Date {
    const next = new Date(date);
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + months);
    const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    next.setUTCDate(Math.min(date.getUTCDate(), last));
    return next;
}

export function toText({ parts }: Words): string {
    return parts.map(({ heading, text }) => (heading ? `${heading}\n${text}` : text)).join('\n\n');
}

export function toHtml({ parts }: Words): string {
    return parts
        .map(({ heading, text }) => {
            const title = heading ? `<strong>${escape(heading)}</strong><br>` : '';
            return `<p>${title}${escape(text).replaceAll(MEMBERSHIP_URL, `<a href="${MEMBERSHIP_URL}">${MEMBERSHIP_URL}</a>`)}</p>`;
        })
        .join('\n');
}

const escape = (text: string) =>
    text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
