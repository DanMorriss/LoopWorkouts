import { makeWorkout, reps, work } from '../shared/testing/make-workout';
import { BUILT_IN_EXERCISES } from './built-in-exercises';
import { BUILT_IN_WORKOUTS } from './built-in-workouts';
import { Step } from './workout';
import { filterWorkouts, WorkoutFilters } from './workout-filter';

const byId = (id: string) => BUILT_IN_EXERCISES.find((exercise) => exercise.id === id);
const linked = (step: Step, exerciseId: string): Step => ({ ...step, exerciseId });

const legs = makeWorkout({
    id: 'legs',
    title: 'Legs day',
    steps: [linked(reps(10, 'Back squat'), 'builtin:back-squat')],
});
const push = makeWorkout({
    id: 'push',
    title: 'Push',
    steps: [linked(reps(10, 'Push-up'), 'builtin:push-up')],
});
const goblet = makeWorkout({
    id: 'goblet',
    title: 'At home',
    // Named differently from its exercise, which is still found
    steps: [linked(reps(10, 'Squats'), 'builtin:goblet-squat')],
});
const sprints = makeWorkout({ id: 'sprints', title: 'Sprints', steps: [work(30)] });
const stretch = makeWorkout({
    id: 'stretch',
    title: 'Wind down',
    steps: [linked(work(30, "Child's pose"), 'builtin:childs-pose')],
});
const all = [legs, push, goblet, sprints, stretch];

const none: WorkoutFilters = {
    kind: 'all',
    query: '',
    favourites: false,
    place: null,
    lengths: [],
    pushPull: [],
    muscles: [],
    onlyMine: false,
    myEquipment: [],
    trainsAtHome: false,
};
/** What the cards say: Sprints runs until stopped. */
const minutes: Record<string, number | null> = {
    legs: 40,
    push: 15,
    goblet: 16,
    sprints: null,
    stretch: 5,
};
const lookups = {
    byId,
    isFavourite: (id: string) => id === 'push',
    minutesOf: ({ id }: { id: string }) => minutes[id] ?? null,
};
const ids = (filters: Partial<WorkoutFilters>) =>
    filterWorkouts(all, { ...none, ...filters }, lookups).map((workout) => workout.id);

describe('filterWorkouts', () => {
    it('keeps them all, in order, with nothing chosen', () => {
        expect(ids({})).toEqual(['legs', 'push', 'goblet', 'sprints', 'stretch']);
    });

    it('keeps only workouts of stretches, or only those with more in them', () => {
        expect(ids({ kind: 'stretches' })).toEqual(['stretch']);
        // Sprints is linked to no exercise, so it isn't stretches
        expect(ids({ kind: 'training' })).toEqual(['legs', 'push', 'goblet', 'sprints']);
    });

    it("finds a search in the title, a step's name or its exercise's, in any case", () => {
        expect(ids({ query: 'LEGS' })).toEqual(['legs']);
        expect(ids({ query: '  squat ' })).toEqual(['legs', 'goblet']);
        expect(ids({ query: 'goblet' })).toEqual(['goblet']);
    });

    it("finds a search in a ready-made workout's description, so HIIT finds the interval ones", () => {
        const found = filterWorkouts(BUILT_IN_WORKOUTS, { ...none, query: 'hiit' }, lookups);
        expect(found.map((workout) => workout.id)).toEqual([
            'builtin:cardio-intervals',
            'builtin:tabata',
        ]);
    });

    it('finds every word of a search, anywhere in the workout', () => {
        expect(ids({ query: 'day squat' })).toEqual(['legs']);
        expect(ids({ query: 'day push' })).toEqual([]);
    });

    it('keeps only favourites', () => {
        expect(ids({ favourites: true })).toEqual(['push']);
    });

    it('keeps those working any of the muscles as a main muscle', () => {
        expect(ids({ muscles: ['chest'] })).toEqual(['push']);
        expect(ids({ muscles: ['chest', 'quads'] })).toEqual(['legs', 'push', 'goblet']);
        // The back squat only supports the hamstrings
        expect(ids({ muscles: ['hamstrings'] })).toEqual([]);
    });

    it('keeps those doable with your equipment, with Only what I have on', () => {
        expect(ids({ onlyMine: true })).toEqual(['push', 'sprints', 'stretch']);
        expect(ids({ onlyMine: true, myEquipment: ['kettlebell'] })).toEqual([
            'push',
            'goblet',
            'sprints',
            'stretch',
        ]);
    });

    it("keeps those that can be done with what's had at home, or that need a gym", () => {
        // Sprints is linked to no exercise, so it needs nothing
        expect(ids({ place: 'home' })).toEqual(['push', 'goblet', 'sprints', 'stretch']);
        expect(ids({ place: 'gym' })).toEqual(['legs']);
    });

    it('has a rack at home for someone who trains only there and has one', () => {
        const rack = { myEquipment: ['barbell', 'rack'] as const };
        expect(ids({ ...rack, place: 'home' })).not.toContain('legs');
        expect(ids({ ...rack, place: 'home', trainsAtHome: true })).toContain('legs');
        expect(ids({ ...rack, place: 'gym', trainsAtHome: true })).toEqual([]);
    });

    it('has the ready-made workouts at home or at a gym as their groups are', () => {
        const gym = filterWorkouts(BUILT_IN_WORKOUTS, { ...none, place: 'gym' }, lookups);
        expect(gym.map((w) => w.id)).toEqual(
            BUILT_IN_WORKOUTS.filter((w) => w.group === 'gym').map((w) => w.id)
        );
    });

    it('keeps those as long as any length picked, and none that run until stopped', () => {
        expect(ids({ lengths: ['to-15'] })).toEqual(['push', 'stretch']);
        expect(ids({ lengths: ['to-30', 'to-45'] })).toEqual(['legs', 'goblet']);
        expect(ids({ lengths: ['to-15', 'to-30', 'to-45', 'over-45'] })).not.toContain('sprints');
    });

    it('keeps those that are mostly pushes or pulls', () => {
        expect(ids({ pushPull: ['push'] })).toEqual(['push']);
        expect(ids({ pushPull: ['pull'] })).toEqual([]);
    });

    it('keeps only those passing every filter at once', () => {
        expect(ids({ query: 'squat', onlyMine: true, myEquipment: ['dumbbells'] })).toEqual([
            'goblet',
        ]);
        expect(ids({ place: 'home', lengths: ['to-15'], pushPull: ['push'] })).toEqual(['push']);
        expect(ids({ place: 'gym', lengths: ['to-15'] })).toEqual([]);
    });
});
