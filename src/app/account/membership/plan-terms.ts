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

const day = (date: Date) =>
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

/**
 * What has to be said, all together, before someone joins (docs/payments.md): what's
 * paid, when and how often, that it goes on until it's cancelled, how to do that, and the right
 * to change your mind.
 */
export function planTerms(plan: Plan, trialDays: number, now: Date): PlanTerms {
    const { months, period } = EVERY[plan.plan];
    const amount = money(plan, plan.amount);
    const price = `${amount} a ${period}`;
    const first = new Date(now);
    first.setDate(first.getDate() + trialDays);
    const each = months > 1 ? ` That's about ${money(plan, plan.amount / months)} a month.` : '';
    return {
        price,
        button: trialDays ? `Start free, then pay ${price}` : `Join and pay ${price}`,
        points: [
            {
                name: 'What you pay',
                text: trialDays
                    ? `Nothing for ${trialDays} days. Then ${amount} on ${day(first)}, and every ${period} after that. Tax is included.${each}`
                    : `${amount} today, and every ${period} after that. Tax is included.${each}`,
            },
            {
                name: 'How long it lasts',
                text: 'It renews by itself until you cancel.',
            },
            {
                name: 'The least you can pay',
                text: trialDays
                    ? `Nothing, if you cancel before ${day(first)}. After that, ${amount}.`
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
