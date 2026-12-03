import { Component, computed, inject } from '@angular/core';
import { workoutToTry } from '../../models/built-in-plans';
import { weekdayOf } from '../../models/plan';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { WorkoutWatchComponent } from '../../shared/components/workout-watch/workout-watch.component';
import { injectStartWorkout } from '../../shared/run/start-workout';
import { HistoryStore } from '../../shared/state/history-store.service';
import { ReadyMadePlans } from '../../shared/state/ready-made-plans.service';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { TourService } from '../../tour/tour.service';
import { PlansForYouComponent } from '../../plan/plans-for-you/plans-for-you.component';
import { injectUsePlanOnToday } from '../use-plan-on-today';

/**
 * Today with no workouts yet (NAV-6): a week to start with, planned for you (PLN-7); "Plan
 * your week" once a workout's been done, as it's no longer getting started. The
 * ready-made plans your equipment allows, swiped between, the best for your goal first, each
 * used in one tap (your week planned with its ready-made workouts); All plans, on their page;
 * or making your own on the Plan page, whose Add offers the ready-made workouts as well as
 * your own. Under them, for those not ready to plan a week, one workout to try first: the best
 * plan's for today, else its first, started there and then. Beside its label, until it's taken
 * or turned down, the tour of the app (NAV-8), small, so Use this plan stays in the first
 * screenful.
 */
@Component({
    selector: 'app-get-started',
    imports: [IconComponent, PlansForYouComponent, WorkoutWatchComponent],
    template: `
        <section class="start" aria-labelledby="get-started-title">
            <div class="start__head">
                <h3 class="start__label" id="get-started-title">{{ title() }}</h3>
                @if (tour.offered()) {
                    <button type="button" class="start__tour" (click)="tour.start()">
                        New here? Take the tour<app-icon class="start__tour-icon"
                            >chevron_right</app-icon
                        >
                    </button>
                }
            </div>
            <p class="start__lead">{{ lead() }}</p>
            <app-plans-for-you [plans]="plans()" (used)="usePlan($event)" />
            @if (toTry(); as workout) {
                <div class="start__try">
                    <p class="start__try-lead" id="get-started-try">
                        Not ready for a week? Try one first:
                    </p>
                    <div class="start__try-row">
                        <app-workout-watch [workout]="workout" />
                        <span class="start__try-name">{{ workout.title }}</span>
                        <button
                            type="button"
                            class="btn-pill start__try-start"
                            aria-describedby="get-started-try"
                            [attr.aria-label]="'Start ' + workout.title"
                            (click)="start(workout)"
                        >
                            Start
                        </button>
                    </div>
                </div>
            }
        </section>
    `,
    styleUrl: './get-started.component.scss',
})
export class GetStartedComponent {
    /** Uses a plan offered, with Undo; the week then takes Get started's place. */
    protected readonly usePlan = injectUsePlanOnToday();
    private readonly settings = inject(SettingsStore);
    private readonly history = inject(HistoryStore);
    private readonly workouts = inject(WorkoutStore);
    protected readonly start = injectStartWorkout();
    protected readonly tour = inject(TourService);

    protected readonly plans = inject(ReadyMadePlans).forYou;

    /**
     * One workout to try before planning a week: the best plan's for today, else its first,
     * as you have it (with any amounts you've changed). Only before the first workout.
     */
    protected readonly toTry = computed(() => {
        const best = this.plans()[0];
        if (this.trained() || !best) {
            return null;
        }
        return this.workouts.findAnyWorkout(workoutToTry(best, weekdayOf(Date.now())).id);
    });

    /** Whether a workout's been done: then it's planning a week, not getting started. */
    private readonly trained = computed(() => this.history.entries().length > 0);

    protected readonly title = computed(() => (this.trained() ? 'Plan your week' : 'Get started'));

    /**
     * What it's offering, and what for: your goal and equipment once there's equipment to go by
     * (given in the setup, with the goal), or else plans that need none, as that's all they are.
     */
    protected readonly lead = computed(() => {
        const start = this.trained()
            ? 'A week of workouts, planned for you.'
            : 'Start with a week of workouts, planned for you.';
        const some = this.plans().length > 1;
        const fit = this.settings.myEquipment().length
            ? some
                ? 'Here are some for your goal and equipment, best first:'
                : "Here's one for your goal and equipment:"
            : some
              ? 'Here are some that need no equipment, best first:'
              : "Here's one that needs no equipment:";
        return `${start} ${fit}`;
    });
}
