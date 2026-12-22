import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Workout } from '../models/workout';
import { TourService } from '../tour/tour.service';
import { WorkoutSetupModel } from './step-model';
import { WorkoutSetupForm } from './workout-setup-form';

/** Two exercises with a few sets each, so there's something to join, a rest and Vary each set. */
const EXAMPLE: Workout = {
    id: '',
    updatedAt: 0,
    title: 'Upper body',
    repeats: 1,
    blocks: [
        { id: 'bench-press', name: 'Bench press', weight: 40 },
        { id: 'barbell-row', name: 'Barbell row', weight: 30 },
    ].map(({ id, name, weight }) => ({
        kind: 'group',
        rounds: 3,
        restSeconds: 60,
        steps: [{ kind: 'reps', reps: 10, name, weight, exerciseId: `builtin:${id}` }],
    })),
};

/** The form as it was before the example. */
interface Kept {
    model: WorkoutSetupModel;
    savedState: string;
    expanded: ReadonlySet<number>;
    /** The example's first step, to tell it's still what's in the form. */
    exampleKey: number;
}

/**
 * An example workout in Create's form while the tour of it is on (BLD-17), as an empty one has
 * nothing to join and no rest between sets to show. The page can't be pressed meanwhile, so it
 * can't be changed or saved; as the tour ends, however it ends, the form's back as it was, with
 * any exercise added to it from its page (EXR-12). One for each Create page.
 */
@Injectable()
export class SetupExample {
    private readonly form = inject(WorkoutSetupForm);
    private readonly tour = inject(TourService);
    private readonly kept = signal<Kept | null>(null);
    /** Whether the form has the example in it. */
    readonly shown = computed(() => this.kept() !== null);

    constructor() {
        effect(() => {
            const on = this.tour.isOn('create');
            untracked(() => (on ? this.show() : this.putBack()));
        });
    }

    private show() {
        if (this.kept() || this.form.editingWorkoutId() !== null) {
            return;
        }
        const changed = this.form.hasChanges();
        const example = this.form.rows.fromWorkout(EXAMPLE);
        const [first] = example.steps;
        this.kept.set({
            model: this.form.model(),
            savedState: this.form.savedState(),
            expanded: this.form.view.expandedKeys(),
            exampleKey: first.key,
        });
        this.form.fill(example);
        // The first open, with Join with next under it
        this.form.view.expandedKeys.set(new Set([first.key]));
        // Leaving asks only if there's something of the user's own to lose
        this.form.savedState.set(changed ? '' : JSON.stringify(this.form.model()));
    }

    private putBack() {
        const kept = this.kept();
        this.kept.set(null);
        // Unless another workout's been loaded since, e.g. by the browser's Back
        if (kept && this.form.model().steps[0]?.key === kept.exampleKey) {
            this.form.fill(kept.model);
            this.form.view.expandedKeys.set(kept.expanded);
            this.form.savedState.set(kept.savedState);
        }
    }
}
