import { Component, computed, inject } from '@angular/core';
import { RunProgress } from '../../shared/run/run-progress.service';

/**
 * The bar along the top of the workout page (RUN-17): the title, put inside it, over a fill of
 * how much of the workout's done, with the time done and the time left under it. One that runs
 * until stopped has no fill, only the time done.
 */
@Component({
    selector: 'app-workout-progress',
    template: `
        <div class="progress__bar">
            @if (progress.fraction() !== null) {
                <span
                    class="progress__track"
                    role="progressbar"
                    aria-label="Workout done"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    [attr.aria-valuenow]="percent()"
                >
                    <span class="progress__fill" [style.scale]="progress.fraction() + ' 1'"></span>
                </span>
            }
            <ng-content />
        </div>
        <p class="progress__times">
            <span>{{ progress.done() }}</span>
            <span [class.progress__left--nearly-up]="progress.nearlyUp()">{{
                progress.left()
            }}</span>
        </p>
    `,
    styleUrl: './workout-progress.component.scss',
})
export class WorkoutProgressComponent {
    protected readonly progress = inject(RunProgress);
    protected readonly percent = computed(() => Math.round((this.progress.fraction() ?? 0) * 100));
}
