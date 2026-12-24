import { EquipmentOf, kettlebellSteps, oneKettlebellWeight } from './kettlebell';
import { lastWeight } from './step-swap';
import { RepSet } from './history';
import { allSteps, RepStep, stepExerciseIds, withEachRepSet, withSteps, Workout } from './workout';
import { KG_PER_LB, WeightUnit, weightToKg } from './weight';

/**
 * A light weight to start each built-in exercise at, in kg (PRG-18), for someone who's never
 * done it: light enough for most people new to it to do 10 good reps, as going up is a turn of
 * the wheel. A barbell's is the whole bar's, 20 kg being an empty one; dumbbells' is each one's;
 * a machine's or a cable's is what's on the stack. By its id.
 *
 * Every exercise counted in reps that's done with a barbell, dumbbells, a kettlebell, a cable or
 * a machine has one, but for a few that are not lifted (NOT_LIFTED in the test, which checks).
 */
const STARTING_KG: Readonly<Record<string, number>> = {
    // Barbell
    'builtin:back-squat': 20,
    'builtin:front-squat': 20,
    'builtin:bench-press': 20,
    'builtin:incline-bench-press': 20,
    'builtin:close-grip-bench-press': 20,
    'builtin:overhead-press': 20,
    'builtin:barbell-row': 20,
    'builtin:romanian-deadlift': 20,
    'builtin:hip-thrust': 20,
    'builtin:good-morning': 20,
    'builtin:deadlift': 40,
    'builtin:sumo-deadlift': 40,
    'builtin:rack-pull': 40,
    'builtin:t-bar-row': 10,
    // A barbell or dumbbells
    'builtin:skull-crusher': 10,
    'builtin:preacher-curl': 10,
    'builtin:shrug': 10,
    // Dumbbells
    'builtin:dumbbell-bench-press': 8,
    'builtin:incline-dumbbell-press': 8,
    'builtin:dumbbell-shoulder-press': 6,
    'builtin:arnold-press': 6,
    'builtin:dumbbell-row': 10,
    'builtin:dumbbell-curl': 8,
    'builtin:hammer-curl': 8,
    'builtin:overhead-triceps-extension': 8,
    'builtin:dumbbell-fly': 6,
    'builtin:lateral-raise': 4,
    'builtin:rear-delt-fly': 4,
    'builtin:dumbbell-lunge': 6,
    'builtin:bulgarian-split-squat': 6,
    // A dumbbell or a kettlebell
    'builtin:goblet-squat': 8,
    'builtin:single-leg-romanian-deadlift': 8,
    'builtin:chainsaw-row': 8,
    'builtin:plank-pull-through': 8,
    // Kettlebell
    'builtin:kettlebell-swing': 12,
    'builtin:kettlebell-romanian-deadlift': 12,
    'builtin:kettlebell-bent-over-row': 12,
    'builtin:kettlebell-sumo-high-pull': 8,
    'builtin:kettlebell-ballistic-row': 8,
    'builtin:half-kneeling-kettlebell-row': 8,
    'builtin:kettlebell-thruster': 8,
    'builtin:kettlebell-clean-and-press': 8,
    'builtin:kettlebell-clean-and-thruster': 8,
    'builtin:kettlebell-snatch': 8,
    'builtin:kettlebell-press': 8,
    'builtin:half-kneeling-kettlebell-press': 8,
    'builtin:kettlebell-floor-press': 8,
    'builtin:kettlebell-curl': 8,
    'builtin:kettlebell-lunge': 8,
    'builtin:kettlebell-reverse-lunge': 8,
    'builtin:kettlebell-pistol-squat': 8,
    'builtin:turkish-get-up': 8,
    'builtin:kettlebell-wood-chop': 8,
    'builtin:kettlebell-halo': 8,
    'builtin:devils-halo': 8,
    'builtin:kettlebell-around-the-world': 8,
    'builtin:kettlebell-around-the-world-dead-stop': 8,
    'builtin:kettlebell-pullover': 8,
    'builtin:kneeling-kettlebell-pullover': 8,
    'builtin:kettlebell-reverse-crunch': 8,
    'builtin:kettlebell-russian-twist': 8,
    // Cable
    'builtin:seated-cable-row': 20,
    'builtin:triceps-pushdown': 10,
    'builtin:straight-arm-pulldown': 10,
    'builtin:cable-curl': 10,
    'builtin:face-pull': 10,
    'builtin:cable-crossover': 5,
    // Machine
    'builtin:lat-pulldown': 20,
    'builtin:leg-press': 40,
    'builtin:hack-squat': 20,
    'builtin:leg-curl': 15,
    'builtin:leg-extension': 15,
    'builtin:seated-calf-raise': 20,
    'builtin:hip-abduction': 20,
    'builtin:hip-adduction': 20,
};

