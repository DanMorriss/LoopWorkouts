import { BUILT_IN_EXERCISES } from '../../../models/built-in-exercises';
import { canDoWith, Equipment, Exercise } from '../../../models/exercise';
import { closeness, swapSuggestions } from './swap-suggestions';

const byId = (id: string) =>
    BUILT_IN_EXERCISES.find((exercise) => exercise.id === `builtin:${id}`)!;
const suggested = (id: string, myEquipment: Equipment[] = [], exercises = BUILT_IN_EXERCISES) => {
    const current = byId(id);
    return swapSuggestions(current, current.measuredBy, exercises, myEquipment);
};
const names = (exercises: Exercise[]) => exercises.map((exercise) => exercise.name);

describe('swapSuggestions', () => {
    it('offers the closest five by main muscles, not itself', () => {
        const forBench = suggested('bench-press');

        expect(forBench).toHaveLength(5);
        expect(names(forBench)).not.toContain('Bench press');
        expect(names(forBench)).toContain('Dumbbell bench press');
        for (const exercise of forBench) {
            expect(exercise.mainMuscles).toContain('chest');
        }
    });

    it('puts an exact match of main muscles above one working extra main muscles', () => {
        // Push-up works the chest, as bench press does; diamond push-up adds the triceps
        const forBench = names(suggested('bench-press'));

        expect(forBench).not.toContain('Diamond push-up');
    });

    it('puts ones needing none of its equipment first, as that may be what is taken', () => {
        // Both squats for the quads and glutes, neither lifted as heavy
        const forSquat = names(
            suggested('bodyweight-squat', [], [byId('goblet-squat'), byId('step-up')])
        );
        expect(forSquat[0]).toBe('Goblet squat');

        // A dumbbell press leaves the bar free; a close-grip one needs it
        expect(
            names(
                suggested(
                    'bench-press',
                    [],
                    [byId('close-grip-bench-press'), byId('dumbbell-bench-press')]
                )
            )
        ).toEqual(['Dumbbell bench press', 'Close-grip bench press']);
    });

    it('puts one lifted as heavy above a much lighter one, and that above one not lifted', () => {
        const forSquat = names(
            suggested(
                'back-squat',
                [],
                [byId('bodyweight-squat'), byId('goblet-squat'), byId('hack-squat')]
            )
        );

        expect(forSquat).toEqual(['Hack squat', 'Goblet squat', 'Bodyweight squat']);
    });

    it('puts those in the workout already after the rest, and ones done before a little higher', () => {
        const squat = byId('back-squat');
        const rank = (context: Parameters<typeof swapSuggestions>[4]) =>
            names(swapSuggestions(squat, 'reps', BUILT_IN_EXERCISES, [], context));

        expect(rank({})[0]).toBe('Leg press');
        expect(rank({ inWorkout: ['builtin:leg-press'] })).not.toContain('Leg press');
        const all = rank({ limit: Infinity });
        const done = rank({ limit: Infinity, done: ['builtin:goblet-squat'] });
        expect(done.indexOf('Goblet squat')).toBeLessThan(all.indexOf('Goblet squat'));
    });

    it('says how close each is, by the main muscles', () => {
        const say = (id: string, to: string) => closeness(byId(id), byId(to));

        expect(say('back-squat', 'leg-press')).toBe('Same muscles');
        expect(say('back-squat', 'bodyweight-squat')).toBe('Same muscles, no weight');
        expect(say('back-squat', 'hack-squat')).toBe('Mostly the same: not glutes');
        expect(say('bench-press', 'close-grip-bench-press')).toBe('Mostly the same: also triceps');
        expect(say('kettlebell-halo', 'kettlebell-around-the-world')).toMatch(
            /^Moves the same way: /
        );
    });

    it('offers only what can be done with my equipment, once picked', () => {
        for (const exercise of suggested('back-squat', ['dumbbells'])) {
            expect(canDoWith(exercise, ['dumbbells'])).toBe(true);
        }
        expect(names(suggested('back-squat', ['dumbbells']))).toContain('Goblet squat');
    });

    it('offers only exercises measured the same way', () => {
        const current = byId('plank');

        expect(
            swapSuggestions(current, 'timed', BUILT_IN_EXERCISES, []).every(
                (exercise) => exercise.measuredBy === 'timed'
            )
        ).toBe(true);
    });

    it('puts ones moving the same way first, as muscles alone are rough', () => {
        // Burpee works the quads too, but it isn't a squat
        const forFrontSquat = names(suggested('front-squat'));

        expect(forFrontSquat).not.toContain('Burpee');
        expect(forFrontSquat.slice(0, 3)).toEqual(
            expect.arrayContaining(['Hack squat', 'Leg press'])
        );
    });

    it('offers one moving the same way, even with no main muscle in common', () => {
        // Both circle a kettlebell: one for the shoulders, one for the trunk
        expect(
            names(suggested('kettlebell-halo', [], [byId('kettlebell-around-the-world')]))
        ).toEqual(['Kettlebell around the world']);
    });

    it('offers a stretch only for a stretch, and only a stretch for one', () => {
        // A cobra stretch works the abs, as a plank does; a quad stretch the quads, as a wall sit does
        expect(names(suggested('plank'))).not.toContain('Cobra stretch');
        expect(names(suggested('wall-sit'))).not.toContain('Standing quad stretch');
        expect(names(suggested('standing-quad-stretch'))).not.toContain('Wall sit');
        expect(names(suggested('standing-quad-stretch'))).toContain('Kneeling hip flexor stretch');
    });

    it('offers nothing when nothing shares a main muscle or a movement', () => {
        expect(suggested('bench-press', [], [byId('calf-raise'), byId('leg-curl')])).toEqual([]);
    });
});
