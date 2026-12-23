import { Component, computed, inject, input } from '@angular/core';
import { MOST_SUGGESTIONS } from '../../models/muscle-balance';
import {
    ROUTINE_HOLD_SECONDS,
    setsToStretchToday,
    stretchOffer,
    trainedToday,
} from '../../models/stretch-routine';
import {
    CarouselComponent,
    SlideDirective,
} from '../../shared/components/carousel/carousel.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PageSlide } from '../../shared/navigation/page-slide';
import { injectStartWorkout } from '../../shared/run/start-workout';
import { ExerciseStore } from '../../shared/state/exercise-store.service';
import { HistoryStore } from '../../shared/state/history-store.service';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { Workout } from '../../models/workout';
import { injectSuggestedWorkouts } from './suggested-workouts';

let nextId = 0;

/**
 * A card with the workouts for the muscles furthest short of their aims in the last seven days
 * (PRG-9), on the history page, the workout summary and Today: the best first, and the next
 * few swiped to (MOST_SUGGESTIONS). Nothing shows with no workout to suggest.
 *
 * On Today (`stretchToday`), after training today, stretches for what it worked come first
 * (PRG-16), until they're done; on a planned day, where the plan says what's next
 * (`suggestWorkouts` off), they're all it shows. Once you've trained today, it says rest is
 * part of it, and the workouts are offered, not pressed: Up for more?
 *
 * On a rest day in a planned week (`restDay`), it's offered, not pressed: resting is fine too.
 * It steers clear of the workout planned next this week and of most of its main muscles, and
 * says so, e.g. "and leaves your Quads and Glutes fresh for Legs day on Thursday".
 *
 * Its title and why open its details, to look at before starting.
 *
 * It's only ever a workout you can do with the equipment you've said you have; with none
 * picked yet, any.
 *
 * It says which muscles in words, not their sets and aims; on Today, the muscles worked this
 * week under it link to the bars on Progress for those.
 */
@Component({
    selector: 'app-suggested-workout',
    imports: [CarouselComponent, IconComponent, SlideDirective],
    template: `
        @if (slideCount()) {
            <section class="suggestion" data-tour="suggestion" [attr.aria-labelledby]="id">
                <h3 class="suggestion__label" [id]="id">{{ heading() }}</h3>
                @if (lead(); as lead) {
                    <p class="suggestion__reason">{{ lead }}</p>
                }
                <app-carousel class="suggestion__slides" label="Suggestions" itemName="Suggestion">
                    @if (stretch(); as offer) {
                        <ng-template appSlide>
                            <div class="suggestion__slide">
                                <p class="suggestion__title">Stretch what you worked</p>
                                <p class="suggestion__reason">
                                    {{ offer.time.text }} for your {{ offer.muscles }}, each held
                                    {{ holdSeconds }} seconds.
                                </p>
                                <button
                                    type="button"
                                    class="btn-main"
                                    [attr.aria-label]="'Start stretches, ' + offer.time.spoken"
                                    (click)="start(offer.workout)"
                                >
                                    Start stretches
                                </button>
                            </div>
                        </ng-template>
                    }
                    @for (suggested of suggestions(); track suggested.workout.id) {
                        <ng-template appSlide>
                            <div class="suggestion__slide">
                                <!-- To look at it first, coming back here -->
                                <a
                                    class="suggestion__open"
                                    draggable="false"
                                    [href]="detailsUrl(suggested.workout)"
                                    (click)="
                                        slide.follow($event, detailsUrl(suggested.workout), 'in')
                                    "
                                >
                                    <span class="suggestion__heading">
                                        <span class="suggestion__title">{{
                                            suggested.workout.title
                                        }}</span>
                                        <app-icon class="suggestion__chevron"
                                            >chevron_right</app-icon
                                        >
                                    </span>
                                    <span class="suggestion__reason">{{ suggested.reason }}</span>
                                </a>
                                <button
                                    type="button"
                                    [class]="offered() ? 'btn-pill' : 'btn-main'"
                                    [attr.data-tour]="$first ? 'suggestion-start' : null"
                                    [attr.aria-label]="'Start ' + suggested.workout.title"
                                    (click)="start(suggested.workout)"
                                >
                                    Start
                                </button>
                            </div>
                        </ng-template>
                    }
                </app-carousel>
            </section>
        }
    `,
    styleUrl: './suggested-workout.component.scss',
})
export class SuggestedWorkoutComponent {
    /**
     * On Today, on a day of a planned week with nothing planned (PLN-2): offered, not pressed,
     * so its Start isn't the page's main button.
     */
    readonly restDay = input(false);
    /** Whether to suggest workouts: on Today, not on a planned day, as the plan says what's next. */
    readonly suggestWorkouts = input(true);
    /** On Today: after training today, stretches for what it worked first (PRG-16). */
    readonly stretchToday = input(false);

    private readonly history = inject(HistoryStore);
    private readonly exercises = inject(ExerciseStore);
    private readonly settings = inject(SettingsStore);
    protected readonly slide = inject(PageSlide);
    protected readonly start = injectStartWorkout();
    private readonly now = Date.now();
    protected readonly id = `suggestion-title-${nextId++}`;

    private readonly suggested = injectSuggestedWorkouts({
        restDay: this.restDay,
        most: computed(() => MOST_SUGGESTIONS),
        now: this.now,
    });
    /** The workouts to suggest, best first, each with why; none where the plan says. */
    protected readonly suggestions = computed(() =>
        this.suggestWorkouts() ? this.suggested() : []
    );

    /** Its details, coming back to Today. */
    protected detailsUrl(workout: Workout): string {
        return `/library/${workout.id}?from=home`;
    }

    /** On Today, stretches for what today's training worked, until they're done. */
    protected readonly stretch = computed(() =>
        this.stretchToday()
            ? stretchOffer(
                  setsToStretchToday(this.history.entries(), this.now),
                  (id) => this.exercises.byId(id),
                  {
                      first: this.settings.eachSideFirst(),
                      switchSeconds: this.settings.switchSidesSeconds(),
                  }
              )
            : null
    );

    protected readonly slideCount = computed(
        () => this.suggestions().length + (this.stretch() ? 1 : 0)
    );

    protected readonly holdSeconds = ROUTINE_HOLD_SECONDS;

    /** Whether a workout's been done today: then rest's as good, and more is offered. */
    private readonly trained = computed(
        () => this.stretchToday() && trainedToday(this.history.entries(), this.now)
    );

    /** On a rest day or after training, the workouts are offered, not pressed. */
    protected readonly offered = computed(() => this.restDay() || this.trained());

    /** After training today, for the stretches and what follows them. */
    protected readonly heading = computed(() => {
        if (this.trained() || this.stretch()) {
            return "You've trained today";
        }
        return this.restDay() ? 'Fancy a workout today?' : 'Suggested next workout';
    });

    /** That resting is fine, before workouts offered rather than pressed. */
    protected readonly lead = computed(() => {
        if (!this.suggestions().length) {
            return null;
        }
        if (this.trained()) {
            // Stretches come first, and more workouts are a swipe away
            return this.stretch()
                ? "Rest is part of it. Swipe if you're up for more."
                : 'Rest is part of it. Up for more?';
        }
        return this.restDay() && !this.stretch()
            ? "Resting is fine too. If you'd like to train:"
            : null;
    });
}
