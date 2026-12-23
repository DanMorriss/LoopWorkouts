import { HistoryEntry, LoggedSet } from '../models/history';
import {
    describeRounds,
    endedEarly,
    describeSets,
    formatDuration,
    sectionsOf,
    SetsSection,
} from './history-format';

// Midday on Sunday 18 October 2026, so "today" and "yesterday" can't flip mid-test
const NOW = new Date(2026, 9, 18, 12, 0).getTime();
const HOUR = 60 * 60 * 1000;

function makeEntry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
    const startedAt = overrides.startedAt ?? NOW - HOUR;
    return {
        id: `${startedAt}-1`,
        workoutId: 'workout-1',
        title: 'Sprints',
        startedAt,
        endedAt: startedAt + 600_000,
        updatedAt: startedAt + 600_000,
        activeSeconds: 600,
        roundsCompleted: 3,
        totalRounds: 3,
        outcome: 'finished',
        ...overrides,
    };
}

describe('formatDuration', () => {
    it('shows minutes and seconds, and hours when there are any', () => {
        expect(formatDuration(5)).toBe('0:05');
        expect(formatDuration(754)).toBe('12:34');
        expect(formatDuration(3725)).toBe('1:02:05');
    });
});

describe('describeRounds', () => {
    it('says how many rounds, and whether it was stopped or ran until stopped', () => {
        expect(describeRounds(makeEntry({ roundsCompleted: 1, totalRounds: 1 }))).toBe('1 round');
        expect(describeRounds(makeEntry({ roundsCompleted: 3, totalRounds: 3 }))).toBe('3 rounds');
        expect(
            describeRounds(makeEntry({ roundsCompleted: 2, totalRounds: 5, outcome: 'stopped' }))
        ).toBe('ended in round 3 of 5');
        expect(
            describeRounds(makeEntry({ roundsCompleted: 12, totalRounds: 0, outcome: 'stopped' }))
        ).toBe('12 rounds · until stopped');
    });

    it('gives the score of a time limit, or the rounds when stopped before it', () => {
        const limit = { totalRounds: 0, timeLimitSeconds: 1200 };
        expect(describeRounds(makeEntry({ ...limit, roundsCompleted: 7, stepsIntoRound: 3 }))).toBe(
            '7 rounds + 3 in 20:00'
        );
        expect(describeRounds(makeEntry({ ...limit, roundsCompleted: 1, stepsIntoRound: 0 }))).toBe(
            '1 round in 20:00'
        );
        expect(
            describeRounds(makeEntry({ ...limit, roundsCompleted: 4, outcome: 'stopped' }))
        ).toBe('4 rounds · stopped before 20:00');
    });
});

describe('endedEarly', () => {
    it('is a run stopped before its rounds or its time limit, not one until stopped', () => {
        const stopped = { outcome: 'stopped' as const };
        expect(endedEarly(makeEntry({ ...stopped, roundsCompleted: 2, totalRounds: 5 }))).toBe(
            true
        );
        expect(endedEarly(makeEntry({ ...stopped, totalRounds: 0, timeLimitSeconds: 1200 }))).toBe(
            true
        );
        expect(endedEarly(makeEntry({ ...stopped, roundsCompleted: 12, totalRounds: 0 }))).toBe(
            false
        );
        expect(endedEarly(makeEntry({ roundsCompleted: 3, totalRounds: 3 }))).toBe(false);
    });
});

