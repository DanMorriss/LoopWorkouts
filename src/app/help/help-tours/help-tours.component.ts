import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ActiveRunService } from '../../shared/run/active-run.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { TourService } from '../../tour/tour.service';
import type { WorkoutTourParam } from '../../workout/workout-tour';

/** The ready-made workout Running a workout practises on: no kit, and a rep step to show. */
const PRACTICE_WORKOUT_ID = 'builtin:bodyweight-basics';

/**
 * Help's tours, to take again any time, as rows under the answers: of the app (NAV-8), Create
 * (BLD-17), the workout page (RUN-13), the Plan page (PLN-8) and an exercise's page.
 */
@Component({
    selector: 'app-help-tours',
    imports: [IconComponent],
    template: `
        <section class="help-tours" aria-labelledby="help-section-tours">
            <h3 class="help-tours__heading" id="help-section-tours">Tours</h3>
            <ul class="help-tours__list">
                <li>
                    <button type="button" class="help-tours__tour" (click)="tour.start()">
                        <app-icon>explore</app-icon>
                        Tour of the app
                    </button>
                </li>
                <li>
                    <button type="button" class="help-tours__tour" (click)="tourOfCreate()">
                        <app-icon class="icon-outline">add_circle</app-icon>
                        Making a workout
                    </button>
                </li>
                <li>
                    <button
                        type="button"
                        id="help-tour-workout"
                        class="help-tours__tour"
                        (click)="tourOfWorkout()"
                    >
                        <app-icon>timer</app-icon>
                        Running a workout
                    </button>
                </li>
                <li>
                    <button type="button" class="help-tours__tour" (click)="tourOfPlan()">
                        <app-icon>event</app-icon>
                        Planning your week
                    </button>
                </li>
                <li>
                    <button type="button" class="help-tours__tour" (click)="tourOfExercise()">
                        <app-icon>fitness_center</app-icon>
                        An exercise's page
                    </button>
                </li>
            </ul>
        </section>
    `,
    styleUrl: './help-tours.component.scss',
})
export class HelpToursComponent {
    protected readonly tour = inject(TourService);
    private readonly router = inject(Router);
    private readonly run = inject(ActiveRunService);
    private readonly workouts = inject(WorkoutStore);

    /** Opens Create on a new workout, then its tour (BLD-17), which goes round it as it is. */
    protected async tourOfCreate() {
        if (await this.router.navigateByUrl('/setup')) {
            this.tour.start('create');
        }
    }

    /**
     * Opens the workout page with its tour (RUN-13): on the run going, if there is one, or on
     * a practice run of Bodyweight basics, which the page stops as the tour ends.
     */
    protected async tourOfWorkout() {
        let tour: WorkoutTourParam = 'run';
        if (!this.run.workout()) {
            // The ready-made workouts load when first needed; offline, there's no practice run
            await this.workouts.loadReadyMade().catch(() => undefined);
            const practice = this.workouts.findAnyWorkout(PRACTICE_WORKOUT_ID);
            if (!practice) {
                return;
            }
            this.run.start(practice);
            tour = 'practice';
        }
        void this.router.navigate(['/workout'], { queryParams: { tour } });
    }

    /** Opens the Plan page, then its tour (PLN-8). */
    protected async tourOfPlan() {
        if (await this.router.navigateByUrl('/plan')) {
            this.tour.start('plan');
        }
    }

    /** Opens Back squat's page, which has every part the tour shows, then its tour. */
    protected async tourOfExercise() {
        if (await this.router.navigateByUrl('/exercises/back-squat')) {
            this.tour.start('exercise');
        }
    }
}
