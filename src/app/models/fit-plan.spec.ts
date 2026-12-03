import { BUILT_IN_PLANS, plansForYou, trainingDays } from './built-in-plans';
import {
    fitToDays,
    inDayOrder,
    inOrder,
    plansForDays,
    suggestedDays,
    withDaysAWeek,
} from './fit-plan';

const plan = (title: string) => BUILT_IN_PLANS.find((p) => p.title === title)!;
const beginner = plan('3-day beginner gym');
/** What's on each day once fitted, by the first workout's id, or "-" for a rest day. */
const fitted = (order: number[] | null, days = beginner.days) =>
    order && inDayOrder(days, order).map((ids) => ids[0]?.replace('builtin:', '') ?? '-');

describe('fitting a ready-made plan to your days', () => {
    it('knows its training days, leaving out active rest', () => {
        expect(trainingDays(beginner)).toEqual([0, 2, 4]);
    });

    it('puts its training on your days, and its active rest on the nearest left', () => {
        expect(fitted(fitToDays(beginner, [1, 3, 5]))).toEqual([
            'mobility-flow',
            'gym-full-body',
            '-',
            'gym-full-body',
            'full-body-stretch',
            'gym-full-body',
            '-',
        ]);
    });

    it('spreads them round the week, as near as can be to where they were', () => {
        // Mon to Fri free: Mon, Wed and Fri, as it comes
        expect(fitToDays(beginner, [0, 1, 2, 3, 4])).toEqual(inOrder());
        // Every day free, for four days of training: as it comes too
        expect(fitToDays(plan('Push, pull, legs'), [0, 1, 2, 3, 4, 5, 6])).toEqual(inOrder());
        // Sat, Sun, Mon and Tue: not three days in a row if it can help it
        const order = fitToDays(beginner, [0, 1, 5, 6])!;
        expect(fitted(order)!.filter((id) => id === 'gym-full-body')).toHaveLength(3);
    });

    it("can't fit a plan to fewer days than it trains", () => {
        expect(fitToDays(beginner, [5, 6])).toBeNull();
        expect(fitToDays(beginner, [])).toBeNull();
    });

    it('keeps every day of the plan, each once', () => {
        for (const each of BUILT_IN_PLANS) {
            const order = fitToDays(each, [0, 2, 3, 5, 6]);
            if (order) {
                expect([...order].sort()).toEqual(inOrder());
            }
        }
    });
});

describe('a ready-made plan made to train another number of days (NAV-4)', () => {
    const days = (p: { days: readonly (readonly string[])[] }) =>
        p.days.map((ids) => ids.map((id) => id.replace('builtin:', '')).join('+') || '-');

    it('repeats its least done training day, after its last, for one more', () => {
        const four = withDaysAWeek(plan('Kettlebell, 3 days'), 4);
        expect(four.title).toBe('Kettlebell, 4 days');
        expect(trainingDays(four)).toEqual(suggestedDays(4));
        expect(days(four)).toEqual([
            'kettlebell-full-body',
            'kettlebell-swing-ladder+core-in-15',
            'mobility-flow',
            'kettlebell-full-body',
            'kettlebell-swing-ladder+core-in-15',
            'full-body-stretch',
            '-',
        ]);
        expect(four.note).toBe(
            'For 4 days, Kettlebell swing ladder and Core in 15 twice, not once.'
        );
        expect(withDaysAWeek(beginner, 4).title).toBe('4-day beginner gym');
        expect(withDaysAWeek(beginner, 4).note).toBe(
            'For 4 days, Gym full body 4 times, not 3 times.'
        );
    });

    it('leaves out its last training day for one fewer', () => {
        const three = withDaysAWeek(plan('Push, pull, legs'), 3);
        expect(three.title).toBe('Push, pull, legs');
        expect(trainingDays(three)).toEqual(suggestedDays(3));
        expect(three.note).toBe('For 3 days, without Gym extras.');
        expect(withDaysAWeek(plan('Dumbbells at home, 4 days'), 3).note).toBe(
            'For 3 days, Dumbbell lower once, not twice.'
        );
    });

    it('is as it comes for the days it trains already', () => {
        expect(withDaysAWeek(beginner, 3)).toBe(beginner);
    });

    it('offers those training the days asked for first, then the others made to', () => {
        const titles = (count: number | null) =>
            plansForDays(plansForYou('muscle', ['kettlebell']), count).map((p) => p.title);
        expect(titles(null)).toEqual([
            'Kettlebell, 3 days',
            'No equipment, 3 days',
            'Fitness, 4 days',
        ]);
        expect(titles(4)).toEqual([
            'Fitness, 4 days',
            'Kettlebell, 4 days',
            'No equipment, 4 days',
        ]);
        expect(titles(3)).toEqual([
            'Kettlebell, 3 days',
            'No equipment, 3 days',
            'Fitness, 3 days',
        ]);
    });
});
