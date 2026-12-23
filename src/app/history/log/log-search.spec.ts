import { HistoryEntry, LoggedSet } from '../../models/history';
import { searchLog } from './log-search';

const entry = (title: string, sets: Partial<LoggedSet>[] = []): HistoryEntry =>
    ({
        id: title,
        workoutId: title,
        title,
        startedAt: 0,
        endedAt: 1,
        updatedAt: 1,
        activeSeconds: 1,
        roundsCompleted: 1,
        totalRounds: 1,
        outcome: 'finished',
        sets: sets.map((set) => ({ round: 0, step: 0, name: '', reps: 5, ...set })),
    }) as HistoryEntry;

describe('searchLog', () => {
    const legs = entry('Legs', [{ name: 'Back squat', exerciseId: 'builtin:back-squat' }]);
    const push = entry('Push day', [{ name: 'Bench', exerciseId: 'mine' }]);
    const nameOf = (id: string) => (id === 'mine' ? 'Flat bench press' : undefined);

    it('finds by the workout or an exercise in it, every word, any case', () => {
        expect(searchLog([legs, push], 'LEGS', nameOf)).toEqual([legs]);
        expect(searchLog([legs, push], 'squat back', nameOf)).toEqual([legs]);
        expect(searchLog([legs, push], 'squat push', nameOf)).toEqual([]);
    });

    it("finds by an exercise's name now, as well as the one it ran with", () => {
        expect(searchLog([legs, push], 'flat', nameOf)).toEqual([push]);
        expect(searchLog([legs, push], 'bench', nameOf)).toEqual([push]);
    });

    it('gives every workout for nothing typed', () => {
        expect(searchLog([legs, push], '  ', nameOf)).toEqual([legs, push]);
    });
});
