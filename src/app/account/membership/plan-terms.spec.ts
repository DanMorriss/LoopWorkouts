import type { Plan } from './billing.service';
import { appStoreTerms, planTerms } from './plan-terms';

const NOW = new Date(2026, 11, 28, 12);
const MONTHLY: Plan = { plan: 'monthly', amount: 299, currency: 'gbp' };
const YEARLY: Plan = { plan: 'yearly', amount: 2499, currency: 'gbp' };

describe('planTerms (MEM-3)', () => {
    const text = (plan: Plan, trialDays: number, name: string) =>
        planTerms(plan, trialDays, NOW).points.find((point) => point.name === name)?.text;

    it('says what is paid, when first, and what a year comes to a month', () => {
        expect(text(YEARLY, 7, 'What you pay')).toBe(
            "Nothing for 7 days. Then £24.99 on 4 January 2027, and every year after that. Tax is included. That's about £2.08 a month."
        );
        expect(text(MONTHLY, 7, 'What you pay')).toBe(
            'Nothing for 7 days. Then £2.99 on 4 January 2027, and every month after that. Tax is included.'
        );
    });

    it('says it is paid today with no trial left', () => {
        expect(text(MONTHLY, 0, 'What you pay')).toBe(
            '£2.99 today, and every month after that. Tax is included.'
        );
        expect(text(MONTHLY, 0, 'The least you can pay')).toBe('£2.99, for the first month.');
    });

    it('says when reminders come, as the law asks', () => {
        expect(text(YEARLY, 7, 'Reminders')).toBe(
            "We'll email you twice in the 5 days before your first payment, and twice in the 28 days before each yearly payment."
        );
        expect(text(MONTHLY, 0, 'Reminders')).toBe(
            "We'll email you in the 7 days before every sixth monthly payment."
        );
    });

    it('has the button say that it means paying', () => {
        expect(planTerms(YEARLY, 7, NOW).button).toBe('Start free, then pay £24.99 a year');
        expect(planTerms(MONTHLY, 0, NOW).button).toBe('Join and pay £2.99 a month');
    });

    it('gives each right to change your mind that the plan has', () => {
        const right = (plan: Plan, trialDays: number) =>
            text(plan, trialDays, 'Changing your mind')!.replace(
                ' Email dan@loopworkouts.com for a refund.',
                ''
            );
        const first = 'You have 14 days from joining to change your mind';
        expect(right(MONTHLY, 0)).toBe(`${first}.`);
        expect(right(MONTHLY, 7)).toBe(`${first}, and 14 days again from your first payment.`);
        expect(right(YEARLY, 7)).toBe(
            `${first}, and 14 days again from your first payment and each yearly renewal.`
        );
    });
});

describe('appStoreTerms (MEM-6)', () => {
    it("says what's paid in Apple's words, when, and how to cancel with Apple", () => {
        const { price, button, points } = appStoreTerms(
            { plan: 'yearly', price: '29,99 €', perMonth: '2,50 €', trialDays: 7 },
            NOW
        );
        const text = Object.fromEntries(points.map((point) => [point.name, point.text]));
        expect(price).toBe('29,99 € a year');
        expect(button).toBe('Start free, then pay 29,99 € a year');
        expect(text['What you pay']).toBe(
            "Nothing for 7 days. Then 29,99 € on 4 January 2027, and every year after that. That's about 2,50 € a month."
        );
        expect(text['The least you can pay']).toBe(
            'Nothing, if you cancel at least a day before 4 January 2027. After that, 29,99 €.'
        );
        expect(text['Cancelling']).toContain('then Subscriptions');
        // Those are the website's: ours to send, and ours to refund
        expect(text['Reminders']).toBeUndefined();
        expect(text['Changing your mind']).toContain('reportaproblem.apple.com');
    });

    it("says it's paid today with no trial left", () => {
        const { button, points } = appStoreTerms(
            { plan: 'monthly', price: '£2.99', perMonth: null, trialDays: 0 },
            NOW
        );
        expect(button).toBe('Join and pay £2.99 a month');
        expect(points[0].text).toBe('£2.99 today, and every month after that.');
    });
});