/** What a weight in lb is rounded to, so it's one a gym has: a 20 kg bar is 45 lb. */
const ROUND_LB = 5;

/**
 * The weight to start an exercise at, in kg, one there'd be in `unit`: 8 kg, or 20 lb.
 * Undefined for one that isn't lifted, or of your own.
 */
export function startingWeight(exerciseId: string, unit: WeightUnit): number | undefined {
    const kg = STARTING_KG[exerciseId];
    return kg === undefined || unit === 'kg'
        ? kg
        : weightToKg(Math.round(kg / KG_PER_LB / ROUND_LB) * ROUND_LB, unit);
}

/** What `withStartingWeights()` goes by. */
export interface StartingFrom {
    unit: WeightUnit;
    equipmentOf: EquipmentOf;
    /** An exercise's sets last time, by its id; empty for never. */
    lastSets: (exerciseId: string) => readonly RepSet[];
    /** My kettlebell (PRG-14), in kg; null for none. */
    myKettlebell: number | null;
}

/**
 * `workout` with its rep steps with no weight given one to start at (PRG-18): the exercise's
 * weight last time, or else its starting weight. Only exercises with a starting weight
 * take one, so a pull-up stays as it is; and a step with a weight on any of its sets was set so
 * on purpose, and stays too. A pair (BLD-19) shares the lighter of its two.
 *
 * A kettlebell workout is done with one kettlebell, so its steps take the one weight: the
 * workout's own, yours, or the lightest of their starting weights.
 */
export function withStartingWeights<T extends Pick<Workout, 'blocks'>>(
    workout: T,
    { unit, equipmentOf, lastSets, myKettlebell }: StartingFrom
): T {
    const steps = allSteps(workout);
    const starts = (step: RepStep) =>
        stepExerciseIds(step).flatMap((id) => {
            const weight = startingWeight(id, unit);
            return weight === undefined ? [] : [{ id, weight }];
        });
    const kettlebell = kettlebellSteps(steps, equipmentOf);
    const kettlebells = steps.filter(
        (step, i): step is RepStep => step.kind === 'reps' && kettlebell.has(i)
    );
    const own = oneKettlebellWeight(
        kettlebells.flatMap((step) => (step.sets ?? [step]).map(({ weight }) => weight))
    );
    const lightest = Math.min(...kettlebells.flatMap(starts).map(({ weight }) => weight));
    // Null where it's at two weights, so each step goes by its own exercise
    const oneKettlebell =
        own === null ? null : (own ?? myKettlebell ?? (lightest === Infinity ? null : lightest));

    const weighted = steps.map((step, i) => {
        if (step.kind !== 'reps' || (step.sets ?? [step]).some((set) => set.weight)) {
            return step;
        }
        const from = starts(step);
        if (from.length === 0) {
            return step;
        }
        const weightOf = (set: number) =>
            kettlebell.has(i) && oneKettlebell !== null
                ? oneKettlebell
                : Math.min(
                      ...from.map(({ id, weight }) => lastWeight(lastSets(id), set) ?? weight)
                  );
        let set = 0;
        return withEachRepSet(step, ({ reps }) => ({ reps, weight: weightOf(set++) }));
    });
    return { ...workout, blocks: withSteps(workout.blocks, weighted) };
}