describe('describeSets', () => {
    const set = (
        round: number,
        reps: number,
        weight?: number,
        step = 1,
        name = 'Squats'
    ): LoggedSet => ({
        round,
        step,
        name,
        reps,
        ...(weight === undefined ? {} : { weight }),
    });

    it("names a pair's line by both, each as it's called now (BLD-19)", () => {
        const pair = (round: number): LoggedSet => ({
            ...set(round, 10, 16, 1, 'Plank pull-through'),
            then: { name: 'Push-ups', exerciseId: 'own-press' },
        });
        const renamed = (id: string) => (id === 'own-press' ? 'Press-ups' : undefined);

        expect(describeSets([pair(0), pair(1)], 'kg', renamed)).toEqual([
            {
                name: 'Plank pull-through + press-ups',
                step: 1,
                text: '2 × 10 @ 16 kg',
                spoken: '2 sets of 10 reps at 16 kg',
            },
        ]);
    });

    it('sums up sets that were all the same', () => {
        expect(describeSets([set(0, 10, 60), set(1, 10, 60), set(2, 10, 60)], 'kg')).toEqual([
            {
                name: 'Squats',
                step: 1,
                text: '3 × 10 @ 60 kg',
                spoken: '3 sets of 10 reps at 60 kg',
            },
        ]);
    });

    it('lists the reps when they changed, and each set when the weight did', () => {
        expect(describeSets([set(0, 10, 60), set(1, 10, 60), set(2, 8, 60)], 'kg')[0]).toEqual({
            name: 'Squats',
            step: 1,
            text: '10, 10, 8 @ 60 kg',
            spoken: 'sets of 10, 10, 8 reps at 60 kg',
        });
        expect(describeSets([set(0, 10, 60), set(1, 8, 62.5)], 'kg')[0]).toEqual({
            name: 'Squats',
            step: 1,
            text: '10 @ 60, 8 @ 62.5 kg',
            spoken: '10 reps at 60 kg, 8 reps at 62.5 kg',
        });
    });

    it('leaves out the weight when there was none, and names an unnamed step "Reps"', () => {
        expect(
            describeSets([set(0, 20, undefined, 0, ''), set(1, 20, undefined, 0, '')], 'kg')
        ).toEqual([{ name: 'Reps', step: 0, text: '2 × 20', spoken: '2 sets of 20 reps' }]);
        expect(describeSets([set(0, 12)], 'kg')[0].text).toBe('12 reps');
    });

    it('gives a line per rep step, in the order they came, in the unit chosen', () => {
        const sets = [
            set(0, 5, 20.412, 0, 'Bench'),
            set(0, 20, undefined, 2, 'Push-ups'),
            set(1, 5, 20.412, 0, 'Bench'),
        ];

        expect(describeSets(sets, 'lb').map((line) => `${line.name}: ${line.text}`)).toEqual([
            'Bench: 2 × 5 @ 45 lb',
            'Push-ups: 20 reps',
        ]);
    });

    it('sums up timed sets by how long they ran', () => {
        const plank = (round: number, seconds: number): LoggedSet => ({
            round,
            step: 0,
            name: 'Plank',
            seconds,
            exerciseId: 'builtin:plank',
        });

        expect(describeSets([plank(0, 45), plank(1, 45), plank(2, 45)], 'kg')).toEqual([
            {
                name: 'Plank',
                step: 0,
                text: '3 × 0:45',
                spoken: '3 sets of 45 seconds',
                exerciseId: 'builtin:plank',
            },
        ]);
        expect(describeSets([plank(0, 90)], 'kg')[0]).toEqual({
            exerciseId: 'builtin:plank',
            name: 'Plank',
            step: 0,
            text: '1:30',
            spoken: '1 minute 30 seconds',
        });
        expect(describeSets([plank(0, 60), plank(1, 45)], 'kg')[0]).toEqual({
            exerciseId: 'builtin:plank',
            name: 'Plank',
            step: 0,
            text: '1:00, 0:45',
            spoken: 'sets of 1 minute, 45 seconds',
        });
    });

    it('names a line by its exercise where a current name is given', () => {
        const linked = { ...set(0, 5), exerciseId: 'mine' };
        const names = (id: string) => (id === 'mine' ? 'Sled drag' : undefined);

        expect(describeSets([linked], 'kg', names)[0].name).toBe('Sled drag');
        expect(describeSets([{ ...linked, exerciseId: 'other' }], 'kg', names)[0].name).toBe(
            'Squats'
        );
    });

    describe('under headings (BLD-13)', () => {
        const lines = describeSets(
            [set(0, 10, 60, 0, 'Bench'), set(0, 8, 60, 1, 'Row'), set(0, 5, 20, 2, 'Curl')],
            'kg'
        );
        const names = (sections: SetsSection[]) =>
            sections.map(({ heading, lines }) => [heading, ...lines.map((line) => line.name)]);

        it('is one section of every line, with no headings', () => {
            expect(names(sectionsOf(lines))).toEqual([[null, 'Bench', 'Row', 'Curl']]);
        });

        it('puts lines before the first heading first, under none', () => {
            expect(names(sectionsOf(lines, [{ text: 'Arms', step: 2 }]))).toEqual([
                [null, 'Bench', 'Row'],
                ['Arms', 'Curl'],
            ]);
        });

        it('leaves out a heading with nothing under it, and keeps two that say the same', () => {
            const headings = [
                { text: 'Push', step: 0 },
                { text: 'Pull', step: 1 },
                { text: 'Push', step: 1 },
                { text: 'Push', step: 2 },
            ];

            expect(names(sectionsOf(lines, headings))).toEqual([
                ['Push', 'Bench'],
                ['Push', 'Row'],
                ['Push', 'Curl'],
            ]);
        });
    });

    describe('with supersets (BLD-12)', () => {
        const lines = describeSets(
            [
                set(0, 10, 60, 0, 'Bench'),
                set(0, 8, 60, 1, 'Row'),
                set(0, 5, 20, 2, 'Curl'),
                set(0, 5, 20, 3, 'Dip'),
            ],
            'kg'
        );
        const items = (sections: SetsSection[]) =>
            sections.flatMap(({ items }) =>
                items.map(({ superset, lines }) => [superset, ...lines.map((l) => l.name)])
            );

        it('puts the lines of each superset or giant set together under its name', () => {
            expect(
                items(
                    sectionsOf(
                        lines,
                        [],
                        [
                            { kind: 'superset', step: 0, steps: 2 },
                            { kind: 'giant set', step: 2, steps: 3 },
                        ]
                    )
                )
            ).toEqual([
                ['Superset', 'Bench', 'Row'],
                ['Giant set', 'Curl', 'Dip'],
            ]);
        });

        it('leaves each line on its own with no supersets, or one with sets on one step', () => {
            expect(items(sectionsOf(lines))).toEqual([
                [null, 'Bench'],
                [null, 'Row'],
                [null, 'Curl'],
                [null, 'Dip'],
            ]);
            // Stopped after its first step's set
            expect(
                items(sectionsOf(lines.slice(0, 1), [], [{ kind: 'superset', step: 0, steps: 2 }]))
            ).toEqual([[null, 'Bench']]);
        });

        it('keeps a superset under its heading', () => {
            expect(
                sectionsOf(
                    lines,
                    [{ text: 'Arms', step: 2 }],
                    [{ kind: 'superset', step: 2, steps: 2 }]
                ).map(({ heading, items }) => [heading, items.length])
            ).toEqual([
                [null, 2],
                ['Arms', 1],
            ]);
        });
    });

    describe('done each side (BLD-10)', () => {
        const side = (s: LoggedSet, which: 'left' | 'right'): LoggedSet => ({
            ...s,
            side: which,
        });

        it('says "each side" when both sides went alike, counting a pair as one set', () => {
            const sets = [0, 1].flatMap((round) => [
                side(set(round, 10), 'left'),
                side(set(round, 10), 'right'),
            ]);

            expect(describeSets(sets, 'kg')).toEqual([
                {
                    name: 'Squats',
                    step: 1,
                    text: '2 × 10 each side',
                    spoken: '2 sets of 10 reps each side',
                },
            ]);
        });

        it("says each side's sets, left first, when they differ", () => {
            const sets = [
                side(set(0, 10), 'right'),
                side(set(0, 10), 'left'),
                side(set(1, 10), 'right'),
                side(set(1, 8), 'left'),
            ];

            expect(describeSets(sets, 'kg')[0].text).toBe('left 10, 8 · right 2 × 10');
        });

        it('says the one side done, for a workout ended between them', () => {
            expect(describeSets([side(set(0, 10, 20), 'left')], 'kg')[0].text).toBe(
                'left 10 reps @ 20 kg'
            );
        });
    });
});
