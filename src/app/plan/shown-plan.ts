import { computed, inject, Service, Signal } from '@angular/core';
import { HistoryEntry } from '../models/history';
import { WeekPlan } from '../models/plan';
import { Workout } from '../models/workout';
import { HistoryStore } from '../shared/state/history-store.service';
import { PlanStore } from '../shared/state/plan-store.service';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { sampleWeek } from '../tour/sample-week';
import { TourService } from '../tour/tour.service';

/**
 * The plan as the Plan page shows it: the real one, but, while the tour of the page is on with
 * nothing planned (PLN-8), an example week, so each stop has its part. Only shown, never saved:
 * it's in none of the stores, and goes as the tour ends, however it ends.
 */
@Service()
export class ShownPlan {
    private readonly planStore = inject(PlanStore);
    private readonly history = inject(HistoryStore);
    private readonly workouts = inject(WorkoutStore);
    private readonly tour = inject(TourService);

    /** The example week while it's shown, or null. */
    private readonly example = computed(() =>
        this.tour.isOn('plan') && !this.planStore.hasPlan() ? sampleWeek(Date.now()) : null
    );
    /** Whether what's shown is the example, not the user's own. */
    readonly sample = computed(() => this.example() !== null);
    readonly plan: Signal<WeekPlan> = computed(() => this.example()?.plan ?? this.planStore.plan());
    /** Whether any workout is planned on any day. */
    readonly hasPlan = computed(() => this.sample() || this.planStore.hasPlan());
    /** What's been done, for where each planned workout is this week. */
    readonly entries: Signal<readonly Pick<HistoryEntry, 'workoutId' | 'startedAt'>[]> = computed(
        () => this.example()?.entries ?? this.history.entries()
    );
    /** Every workout there is, with the example week's while it's shown. */
    readonly allWorkouts: Signal<readonly Workout[]> = computed(() => [
        ...this.workouts.allWorkouts(),
        ...(this.example()?.workouts ?? []),
    ]);
}
