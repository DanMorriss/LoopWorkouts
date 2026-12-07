import { computed, Signal } from '@angular/core';
import {
    applyEach,
    FieldTree,
    maxLength,
    SchemaFn,
    validate,
    ValidationError,
} from '@angular/forms/signals';
import { MAX_EXERCISE_NAME_LENGTH } from '../models/exercise';
import { joinAnd } from '../models/text';
import { WeightUnit } from '../models/weight';
import { allSteps, hasWork, MAX_HEADING_LENGTH } from '../models/workout';
import {
    hasAmount,
    isStep,
    rowHasAmount,
    timeLimitSeconds,
    toBlocks,
    varies,
    WorkoutSetupModel,
} from './step-model';
import { stepNumbers } from './step-text';

/**
 * Create's checks, as the form's schema: names short enough to fit on the workout, some work
 * in it, some reps or time in each set of a step whose sets vary, and some time in a time
 * limit. Weights are shown in `unit`.
 */
export function setupChecks(unit: WeightUnit): SchemaFn<WorkoutSetupModel> {
    return (setup) => {
        // Long enough for a name (or a heading), short enough to fit on the workout
        applyEach(setup.steps, (step) =>
            maxLength(step.name, ({ valueOf }) =>
                valueOf(step.kind) === 'heading' ? MAX_HEADING_LENGTH : MAX_EXERCISE_NAME_LENGTH
            )
        );
        // The wheels only offer valid times, so the one rule is that there's some work
        validate(setup, ({ value }) =>
            hasWork(allSteps({ blocks: toBlocks(value().steps, unit) }))
                ? undefined
                : { kind: 'noTime', message: 'Workout needs a timed step or some reps' }
        );
        // ...that each set of a step whose sets vary has some, if the step's to be kept, saying
        // which steps haven't
        validate(setup, ({ value }) => {
            const steps = value().steps;
            const numbers = stepNumbers(steps);
            const short = steps.flatMap((step, i) =>
                varies(step) &&
                step.setRows.some((row) => !rowHasAmount(step, row)) &&
                step.setRows.some((row) => rowHasAmount(step, row))
                    ? [String(numbers[i])]
                    : []
            );
            if (short.length === 0) {
                return undefined;
            }
            const which =
                short.length === 1 ? `Step ${short[0]} needs` : `Steps ${joinAnd(short)} need`;
            return { kind: 'noSetAmount', message: `${which} some reps or time in each set` };
        });
        // ...and that a time limit has some time in it
        validate(setup, ({ value }) =>
            value().repeatMode === 'time' && timeLimitSeconds(value()) === 0
                ? { kind: 'noTimeLimit', message: 'Time limit needs to be longer than 00:00' }
                : undefined
        );
    };
}

/** The checks' errors that Create shows, each under what it's about. */
export interface SetupErrors {
    noTime: Signal<ValidationError | undefined>;
    noSetAmount: Signal<ValidationError | undefined>;
    noTimeLimit: Signal<ValidationError | undefined>;
    /**
     * Why Start and Save can't be pressed yet, where no error says so: a new workout's empty
     * step, before anything's put in it. Not an error, as nothing's wrong yet.
     */
    startHint: Signal<string | undefined>;
}

/** Each of the checks' errors, as the form's checks find them. */
export function setupErrors(
    form: FieldTree<WorkoutSetupModel>,
    model: Signal<WorkoutSetupModel>
): SetupErrors {
    const error = (kind: string) =>
        computed(() =>
            form()
                .errors()
                .find((each) => each.kind === kind)
        );
    const found = error('noTime');
    // Not until something's been put in a step: a new workout opens with an empty one
    const untouched = computed(() =>
        model()
            .steps.filter(isStep)
            .every((step) => !step.name.trim() && !hasAmount(step))
    );
    return {
        noTime: computed(() => (untouched() ? undefined : found())),
        noSetAmount: error('noSetAmount'),
        noTimeLimit: error('noTimeLimit'),
        startHint: computed(() =>
            untouched() && found() ? 'Give a step some reps or a time to start.' : undefined
        ),
    };
}
