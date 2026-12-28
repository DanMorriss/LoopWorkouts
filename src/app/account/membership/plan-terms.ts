import type { StorePlan } from '../../shared/native/app-store';
import type { Plan, PlanName } from './billing.service';

/** How often each plan is paid for. */
const EVERY: Record<PlanName, { months: number; period: string }> = {
    monthly: { months: 1, period: 'month' },
    yearly: { months: 12, period: 'year' },
};

/** An amount as it's written, e.g. "£24.99". */
function money({ currency }: Plan, amount: number): string {
    return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: currency.toUpperCase(),
    }).format(amount / 100);
}

/** When reminders are sent: REMINDER_DAYS in supabase/functions/_shared/due-emails.ts, which
 * sends them. The law has the page say it, so change both. */
function reminders({ plan }: Plan, trialDays: number): string {
    const yearly = plan === 'yearly';
    const first = yearly
        ? 'twice in the 5 days before your first payment, and '
        : 'in the 3 days before your first payment, and ';
    const later = yearly
        ? 'twice in the 28 days before each yearly payment'
        : 'in the 7 days before every sixth monthly payment';
    return `We'll email you ${trialDays ? first : ''}${later}.`;
}

/** e.g. "4 January 2027". */
export const longDay = (date: Date) =>
    date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** What a plan costs and how it goes on, in the words the page says it in (MEM-3). */
export interface PlanTerms {
    /** e.g. "£24.99 a year". */
    price: string;
    /** On the button: that pressing it means paying, which UK law asks for. */
    button: string;
    /** Everything to know before joining. */
    points: { name: string; text: string }[];
}

/** A plan's price and the points it always has, on the website and in the App Store alike. */
function payingFor(
    plan: PlanName,
    amount: string,
    trialDays: number,
    now: Date,
    /** Said after what's paid, e.g. about tax. */
    more: string
) {
    const { period } = EVERY[plan];
    const price = `${amount} a ${period}`;
    const first = new Date(now);
    first.setDate(first.getDate() + trialDays);
    return {
        price,
        button: trialDays ? `Start free, then pay ${price}` : `Join and pay ${price}`,
        first: longDay(first),
        points: [
            {
                name: 'What you pay',
                text: trialDays
                    ? `Nothing for ${trialDays} days. Then ${amount} on ${longDay(first)}, and every ${period} after that.${more}`
                    : `${amount} today, and every ${period} after that.${more}`,
            },
            {
                name: 'How long it lasts',
                text: 'It renews by itself until you cancel.',
            },
        ],
    };
}

/** What a price comes to a month, for one that's paid less often. */
const eachMonth = (amount: string) => ` That's about ${amount} a month.`;

/**
 * What has to be said, all together, before someone joins (docs/payments.md): what's
 * paid, when and how often, that it goes on until it's cancelled, how to do that, and the right
 * to change your mind.
 */
export function planTerms(plan: Plan, trialDays: number, now: Date): PlanTerms {
    const { months, period } = EVERY[plan.plan];
    const amount = money(plan, plan.amount);
    const each = months > 1 ? eachMonth(money(plan, plan.amount / months)) : '';
    const { price, button, first, points } = payingFor(
        plan.plan,
        amount,
        trialDays,
        now,
        ` Tax is included.${each}`
    );
    return {
        price,
        button,
        points: [
            ...points,
            {
                name: 'The least you can pay',
                text: trialDays
                    ? `Nothing, if you cancel before ${first}. After that, ${amount}.`
                    : `${amount}, for the first ${period}.`,
            },
            {
                name: 'Cancelling',
                text: 'Any time, here on this page, with no notice. You keep it until the end of the time you have.',
            },
            { name: 'Reminders', text: reminders(plan, trialDays) },
            {
                name: 'Changing your mind',
                text: `You have 14 days from joining to change your mind${
                    trialDays || months > 1
                        ? `, and 14 days again from ${[
                              ...(trialDays ? ['your first payment'] : []),
                              ...(months > 1 ? ['each yearly renewal'] : []),
                          ].join(' and ')}`
                        : ''
                }. Email dan@loopworkouts.com for a refund.`,
            },
        ],
    };
}

/**
 * The same for the App Store (MEM-6), before Apple's own sheet: Apple takes the money, sends
 * the receipts and gives the refunds, and wants a day's notice before the next payment.
 */
export function appStoreTerms(
    { plan, price: amount, perMonth, trialDays }: StorePlan,
    now: Date
): PlanTerms {
    const { price, button, first, points } = payingFor(
        plan,
        amount,
        trialDays,
        now,
        perMonth ? eachMonth(perMonth) : ''
    );
    return {
        price,
        button,
        points: [
            ...points,
            {
                name: 'The least you can pay',
                text: trialDays
                    ? `Nothing, if you cancel at least a day before ${first}. After that, ${amount}.`
                    : `${amount}, for the first ${EVERY[plan].period}.`,
            },
            {
                name: 'Cancelling',
                text: `Any time, in your iPhone's Settings, under your name, then Subscriptions. Do it at least a day before the next payment. You keep it until the end of the time you have.`,
            },
            {
                name: 'Changing your mind',
                text: 'Apple gives the refunds. Ask at reportaproblem.apple.com.',
            },
        ],
    };
}
