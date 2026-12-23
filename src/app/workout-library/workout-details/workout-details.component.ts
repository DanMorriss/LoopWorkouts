import { DatePipe } from '@angular/common';
import { afterNextRender, Component, computed, ElementRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ActivatedRouteSnapshot, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { describeRounds, formatDuration, markText } from '../../history/history-format';
import { HistoryEntry } from '../../models/history';
import { lastTime } from '../../models/since-last-time';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { exerciseSlug } from '../../models/exercise';
import { isReadyMade, isReadyMadeId, Workout } from '../../models/workout';
import { ReadyMadeBadgeComponent } from '../../shared/components/ready-made-badge/ready-made-badge.component';
import { musclesWorked } from '../../models/workout-muscles';
import { TopBarComponent } from '../../nav/top-bar/top-bar.component';
import { PageSlide } from '../../shared/navigation/page-slide';
import { SwipeBackDirective } from '../../nav/swipe-back.directive';
import { BodyMapComponent } from '../../shared/components/body-map/body-map.component';
import { WorkoutOutlineComponent } from '../../shared/components/workout-outline/workout-outline.component';
import { WorkoutTimeComponent } from '../../shared/components/workout-time/workout-time.component';
import { WorkoutWatchComponent } from '../../shared/components/workout-watch/workout-watch.component';
import { ExerciseStore } from '../../shared/state/exercise-store.service';
import { HistoryStore } from '../../shared/state/history-store.service';
import { injectStartWorkout } from '../../shared/run/start-workout';
import { MakeCopy } from '../../shared/state/make-copy.service';
import { ReadyMadeChanges } from '../../shared/state/ready-made-changes.service';
import { UndoService } from '../../shared/undo/undo.service';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { AddToPlanDialogComponent } from '../../shared/components/add-to-plan-dialog/add-to-plan-dialog.component';
import { injectPlanOnDays } from '../../shared/plan-on-days';
import { PlanStore } from '../../shared/state/plan-store.service';
import { daysPlannedOn, WEEKDAYS } from '../../models/plan';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { FavouriteButtonComponent } from '../favourite-button/favourite-button.component';
import { ReadyMadeAmountsComponent } from './ready-made-amounts/ready-made-amounts.component';
import { SwapExerciseDialogComponent } from '../../shared/components/swap-exercise-dialog/swap-exercise-dialog.component';
import { DetailsSwap } from './details-swap';
import { IconComponent } from '../../shared/components/icon/icon.component';

/** How many of its latest runs it lists. */
const RECENT_RUNS = 5;
/** Add to plan, which focus comes back to. */
const PLAN_BUTTON_ID = 'workout-details-plan';

/**
 * A workout's details (LIB-4), at /library/<its id>, from its card in the library: how long it
 * takes; the Start, to do it now, as its card's play button does; Add to plan, saying which days it's on
 * (PLN-1); the muscles its exercises work, on the body map; its history, with its latest runs linking to them
 * on the Progress page; a heart to make it a favourite; and what's in it, each step and its sets, so it can be read without
 * opening Edit, each exercise sliding in its page. It slides in over Workouts, and back off with
 * ‹ Workouts or a swipe right, with focus back on the card (`?details=<its id>`). From a run of it on
 * Progress (`?run=<the run's id>`), it's ‹ Progress, back to that run.
 */
@Component({
    selector: 'app-workout-details',
    imports: [
        AddToPlanDialogComponent,
        TopBarComponent,
        BodyMapComponent,
        DatePipe,
        FavouriteButtonComponent,
        IconComponent,
        ReadyMadeAmountsComponent,
        ReadyMadeBadgeComponent,
        RouterLink,
        SwapExerciseDialogComponent,
        SwipeBackDirective,
        WorkoutOutlineComponent,
        WorkoutTimeComponent,
        WorkoutWatchComponent,
    ],
    templateUrl: './workout-details.component.html',
    styleUrl: './workout-details.component.scss',
})
export class WorkoutDetailsComponent {
    private readonly exercises = inject(ExerciseStore);
    private readonly history = inject(HistoryStore);
    private readonly settings = inject(SettingsStore);
    private readonly workouts = inject(WorkoutStore);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly slide = inject(PageSlide);
    private readonly makeCopy = inject(MakeCopy);
    private readonly readyMadeChanges = inject(ReadyMadeChanges);
    private readonly undo = inject(UndoService);
    private readonly focusAfterRender = injectFocusAfterRender();
    private readonly plan = inject(PlanStore);
    private readonly planOnDays = injectPlanOnDays();
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    private readonly id = toSignal(
        this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
        { initialValue: '' }
    );

    /**
     * Back to Workouts, with focus on its card; or, from a workout done on Progress
     * (`?run=<its id>`), back to that run there.
     */
    protected readonly back = this.backFrom(this.route.snapshot);
    /** What screen readers hear arriving from Save in Create: "Saved Legs day". */
    protected readonly announcement = signal('');

    constructor() {
        // Just saved in Create (BLD-15), and say so. Focus goes to Edit, where it was left, if
        // the page came back scrolled there; otherwise, new to it, to its title at the top
        const saved = this.route.snapshot.queryParamMap.get('saved');
        if (saved !== null) {
            // A frame on, as the page slide scrolls it back to where it was just after rendering
            afterNextRender(() =>
                requestAnimationFrame(() => {
                    const page = this.host.nativeElement;
                    const edit = page.querySelector<HTMLElement>('.details__edit');
                    const inView =
                        edit && edit.getBoundingClientRect().bottom <= window.innerHeight;
                    (inView ? edit : page.querySelector<HTMLElement>('.details__title'))?.focus({
                        preventScroll: true,
                    });
                    if (!this.sayWhatTheRunDoes(saved)) {
                        this.announcement.set(`Saved ${this.name()}`);
                    }
                })
            );
        }
    }

    /**
     * Saved while it was running (`saved` from Create): whether the run took the change, with
     * a way back to it, as it carries on out of sight. Returns whether there was a run to say
     * it of, as the bar reads it out in place of "Saved".
     */
    private sayWhatTheRunDoes(saved: string): boolean {
        const said = {
            running: "Saved. The workout that's going has the change from here.",
            later: "Saved for next time. The workout that's going carries on as it was.",
        }[saved];
        if (said) {
            this.undo.notify(said, { link: { label: 'Back to workout', url: '/workout' } });
        }
        return !!said;
    }

    /** It, yours or ready-made, or null for a link to one there isn't, such as one deleted since. */
    protected readonly workout = computed(() => this.workouts.findAnyWorkout(this.id()));
    /** A ready-made one, which has its badge and description, and Make a copy for Edit. */
    protected readonly readyMade = computed(() => {
        const workout = this.workout();
        return workout && isReadyMade(workout) ? workout : null;
    });
    /** A ready-made one with your own reps and weights on it, which can be put back. */
    protected readonly changed = computed(() => this.readyMadeChanges.byId().has(this.id()));
    /** Its exercises swapped for others (LIB-14). */
    protected readonly swap = new DetailsSwap(this.workout);
    protected readonly changedText = computed(() =>
        this.swap.from().size
            ? 'With your own exercises, reps and weights.'
            : 'With your own reps and weights.'
    );
    /** Not found yet only because the ready-made workouts are still loading. */
    protected readonly loading = computed(
        () => isReadyMadeId(this.id()) && this.workouts.readyMade().length === 0
    );

    protected readonly name = computed(() => this.workout()?.title.trim() || 'Untitled workout');
    protected readonly muscles = computed(() => {
        const workout = this.workout();
        return musclesWorked(workout ? [workout] : [], (id) => this.exercises.byId(id));
    });
    /** Its runs, newest first, as the history keeps them. */
    private readonly runs = computed(() =>
        this.history.entries().filter((entry) => entry.workoutId === this.id())
    );
    protected readonly timesDone = computed(() => {
        const count = this.runs().length;
        return count === 1 ? 'Done once' : `Done ${count} times`;
    });
    protected readonly recentRuns = computed(() =>
        this.runs()
            .slice(0, RECENT_RUNS)
            .map((entry) => ({
                id: entry.id,
                startedAt: entry.startedAt,
                text: `${describeRounds(entry)} · ${formatDuration(entry.activeSeconds)}`,
                lift: this.liftIn(entry),
            }))
    );
    protected readonly moreRuns = computed(() => this.runs().length > RECENT_RUNS);

    /** A run's first exercise's top set, e.g. "Kettlebell swing 16 kg × 15"; '' with none. */
    private liftIn(entry: HistoryEntry): string {
        const top = lastTime(entry.workoutId, [entry]);
        return top ? `${top.name} ${markText(top.mark, this.settings.weightUnit())}` : '';
    }

    /**
     * An exercise's page, under this workout so it comes back here; none for one that's gone.
     * Opened from the Plan page or Today (`?from=`), it says so, so coming back here still goes
     * back there.
     */
    protected readonly exerciseUrl = (exerciseId: string) => {
        const exercise = this.exercises.byId(exerciseId);
        const from = this.route.snapshot.queryParamMap.get('from');
        const query = from === 'plan' || from === 'home' ? `?from=${from}` : '';
        return exercise ? `/library/${this.id()}/${exerciseSlug(exercise)}${query}` : null;
    };

    /** Where it's planned, "On your plan: Mon, Thu", or nothing when it isn't (PLN-1). */
    protected readonly plannedOn = computed(() => {
        const days = daysPlannedOn(this.plan.plan(), this.id());
        return days.length
            ? `On your plan: ${days.map((day) => WEEKDAYS[day].slice(0, 3)).join(', ')}`
            : '';
    });
    protected readonly planButtonId = PLAN_BUTTON_ID;
    /** Add to plan's dialog is open. */
    protected readonly planning = signal(false);

    /** Plans it on the days chosen in Add to plan, with Undo, focus coming back here. */
    protected planOn(workout: Workout, days: number[]) {
        this.planning.set(false);
        this.planOnDays(workout, days, PLAN_BUTTON_ID);
    }

    protected closePlanning() {
        this.planning.set(false);
        this.focusAfterRender(PLAN_BUTTON_ID);
    }

    /** Starts it, and opens the workout page on it. */
    protected readonly start = injectStartWorkout();

    private backFrom(route: ActivatedRouteSnapshot) {
        const run = route.queryParamMap.get('run');
        if (route.queryParamMap.get('from') === 'plan') {
            // From a planned workout's menu on the Plan page (PLN-1)
            return { url: '/plan', label: 'Plan' };
        }
        if (route.queryParamMap.get('from') === 'home') {
            // From a day of This week on Today (PLN-4)
            return { url: '/home', label: 'Today' };
        }
        return run
            ? { url: `/history?run=${encodeURIComponent(run)}`, label: 'Progress' }
            : { url: `/library?details=${route.paramMap.get('id') ?? ''}`, label: 'Workouts' };
    }

    /** Make a copy of it, and open the copy in Create, coming back to the copy's details. */
    protected copy(workout: Workout) {
        const copy = this.makeCopy.of(workout.id);
        if (copy) {
            this.edit(copy);
        }
    }

    /**
     * Puts a ready-made workout's reps, weights and exercises back as it came, with Undo, which takes focus
     * as the button goes. Undo brings the button back with focus on it; closing the bar moves
     * focus to Make a copy.
     */
    protected resetAmounts(workout: Workout) {
        const swapped = this.swap.from().size > 0;
        const was = this.readyMadeChanges.reset(workout.id);
        if (was) {
            this.undo.offerUndo({
                message: swapped
                    ? `"${this.name()}" is back as it came`
                    : `Reset the reps and weights of "${this.name()}"`,
                undo: () => {
                    this.readyMadeChanges.restore(was);
                    this.focusAfterRender('workout-details-reset');
                },
                dismissed: () => this.focusAfterRender('workout-details-copy'),
            });
        }
    }

    protected edit(workout: Workout) {
        const url = this.router.serializeUrl(
            this.router.createUrlTree(['/setup'], {
                queryParams: { editId: workout.id, from: `/library/${workout.id}` },
            })
        );
        this.slide.navigate(url, 'in');
    }
}
