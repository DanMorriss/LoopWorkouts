import { Component, computed, inject } from '@angular/core';
import { injectThisWeek } from '../shared/state/this-week';
import { WeekStripComponent } from './week-strip/week-strip.component';
import { NameOfferComponent } from './name-offer/name-offer.component';
import { TourOfferComponent } from './tour-offer/tour-offer.component';
import { MusclesThisWeekComponent } from '../history/muscles-this-week/muscles-this-week.component';
import { SuggestedWorkoutComponent } from '../history/suggested-workout/suggested-workout.component';
import { SettingsStore } from '../shared/state/settings-store.service';
import { PlanStore } from '../shared/state/plan-store.service';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { missedToDoToday, thisWeek, weekdayOf } from '../models/plan';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { PageSlide } from '../shared/navigation/page-slide';

/**
 * Today, where the app opens, greeting you by name (NAV-4) for the time of day, then what to do
 * next (NAV-2): a few workouts for the muscles least worked in the last 7 days (PRG-9), yours or
 * ready-made, so there's no plan to follow unless you want one; after training today, stretches
 * for what it worked (PRG-16) and a word that rest is part of it. Planning a week is a quiet link
 * under them. With a week planned (PLN-4), it comes first, with its workouts due today (PLN-2),
 * and the suggestions only on a day with nothing planned. How the week's going for each muscle
 * is on Progress.
 */
@Component({
    selector: 'app-home',
    imports: [
        TopBarComponent,
        MusclesThisWeekComponent,
        NameOfferComponent,
        SuggestedWorkoutComponent,
        TourOfferComponent,
        WeekStripComponent,
    ],
    templateUrl: './home.component.html',
    styleUrl: './home.component.scss',
})
export class HomeComponent {
    private readonly settings = inject(SettingsStore);
    /** When Home opened: the greeting's for then, not changing under you. */
    private readonly openedAt = new Date();

    private readonly workouts = inject(WorkoutStore);
    private readonly planStore = inject(PlanStore);
    private readonly thisWeek = injectThisWeek();

    protected readonly slide = inject(PageSlide);
    /** Whether anything's planned, of the workouts still there: then the plan says what's next. */
    protected readonly hasPlan = computed(() =>
        this.planStore
            .plan()
            .days.some((day) => day.some((id) => this.workouts.findAnyWorkout(id) !== null))
    );
    /**
     * A day of a planned week with nothing planned on it this week (one moved here this week
     * counts, and one moved off doesn't): a rest day, or a chance to train.
     */
    protected readonly restDay = computed(() => {
        const now = this.openedAt.getTime();
        const week = thisWeek(
            this.planStore.plan(),
            [],
            now,
            (id) => this.workouts.findAnyWorkout(id) !== null
        );
        return this.hasPlan() && week[weekdayOf(now)].length === 0;
    });
    /**
     * On a rest day, training missed this week that Today's week offers to do today: then
     * that's the offer, rather than workouts suggested beside it.
     */
    protected readonly missedToDo = computed(() => {
        const now = this.openedAt.getTime();
        return missedToDoToday(this.thisWeek(now), weekdayOf(now)) !== null;
    });
    /**
     * Whether planned training is still to do today: stretches wait till it's done, rather
     * than coming between workouts.
     */
    protected readonly trainingLeftToday = computed(() => {
        const now = this.openedAt.getTime();
        return this.thisWeek(now)[weekdayOf(now)].some(
            (planned) => planned.status === 'today' && !planned.activeRest
        );
    });
    protected readonly greeting = computed(() => {
        const name = this.settings.name();
        const hello = greetingFor(this.openedAt.getHours());
        return name ? `${hello}, ${name}` : hello;
    });
}

/** "Good morning" from 5am, "Good afternoon" from noon, "Good evening" from 6pm. */
export function greetingFor(hour: number): string {
    if (hour >= 5 && hour < 12) {
        return 'Good morning';
    }
    return hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';
}
