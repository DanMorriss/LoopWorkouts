import { Component, input } from '@angular/core';

/**
 * The glass ball inside the workout's ring, under its face: a picture for each kind of step in
 * each theme, made by tools/build-glass.mjs, as nothing in it changes while a step lasts. All
 * three are there from the start, so the next is loaded before it's needed, and fades in over
 * the last. A window's reflection glides round over them as a step starts.
 */
@Component({
    selector: 'app-workout-ball',
    template: `
        @for (ball of balls; track ball) {
            <div
                class="workout-ball__glass workout-ball__glass--{{ ball }}"
                [class.workout-ball__glass--on]="ball === (phase() ?? 'rest')"
            ></div>
        }
        @for (key of [step()]; track key) {
            <div class="workout-ball__window"></div>
        }
    `,
    styleUrl: './workout-ball.component.scss',
    host: { 'aria-hidden': 'true', '[class.workout-ball--rest]': "phase() === 'rest'" },
})
export class WorkoutBallComponent {
    /** What's running, or null when the workout's finished, which has the rest's blue. */
    readonly phase = input<'work' | 'rest' | 'reps' | null>(null);
    /** Which step it's on: the reflection glides as it changes. */
    readonly step = input.required<string>();

    protected readonly balls = ['work', 'rest', 'reps'] as const;
}
