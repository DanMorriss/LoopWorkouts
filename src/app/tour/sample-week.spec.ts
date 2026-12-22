import { BUILT_IN_EXERCISES } from '../models/built-in-exercises';
import { PlannedStatus, thisWeek } from '../models/plan';
import { allSteps } from '../models/workout';
import { sampleWeek } from './sample-week';

describe("the tour's example week (PLN-8)", () => {
    /** Each day's workouts and where they are this week, on October `date` 2026, 26 a Monday. */
    function on(date: number): string[] {
        const now = new Date(2026, 9, date, 0, 30).getTime();
        const week = sampleWeek(now);
        const title = (id: string) => week.workouts.find((workout) => workout.id === id)!.title;
        return thisWeek(week.plan, week.entries, now, () => true).map((day) =>
            day
                .map(
                    (item): `${string} ${PlannedStatus}` =>
                        `${title(item.workoutId)} ${item.status}`
                )
                .join()
        );
    }

    it('has one missed, one done, one due today and one to come, midweek', () => {
        expect(on(28)).toEqual([
            'Legs missed',
            'Push done',
            'Pull today',
            '',
            'Legs to come',
            '',
            'Push to come',
        ]);
    });

    it('keeps to the week at either end of it, always with one due today', () => {
        expect(on(26)).toEqual(['Pull today', '', 'Legs to come', '', 'Push to come', '', '']);
        expect(on(32)).toEqual(['', '', '', '', 'Legs missed', 'Push done', 'Pull today']);
    });

    it('is of built-in exercises, by their names', () => {
        const names = new Map<string, string>(BUILT_IN_EXERCISES.map(({ id, name }) => [id, name]));
        for (const step of sampleWeek(Date.now()).workouts.flatMap(allSteps)) {
            expect(names.get(step.exerciseId!)).toBe(step.name);
        }
    });
});
