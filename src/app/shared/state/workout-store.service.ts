import { computed, inject, Service, signal } from '@angular/core';
import {
    allSteps,
    asOneGroup,
    Block,
    copyOf,
    hasWork,
    isReadyMadeId,
    MAX_HEADING_LENGTH,
    MAX_HEADINGS,
    MAX_REPEATS,
    MAX_REPS,
    MAX_STEP_SECONDS,
    MAX_TIME_LIMIT_SECONDS,
    MAX_SWITCH_SECONDS,
    RunSides,
    DEFAULT_RUN_SIDES,
    isPairedExercise,
    RepSetAmount,
    RepStep,
    ReadyMadeWorkout,
    Step,
    TimedSetAmount,
    TimedStep,
    UNTIL_STOPPED,
    Workout,
    WorkoutFields,
    withSoloRest,
    withSteps,
} from '../../models/workout';
import type { BuiltInWorkout } from '../../models/built-in-workouts';
import { isActiveRest } from '../../models/active-rest';
import { STRETCH_ROUTINE_ID } from '../../models/built-in-stretches';
import { MAX_WEIGHT_KG } from '../../models/weight';
import { isLoggedSet, isTimedSet, RepSet } from '../../models/history';
import { StepSwap, swappedStep } from '../../models/step-swap';
import { StepSkip } from '../../models/workout-state';
import { NO_LATER, readLater, RunLater } from '../../models/later';
import { Deletion, inOrder, LibraryOrder, newId } from '../../models/sync';
import { DeletionStore } from './deletion-store.service';
import { ReadyMadeChanges } from './ready-made-changes.service';
import { Exercise } from '../../models/exercise';
import { withAmounts } from '../../models/ready-made-change';
import { exerciseIn, withKeptSwaps } from '../../models/kept-swap';
import { SyncClock } from './sync-clock.service';
import { ExerciseStore } from './exercise-store.service';
import { linkSteps } from '../../models/exercise-links';
import { LEGACY_WORKOUT_IDS_KEY, migrateSavedData, renameActiveRunKeys } from './migrate';

@Service()
export class WorkoutStore {
    private readonly deletions = inject(DeletionStore);
    private readonly clock = inject(SyncClock);
    private readonly exercises = inject(ExerciseStore);
    private readonly readyMadeChanges = inject(ReadyMadeChanges);
    private _workouts = signal<Workout[]>([]);
    private readonly _builtIns = signal<readonly BuiltInWorkout[]>([]);
    private _movedAt = signal(readMovedAt());
    private _activeWorkout = signal<Workout | null>(null);
    private _activeWorkoutStartedAt = signal<number | null>(null);
    private _activeWorkoutPausedAt = signal<number | null>(null);
    private _activeRunStartedAt = signal<number | null>(null);
    private _activeRepStepsDone = signal(0);
    private _activeRepMs = signal(0);
    private _activeSets = signal<RepSet[]>([]);
    private _activeSides = signal<RunSides>(DEFAULT_RUN_SIDES);
    private _activeSwaps = signal<StepSwap[]>([]);
    private _activeSkips = signal<StepSkip[]>([]);
    private _activeWaitToStart = signal(false);
    private _activeWaitsPassed = signal(0);
    private _activeLastSetPassed = signal(false);
    private _activeLater = signal<RunLater>(NO_LATER);

    /** Your own workouts, which are your data: saved, backed up and synced. */
    readonly workouts = computed(() => this._workouts());

    private readyMadeLoading: Promise<void> | null = null;

    /**
     * Loads the ready-made workouts (LIB-6), if they aren't here yet. They're not in the first
     * download, and as they bring the built-in exercises with them, only the pages that show
     * or plan workouts ask for them (`readyMadeLoaded` in app.routes.ts), or a run of one this
     * tab had going. Failing (e.g. offline), it can be tried again.
     */
    loadReadyMade(): Promise<void> {
        this.readyMadeLoading ??= import('../../models/built-in-workouts').then(
            ({ BUILT_IN_WORKOUTS }) => {
                this._builtIns.set(BUILT_IN_WORKOUTS);
                this.restoreReadyMadeRun();
            },
            (error: unknown) => {
                this.readyMadeLoading = null;
                throw error;
            }
        );
        return this.readyMadeLoading;
    }

    /** The ready-made workouts, used as they are but with your own reps, weights and swaps on them. */
    readonly readyMade = computed<ReadyMadeWorkout[]>(() => {
        const changes = this.readyMadeChanges.byId();
        return this._builtIns().map((workout) => ({
            ...withAmounts(
                this.withSwaps(workout),
                changes.get(workout.id)?.steps ?? [],
                changes.get(workout.id)?.rests ?? []
            ),
            updatedAt: 0,
        }));
    });

    /** A ready-made workout with the exercises you've swapped in it (LIB-14), as they're named now. */
    private withSwaps<T extends Workout | BuiltInWorkout>(workout: T): T {
        const swaps = this.readyMadeChanges.byId().get(workout.id)?.swaps ?? [];
        return withKeptSwaps(workout, swaps, (id) => this.exercises.byId(id)?.name);
    }

    /** The exercise a step of a ready-made workout came with; undefined for one of yours. */
    cameWith(workoutId: string, stepIndex: number, then = false) {
        const original = this._builtIns().find((builtIn) => builtIn.id === workoutId);
        return original && exerciseIn(allSteps(original)[stepIndex], then);
    }

    /** Every workout there is to start or plan: yours, then the ready-made ones. */
    readonly allWorkouts = computed<Workout[]>(() => [...this._workouts(), ...this.readyMade()]);
    /** The library's order, to sync with other copies (see `mergeLibraryOrder()`). */
    readonly libraryOrder = computed<LibraryOrder>(() => ({
        ids: this._workouts().map((workout) => workout.id),
        updatedAt: this._movedAt(),
    }));
    readonly activeWorkout = computed(() => this._activeWorkout());
    /** When the active workout was started, in ms since the epoch. Moves forward on resume. */
    readonly activeWorkoutStartedAt = computed(() => this._activeWorkoutStartedAt());
    /** When the active workout was paused, in ms since the epoch, or null while it runs. */
    readonly activeWorkoutPausedAt = computed(() => this._activeWorkoutPausedAt());
    readonly isPaused = computed(() => this._activeWorkoutPausedAt() !== null);
    /**
     * When the current run really began, in ms since the epoch. Unlike `activeWorkoutStartedAt`
     * it doesn't move on resume, so it identifies the run and dates it in the history.
     */
    readonly activeRunStartedAt = computed(() => this._activeRunStartedAt());
    /** How many rep steps of the current run have been done, across all its rounds. */
    readonly activeRepStepsDone = computed(() => this._activeRepStepsDone());
    /**
     * Time spent on rep steps done so far, in ms. Done takes it off the countdown's clock
     * (see `finishRepStep()`), so the history adds it back to the time spent.
     */
    readonly activeRepMs = computed(() => this._activeRepMs());
    /** Timed steps and rests skipped part-way in the current run (RUN-12), in order. */
    readonly activeSkips = computed(() => this._activeSkips());
    /**
     * The run's real time less its clock, in ms: the time on rep steps done, which Done takes
     * off the clock, less the time skipped, which Skip adds to it. Negative when more was
     * skipped. A time limit counts the clock plus this, so the time a skip saves is more
     * rounds.
     */
    readonly activeOffClockMs = computed(
        () =>
            this._activeRepMs() +
            this._activeLater().ms -
            this._activeSkips().reduce((total, skip) => total + skip.skippedMs, 0)
    );
    /** Exercises skipped in the current run to do later, and those done later (RUN-16). */
    readonly activeLater = computed(() => this._activeLater());
    /**
     * The sets of rep steps done so far in the current run, in order. Its timed sets are
     * worked out from the clock (see `ActiveRunService.sets`).
     */
    readonly activeSets = computed(() => this._activeSets());
    /**
     * Exercises swapped for others in the current run (RUN-11), in the order they were
     * swapped. The saved workout keeps its own (see `ActiveRunService.running`).
     */
    readonly activeSwaps = computed(() => this._activeSwaps());
    /**
     * How the current run does exercises each side, from the settings when it started: kept
     * with the run, so changing them mid-workout can't move its clock.
     */
    readonly activeSides = computed(() => this._activeSides());
    /**
     * Whether the current run waits for Start after long rests (see `nextWait()`), from the
     * settings when it started: kept with the run, as turning it off mid-wait would otherwise
     * move the clock on by the wait.
     */
    readonly activeWaitToStart = computed(() => this._activeWaitToStart());
    /**
     * How far into the run the waits for Start are behind it: those before this position (as
     * `runPosition()` counts) were started, or skipped past.
     */
    readonly activeWaitsPassed = computed(() => this._activeWaitsPassed());
    /**
     * Skip was pressed on "How many reps?", for the set time ran out in (RUN-8), so it isn't
     * asked again, even after a reload.
     */
    readonly activeLastSetPassed = computed(() => this._activeLastSetPassed());

    constructor() {
        renameActiveRunKeys();
        this._workouts.set(this.loadWorkouts());
        const active = this.loadActiveWorkout();
        if (active) {
            this.restoreRun(active);
        } else if (isReadyMadeId(sessionStorage.getItem('activeWorkoutId') ?? '')) {
            // The run bar shows on every page, so a ready-made run carries on wherever it reloads
            this.loadReadyMade().catch(() => undefined);
        }
    }

    /** A run of a ready-made workout carries on after a reload once they've loaded. */
    private restoreReadyMadeRun() {
        const savedId = sessionStorage.getItem('activeWorkoutId') ?? '';
        const workout = isReadyMadeId(savedId) ? this.findAnyWorkout(savedId) : null;
        if (workout && !this._activeWorkout()) {
            this.restoreRun(workout);
        }
    }

    /** Takes up the run of `workout` this tab had going, from where it was saved. */
    private restoreRun(workout: Workout) {
        this._activeWorkout.set(this.asItRan(workout));
        const startedAt = this.loadActiveWorkoutStartedAt();
        this._activeWorkoutStartedAt.set(startedAt);
        this._activeWorkoutPausedAt.set(this.loadActiveWorkoutPausedAt(startedAt));
        // Runs from before this was saved fall back to the (possibly resumed) start time
        const runStart = Number(sessionStorage.getItem('activeRunStartedAt'));
        this._activeRunStartedAt.set(
            Number.isFinite(runStart) && runStart > 0 && runStart <= startedAt
                ? runStart
                : startedAt
        );
        this._activeRepStepsDone.set(readCount(sessionStorage.getItem('activeRepStepsDone')));
        this._activeRepMs.set(readCount(sessionStorage.getItem('activeRepMs')));
        this._activeSets.set(readSets(sessionStorage.getItem('activeSets')));
        this._activeSides.set(readSides(sessionStorage.getItem('activeSides')));
        this._activeSwaps.set(readSwaps(sessionStorage.getItem('activeSwaps')));
        this._activeSkips.set(readSkips(sessionStorage.getItem('activeSkips')));
        this._activeWaitToStart.set(sessionStorage.getItem('activeWaitToStart') === 'true');
        this._activeWaitsPassed.set(readCount(sessionStorage.getItem('activeWaitsPassed')));
        this._activeLastSetPassed.set(sessionStorage.getItem('activeLastSetPassed') === 'true');
        this._activeLater.set(readLater(sessionStorage.getItem('activeLater')));
    }

    private loadWorkouts(): Workout[] {
        migrateSavedData();
        const savedWorkouts = localStorage.getItem('workouts');
        if (!savedWorkouts) {
            return [];
        }

        // Corrupted or unexpected data shouldn't stop the app from starting,
        // so drop anything that isn't a usable workout
        try {
            const parsed: unknown = JSON.parse(savedWorkouts);
            return Array.isArray(parsed)
                ? parsed.map((item) => readWorkout(item)).filter((workout) => workout !== null)
                : [];
        } catch {
            return [];
        }
    }

    /**
     * The run's own copy of `workout`, as it was running (see `setRunning()`), as the saved one
     * may have been changed since in ways the run couldn't take (see `canTakeEdit()`). The
     * saved one for a run from before copies were kept.
     */
    private asItRan(workout: Workout): Workout {
        return this.runCopy(workout.id) ?? workout;
    }

    /** The run's own copy of the workout with id `id` (see `setRunning()`), if it has one. */
    private runCopy(id: string): Workout | null {
        try {
            const copy = readWorkout(JSON.parse(sessionStorage.getItem('activeWorkout') ?? 'null'));
            return copy?.id === id ? copy : null;
        } catch {
            return null;
        }
    }

    /** The workout as this run has it, kept for the tab so a reload carries on with it. */
    private setRunning(workout: Workout) {
        this._activeWorkout.set(workout);
        sessionStorage.setItem('activeWorkout', JSON.stringify(workout));
    }

    // The active workout and its start time are remembered per tab, so refreshing
    // the workout page carries on where it was
    private loadActiveWorkout(): Workout | null {
        const savedId = sessionStorage.getItem('activeWorkoutId');
        if (!savedId) {
            return null;
        }
        // The stretches after a workout are never saved, so they run from the run's own copy
        if (savedId === STRETCH_ROUTINE_ID) {
            return this.runCopy(savedId);
        }
        // A run started before workouts had random ids still has its old number
        return (
            this.findWorkoutById(savedId) ?? this.findWorkoutById(legacyWorkoutId(savedId) ?? '')
        );
    }

    private loadActiveWorkoutStartedAt(): number {
        const savedStart = Number(sessionStorage.getItem('activeWorkoutStartedAt'));
        const now = Date.now();
        // Fall back to starting now if the saved time is missing or impossible
        return Number.isFinite(savedStart) && savedStart > 0 && savedStart <= now
            ? savedStart
            : now;
    }

    // A saved pause only counts if it falls between the start and now; otherwise the workout runs
    private loadActiveWorkoutPausedAt(startedAt: number): number | null {
        const saved = sessionStorage.getItem('activeWorkoutPausedAt');
        const pausedAt = Number(saved);
        return saved !== null && pausedAt >= startedAt && pausedAt <= Date.now() ? pausedAt : null;
    }

    /** Saves a new workout, its named steps linked to exercises (see `linkSteps()`). */
    addWorkout(workout: WorkoutFields): Workout {
        const newWorkout: Workout = {
            ...workout,
            blocks: this.linked(workout.blocks),
            id: newId(),
            updatedAt: this.clock.now(),
        };
        this._workouts.update((workouts) => [...workouts, newWorkout]);
        this.saveWorkouts();
        return newWorkout;
    }

    /**
     * Adds workouts from a version 1 backup, whose ids were only unique on their device, so a
     * workout is matched on what it is instead: one the same as a workout already here (title,
     * steps and rounds) is skipped, and any other is added. Their ids are new ones given when
     * the backup was read (see `upgradeWorkout()`). Returns how many were added.
     */
    importWorkouts(imported: readonly Workout[]): number {
        let added = 0;
        for (const workout of imported) {
            if (this._workouts().some((existing) => sameWorkout(existing, workout))) {
                continue;
            }
            this._workouts.update((workouts) => [...workouts, workout]);
            added++;
        }
        if (added > 0) {
            this.saveWorkouts();
        }
        return added;
    }

    /**
     * Merges workouts from another copy (a version 2 backup), by id: the most recent change to
     * each wins, and a deletion there removes a workout here that hasn't changed since. A workout
     * deleted here doesn't come back unless it changed there after.
     */
    mergeWorkouts(workouts: readonly Workout[], deletedThere: readonly Deletion[]) {
        return this.deletions.merge(
            'workout',
            this._workouts(),
            workouts,
            deletedThere,
            (records) => {
                this._workouts.set(records);
                this.saveWorkouts();
            }
        );
    }

    deleteWorkout(workoutId: string) {
        const deleted = this.findWorkoutById(workoutId);
        const updatedWorkoutList = this._workouts().filter((workout) => workout.id !== workoutId);
        this._workouts.set(updatedWorkoutList);
        this.saveWorkouts();
        this.deletions.add({
            kind: 'workout',
            id: workoutId,
            deletedAt: this.clock.now(deleted?.updatedAt),
        });
    }

    /**
     * Puts a deleted workout back where it was in the library, e.g. on Undo. It's dated now,
     * as putting it back is a change made after the deletion, which may have reached other
     * devices already.
     */
    restoreWorkout(workout: Workout, index: number) {
        if (this.findWorkoutById(workout.id)) {
            return;
        }
        const deletedAt = this.deletions.deletedAt('workout', workout.id);
        this.deletions.remove('workout', workout.id);
        this._workouts.update((workouts) => [
            ...workouts.slice(0, index),
            { ...workout, updatedAt: this.clock.now(Math.max(workout.updatedAt, deletedAt ?? 0)) },
            ...workouts.slice(index),
        ]);
        this.saveWorkouts();
    }

    /**
     * Takes another copy's library order if a workout was moved there more recently than here:
     * the workouts it lists go in its order, and any others after them. Returns whether the
     * order here changed.
     */
    mergeLibraryOrder(order: LibraryOrder): boolean {
        if (order.updatedAt <= this._movedAt()) {
            return false;
        }
        this.saveMovedAt(order.updatedAt);
        const workouts = inOrder(this._workouts(), order.ids);
        if (workouts.every((workout, i) => workout === this._workouts()[i])) {
            return false;
        }
        this._workouts.set(workouts);
        this.saveWorkouts();
        return true;
    }

    /** One of your own workouts, which can be changed or deleted. */
    findWorkoutById(workoutId: string): Workout | null {
        return this._workouts().find((workout) => workout.id === workoutId) ?? null;
    }

    /** Any workout, yours or ready-made, to start, plan or show. */
    findAnyWorkout(workoutId: string): Workout | null {
        return this.allWorkouts().find((workout) => workout.id === workoutId) ?? null;
    }

    /** Whether a workout, yours or ready-made, is active rest (see `isActiveRest`). */
    isActiveRest(workoutId: string): boolean {
        const workout = this.findAnyWorkout(workoutId);
        return workout !== null && isActiveRest(workout);
    }

    /**
     * Make a copy of a workout, yours or ready-made (LIB-2, LIB-6): a workout of your own, "Legs
     * day (copy)", to change, leaving the one it's a copy of as it is. Null if there's no such
     * workout.
     */
    copyWorkout(workoutId: string): Workout | null {
        const workout = this.findAnyWorkout(workoutId);
        if (!workout) {
            return null;
        }
        const title = workout.title.trim() || 'Untitled workout';
        return this.addWorkout({ ...copyOf(workout), title: `${title} (copy)` });
    }

    updateWorkout(workoutId: string, workoutUpdate: WorkoutFields): Workout | null {
        const existingWorkout = this.findWorkoutById(workoutId);
        if (!existingWorkout) {
            return null;
        }

        const updatedWorkout: Workout = {
            ...workoutUpdate,
            blocks: this.linked(workoutUpdate.blocks),
            id: workoutId,
            updatedAt: this.clock.now(existingWorkout.updatedAt),
        };

        this._workouts.update((workouts) =>
            workouts.map((workout) => (workout.id === workoutId ? updatedWorkout : workout))
        );
        this.saveWorkouts();
        return updatedWorkout;
    }

    /**
     * An exercise of your own has been renamed (EXR-3): the steps linked to it take its new
     * name, in every saved workout and the one running.
     */
    renameExerciseSteps(exerciseId: string, name: string) {
        const renamed = (workout: Workout): Workout => {
            const steps = allSteps(workout);
            // Each step that's it, or whose pair's second is (BLD-19)
            const withName = (step: Step): Step => {
                const own = step.exerciseId === exerciseId ? { ...step, name } : step;
                return own.kind === 'reps' && own.then?.exerciseId === exerciseId
                    ? { ...own, then: { ...own.then, name } }
                    : own;
            };
            const changed = steps.map(withName);
            if (changed.every((step, i) => JSON.stringify(step) === JSON.stringify(steps[i]))) {
                return workout;
            }
            const blocks = withSteps(workout.blocks, changed);
            return { ...workout, blocks, updatedAt: this.clock.now(workout.updatedAt) };
        };
        const workouts = this._workouts().map(renamed);
        if (workouts.some((workout, i) => workout !== this._workouts()[i])) {
            this._workouts.set(workouts);
            this.saveWorkouts();
        }
        const active = this._activeWorkout();
        if (active) {
            this.setRunning(renamed(active));
        }
    }

    /**
     * Makes `workout` the active workout and starts it from the beginning, doing exercises
     * each side as `sides` says (the settings, as they are now).
     */
    setActiveWorkout(workout: Workout, sides: RunSides = DEFAULT_RUN_SIDES, waitToStart = false) {
        const startedAt = Date.now();
        this.setRunning(workout);
        this._activeSides.set(sides);
        sessionStorage.setItem('activeSides', JSON.stringify(sides));
        this._activeWaitToStart.set(waitToStart);
        sessionStorage.setItem('activeWaitToStart', String(waitToStart));
        this._activeWorkoutStartedAt.set(startedAt);
        sessionStorage.setItem('activeWorkoutId', String(workout.id));
        sessionStorage.setItem('activeWorkoutStartedAt', String(startedAt));
        this._activeWorkoutPausedAt.set(null);
        this._activeRunStartedAt.set(startedAt);
        sessionStorage.setItem('activeRunStartedAt', String(startedAt));
        sessionStorage.removeItem('activeWorkoutPausedAt');
        this.clearStepsDone();
        this.setSwaps([]);
    }

    /** Swaps a step's exercise for another, for the rest of this run (RUN-11). */
    swapActiveStep(swap: StepSwap) {
        this.setSwaps([...this._activeSwaps(), swap]);
    }

    /** The step's latest swap as it runs now, e.g. its reps or weight changed mid-workout. */
    updateActiveSwap(step: number, swapped: Step) {
        const swaps = this._activeSwaps();
        const last = swaps.map((swap) => swap.step).lastIndexOf(step);
        if (last >= 0) {
            this.setSwaps(swaps.map((swap, i) => (i === last ? { ...swap, swapped } : swap)));
        }
    }

    /**
     * The running workout, saved with changes it can take part-way (see `canTakeEdit()`), runs
     * as `edited` from here, with `swaps` keeping the sets done before as they were.
     */
    takeActiveEdit(edited: Workout, swaps: readonly StepSwap[]) {
        this.setRunning(edited);
        if (swaps.length > 0) {
            this.setSwaps([...this._activeSwaps(), ...swaps]);
        }
    }

    /** Takes back the latest swap, e.g. with Undo. */
    undoActiveSwap() {
        this.setSwaps(this._activeSwaps().slice(0, -1));
    }

    private setSwaps(swaps: StepSwap[]) {
        this._activeSwaps.set(swaps);
        if (swaps.length > 0) {
            sessionStorage.setItem('activeSwaps', JSON.stringify(swaps));
        } else {
            sessionStorage.removeItem('activeSwaps');
        }
    }

    /**
     * Done on a rep step: the workout moves on to the next step. `waitedMs` is how long the
     * clock ran on past the rep step while it was being done; the start time moves forward
     * by that much, so the countdown picks up exactly where the rep step began. `set` is
     * what was done, logged for the history; none for a rep step skipped (RUN-12).
     */
    finishRepStep(waitedMs: number, set?: RepSet) {
        // Done straight from a pause carries on running
        const waited = this.moveStart(Math.max(0, waitedMs));
        if (waited === null) {
            return;
        }
        this._activeRepStepsDone.update((done) => done + 1);
        sessionStorage.setItem('activeRepStepsDone', String(this._activeRepStepsDone()));
        this.addRepMs(waited);
        if (set) {
            this.addActiveSet(set);
        }
    }

    /**
     * Moves the start time on by `ms` (back, for less than 0), as the clock is let past
     * something it held at, from a pause too, which it ends. Returns how far, in whole ms, or
     * null with no run. Done, Skip, Start and a step done later all do.
     */
    private moveStart(ms: number, resume = true): number | null {
        const startedAt = this._activeWorkoutStartedAt();
        if (!this._activeWorkout() || startedAt === null) {
            return null;
        }
        if (resume) {
            this.resume();
        }
        const moved = Math.round(ms);
        const movedStart = this._activeWorkoutStartedAt()! + moved;
        this._activeWorkoutStartedAt.set(movedStart);
        sessionStorage.setItem('activeWorkoutStartedAt', String(movedStart));
        return moved;
    }

    private addRepMs(ms: number) {
        this._activeRepMs.update((total) => total + ms);
        sessionStorage.setItem('activeRepMs', String(this._activeRepMs()));
    }

    /**
     * Skip on a timed step or rest (RUN-12): the workout moves on to the next step. The start
     * time moves back by what was left of it, so the clock is at its end.
     */
    skipStep(skip: StepSkip) {
        if (skip.skippedMs <= 0 || this.moveStart(-skip.skippedMs) === null) {
            return;
        }
        this._activeSkips.update((skips) => [...skips, skip]);
        sessionStorage.setItem('activeSkips', JSON.stringify(this._activeSkips()));
    }

    /**
     * Start on a timed exercise waiting for it (see `nextWait()`), or Skip past it: the clock
     * starts it now, its start time moving on by `waitedMs`, how long the clock ran on past it
     * while it waited, as Done does on a rep step. It's behind the run from here, at `position`.
     */
    passWait(position: number, waitedMs: number) {
        // Start straight from a pause carries on running
        if (this.moveStart(Math.max(0, waitedMs)) === null) {
            return;
        }
        this._activeWaitsPassed.set(position + 1);
        sessionStorage.setItem('activeWaitsPassed', String(position + 1));
    }

    /**
     * The clock let past where it held by `ms`, with nothing done: e.g. at the finish, while
     * the run asked about exercises put aside (RUN-16).
     */
    passHeld(ms: number) {
        this.moveStart(Math.max(0, ms));
    }

    /** What's put aside to do later and picked to do next changes (RUN-16). */
    setActiveLater(later: RunLater) {
        if (!this._activeWorkout()) {
            return;
        }
        this._activeLater.set(later);
        sessionStorage.setItem('activeLater', JSON.stringify(later));
    }

    /**
     * A step done later has ended (RUN-16), as `later` now has it: the start time moves on by
     * `ms`, the time it took, as Done does on a rep step, so the clock picks up where it held.
     * With `rep`, that's time on a rep step, logged as `set`; otherwise it's the later steps'
     * own. With `resume`, from a pause, it carries on running, as Done and Skip do.
     */
    passLater(
        ms: number,
        later: RunLater,
        done: { set?: RepSet; rep?: boolean; resume?: boolean }
    ) {
        const waited = this.moveStart(Math.max(0, ms), done.resume);
        if (waited === null) {
            return;
        }
        if (done.rep) {
            this.addRepMs(waited);
        }
        this.setActiveLater(done.rep ? later : { ...later, ms: later.ms + waited });
        if (done.set) {
            this.addActiveSet(done.set);
        }
    }

    /** The set time ran out in is left out of the run: see activeLastSetPassed. */
    passLastSet() {
        if (!this._activeWorkout()) {
            return;
        }
        this._activeLastSetPassed.set(true);
        sessionStorage.setItem('activeLastSetPassed', 'true');
    }

    /** Adds a set without moving the workout on, e.g. the one time ran out in. */
    addActiveSet(set: RepSet) {
        if (!this._activeWorkout()) {
            return;
        }
        this._activeSets.update((sets) => [...sets, set]);
        sessionStorage.setItem('activeSets', JSON.stringify(this._activeSets()));
    }

    /** Corrects a set already done, e.g. its reps or weight changed on the summary. */
    updateActiveSet(index: number, set: RepSet) {
        if (!this._activeSets()[index]) {
            return;
        }
        this._activeSets.update((sets) =>
            sets.map((existing, i) => (i === index ? set : existing))
        );
        sessionStorage.setItem('activeSets', JSON.stringify(this._activeSets()));
    }

    private clearStepsDone() {
        this._activeRepStepsDone.set(0);
        this._activeRepMs.set(0);
        this._activeSets.set([]);
        this._activeSkips.set([]);
        this._activeWaitsPassed.set(0);
        this._activeLastSetPassed.set(false);
        this._activeLater.set(NO_LATER);
        sessionStorage.removeItem('activeLater');
        sessionStorage.removeItem('activeWaitsPassed');
        sessionStorage.removeItem('activeLastSetPassed');
        sessionStorage.removeItem('activeRepStepsDone');
        sessionStorage.removeItem('activeRepMs');
        sessionStorage.removeItem('activeSets');
        sessionStorage.removeItem('activeSkips');
    }

    /**
     * Replaces one step of the running workout, e.g. its reps or weight changed mid-workout,
     * and of the saved workout too, so it starts from there next time. `stepIndex` is its
     * place in `allSteps()`. Of a ready-made workout, only a rep step's reps and weight are
     * kept (ReadyMadeChanges). One swapped for good since the run began (LIB-14) stays swapped.
     */
    updateActiveStep(stepIndex: number, step: Step) {
        const workout = this._activeWorkout();
        const steps = workout ? allSteps(workout) : [];
        if (!workout || !steps[stepIndex]) {
            return;
        }
        this.setRunning({
            ...workout,
            blocks: withSteps(
                workout.blocks,
                steps.map((existing, i) => (i === stepIndex ? step : existing))
            ),
            updatedAt: this.clock.now(workout.updatedAt),
        });
        this.updateSavedStep(stepIndex, step);
    }

    /**
     * Changes a step of the running workout as saved, for next time, but not of this run, e.g.
     * a timed exercise made longer on the summary, which would move the run's clock.
     */
    updateSavedStep(stepIndex: number, step: Step) {
        const workoutId = this._activeWorkout()?.id;
        if (workoutId === undefined) {
            return;
        }
        const saved = this.findWorkoutById(workoutId);
        if (!saved) {
            this.setReadyMadeStep(workoutId, stepIndex, step);
            return;
        }
        if (!swappedSince(step, allSteps(saved)[stepIndex])) {
            this.setStep(saved, stepIndex, step);
        }
    }

    /**
     * Keeps a step swapped mid-workout (RUN-11) for next time: its exercise, reps and weight as
     * they are in the run, on the saved workout or, of a ready-made one, as a swap of its own.
     */
    keepSwappedStep(stepIndex: number, step: Step) {
        const workoutId = this._activeWorkout()?.id ?? '';
        const saved = this.findWorkoutById(workoutId);
        if (saved) {
            this.setStep(saved, stepIndex, step);
            return;
        }
        for (const then of [false, true]) {
            const to = exerciseIn(step, then);
            if (to) {
                this.swapExercise(workoutId, stepIndex, to, [], then);
            }
        }
        this.setReadyMadeStep(workoutId, stepIndex, step);
    }

    /** Changes a step of one of your own workouts, `stepIndex` being its place in `allSteps()`. */
    private setStep(saved: Workout, stepIndex: number, step: Step) {
        const steps = allSteps(saved);
        if (!steps[stepIndex]) {
            return;
        }
        const updated: Workout = {
            ...saved,
            blocks: withSteps(
                saved.blocks,
                steps.map((existing, i) => (i === stepIndex ? step : existing))
            ),
            updatedAt: this.clock.now(saved.updatedAt),
        };
        this._workouts.update((workouts) => workouts.map((t) => (t.id === saved.id ? updated : t)));
        this.saveWorkouts();
    }

    /**
     * Swaps an exercise of a workout for another, for good (LIB-14), `then` for a pair's second:
     * the same reps or time, sets and sides. On one of yours the step itself is changed, at its
     * weight in `lastSets`, its sets last time, if any; on a ready-made one it's kept
     * (ReadyMadeChanges) till it's put back. A run going carries on as it was. Returns what
     * takes it back, for Undo.
     */
    swapExercise(
        workoutId: string,
        stepIndex: number,
        exercise: Pick<Exercise, 'id' | 'name'>,
        lastSets: readonly RepSet[],
        then = false
    ): () => void {
        const saved = this.findWorkoutById(workoutId);
        if (saved) {
            const step = allSteps(saved)[stepIndex];
            this.setStep(saved, stepIndex, swappedStep(step, exercise, lastSets, then));
            return () => {
                const now = this.findWorkoutById(workoutId);
                if (now) {
                    this.setStep(now, stepIndex, step);
                }
            };
        }
        const was = this.readyMadeChanges.byId().get(workoutId);
        const original = this._builtIns().find((builtIn) => builtIn.id === workoutId);
        const step = original && allSteps(original)[stepIndex];
        if (step) {
            this.readyMadeChanges.setSwap(workoutId, stepIndex, step, exercise, then);
        }
        return () =>
            was ? this.readyMadeChanges.restore(was) : this.readyMadeChanges.reset(workoutId);
    }

    /**
     * Changes the rest after each set of a step alone in its group (PRG-15) on the running
     * workout as saved, for next time, not this run, whose clock it would move: e.g. the swing
     * ladder's rest stepped down on the summary. On a ready-made workout, it's kept with your
     * reps and weights (ReadyMadeChanges).
     */
    updateSavedRest(stepIndex: number, seconds: number) {
        const workoutId = this._activeWorkout()?.id;
        if (workoutId === undefined) {
            return;
        }
        const saved = this.findWorkoutById(workoutId);
        if (!saved) {
            const original = this._builtIns().find((builtIn) => builtIn.id === workoutId);
            if (original) {
                this.readyMadeChanges.setRest(
                    workoutId,
                    stepIndex,
                    this.withSwaps(original),
                    seconds
                );
            }
            return;
        }
        this._workouts.update((workouts) =>
            workouts.map((t) =>
                t.id === workoutId
                    ? {
                          ...saved,
                          blocks: withSoloRest(saved.blocks, stepIndex, seconds),
                          updatedAt: this.clock.now(saved.updatedAt),
                      }
                    : t
            )
        );
        this.saveWorkouts();
    }

    /**
     * Keeps a rep step's reps and weight on a ready-made workout (ReadyMadeChanges), e.g. set
     * on its Details or mid-workout; `stepIndex` is its place in `allSteps()`. Anything more
     * changed than those is left out: another exercise is a swap (`swapExercise()`).
     */
    setReadyMadeStep(workoutId: string, stepIndex: number, step: Step) {
        const original = this._builtIns().find((builtIn) => builtIn.id === workoutId);
        const swapped = original && allSteps(this.withSwaps(original))[stepIndex];
        if (!swapped) {
            return;
        }
        this.readyMadeChanges.setStep(workoutId, stepIndex, swapped, step);
    }

    /** Freezes the active workout where it is. Does nothing if it's already paused. */
    pause() {
        if (!this._activeWorkout() || this.isPaused()) {
            return;
        }
        const pausedAt = Date.now();
        this._activeWorkoutPausedAt.set(pausedAt);
        sessionStorage.setItem('activeWorkoutPausedAt', String(pausedAt));
    }

    /**
     * Carries on from where the workout was paused. The start time moves forward by the
     * time spent paused, so the elapsed time picks up exactly where it stopped.
     */
    resume() {
        const pausedAt = this._activeWorkoutPausedAt();
        const startedAt = this._activeWorkoutStartedAt();
        if (pausedAt === null || startedAt === null) {
            return;
        }
        const resumedStart = startedAt + (Date.now() - pausedAt);
        this._activeWorkoutStartedAt.set(resumedStart);
        this._activeWorkoutPausedAt.set(null);
        sessionStorage.setItem('activeWorkoutStartedAt', String(resumedStart));
        sessionStorage.removeItem('activeWorkoutPausedAt');
    }

    /** Ends the active workout, leaving no workout selected. */
    stop() {
        this._activeWorkout.set(null);
        sessionStorage.removeItem('activeWorkout');
        this._activeWorkoutStartedAt.set(null);
        this._activeWorkoutPausedAt.set(null);
        this._activeRunStartedAt.set(null);
        sessionStorage.removeItem('activeWorkoutId');
        sessionStorage.removeItem('activeWorkoutStartedAt');
        sessionStorage.removeItem('activeWorkoutPausedAt');
        sessionStorage.removeItem('activeRunStartedAt');
        sessionStorage.removeItem('activeSides');
        this._activeWaitToStart.set(false);
        sessionStorage.removeItem('activeWaitToStart');
        this.clearStepsDone();
        this.setSwaps([]);
    }

    /** Blocks with their named steps linked to exercises (see `linkSteps()`). */
    private linked(blocks: readonly Block[]): Block[] {
        return withSteps(
            blocks,
            linkSteps(allSteps({ blocks: [...blocks] }), this.exercises.finder)
        );
    }

    private saveWorkouts() {
        localStorage.setItem('workouts', JSON.stringify(this._workouts()));
    }

    private saveMovedAt(movedAt: number) {
        this._movedAt.set(movedAt);
        localStorage.setItem('library-moved-at', String(movedAt));
    }
}

/** When a workout was last moved in the library, or 0 if none has been (or it's broken). */
function readMovedAt(): number {
    const movedAt = Number(localStorage.getItem('library-moved-at'));
    return isWholeNumber(movedAt, 0) ? movedAt : 0;
}

function isWholeNumber(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): boolean {
    return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

/** The saved sets of the run in progress; anything broken is dropped. */
function readSets(saved: string | null): RepSet[] {
    try {
        const parsed: unknown = JSON.parse(saved ?? '[]');
        return Array.isArray(parsed)
            ? parsed.filter((set): set is RepSet => isLoggedSet(set) && !isTimedSet(set))
            : [];
    } catch {
        return [];
    }
}

/** A saved count, e.g. rep steps done; anything missing or broken counts as 0. */
function readCount(saved: string | null): number {
    const count = Number(saved);
    return isWholeNumber(count, 0) ? count : 0;
}

function isStep(value: unknown): value is Step {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const step = value as Record<string, unknown>;
    if (
        typeof step['name'] !== 'string' ||
        (step['exerciseId'] !== undefined && typeof step['exerciseId'] !== 'string')
    ) {
        return false;
    }
    if (step['kind'] === 'reps') {
        return isRepAmount(step);
    }
    return (step['kind'] === 'work' || step['kind'] === 'rest') && isTimedAmount(step);
}

/** Reps, and any weight, as a rep step or one of its sets has them. */
function isRepAmount(value: Record<string, unknown>): boolean {
    const weight = value['weight'];
    return (
        isWholeNumber(value['reps'], 1, MAX_REPS) &&
        (weight === undefined ||
            (typeof weight === 'number' && weight > 0 && weight <= MAX_WEIGHT_KG))
    );
}

/** A time, as a timed step or one of its sets has it. */
function isTimedAmount(value: Record<string, unknown>): boolean {
    return isWholeNumber(value['seconds'], 1, MAX_STEP_SECONDS);
}

/**
 * A step's own reps and weight or time for each set (BLD-11), copied, or undefined if it has
 * none, or they aren't usable: one for each of its group's `rounds`, more than one, each
 * valid. Unusable ones are dropped, leaving every set the step's own.
 */
function copySets(step: Step, rounds: number): Pick<Step, 'sets'> {
    const sets: unknown = step.kind === 'rest' ? undefined : step.sets;
    if (
        !Array.isArray(sets) ||
        rounds < 2 ||
        sets.length !== rounds ||
        !sets.every(
            (set) =>
                typeof set === 'object' &&
                set !== null &&
                (step.kind === 'reps' ? isRepAmount(set) : isTimedAmount(set))
        )
    ) {
        return {};
    }
    return step.kind === 'reps'
        ? {
              sets: (sets as RepSetAmount[]).map(({ reps, weight }) => ({
                  reps,
                  ...(weight === undefined ? {} : { weight }),
              })),
          }
        : { sets: (sets as TimedSetAmount[]).map(({ seconds }) => ({ seconds })) };
}

/**
 * Just the step's own fields, leaving out anything else that was saved with it. Each side is
 * only `true`, and never on a rest step: anything else saved there is left out. Its sets are
 * kept where they're usable in a group of `rounds` (see `copySets()`).
 */
function copyStep(step: Step, rounds: number): Step {
    const link = step.exerciseId === undefined ? {} : { exerciseId: step.exerciseId };
    const eachSide =
        step.kind !== 'rest' && step.eachSide === true ? { eachSide: true as const } : {};
    return step.kind === 'reps'
        ? {
              kind: step.kind,
              reps: step.reps,
              name: step.name,
              ...(step.weight === undefined ? {} : { weight: step.weight }),
              ...link,
              ...eachSide,
              ...(copySets(step, rounds) as Pick<RepStep, 'sets'>),
              ...copyPair(step),
          }
        : {
              kind: step.kind,
              seconds: step.seconds,
              name: step.name,
              ...link,
              ...eachSide,
              ...(copySets(step, rounds) as Pick<TimedStep, 'sets'>),
          };
}

/**
 * A rep step's pair (BLD-19), copied with just its own fields, or nothing if it has none or
 * it isn't usable, leaving the step one exercise.
 */
function copyPair(step: RepStep): Pick<RepStep, 'then'> {
    const then: unknown = step.then;
    if (!isPairedExercise(then)) {
        return {};
    }
    return {
        then: {
            name: then.name,
            ...(then.exerciseId === undefined ? {} : { exerciseId: then.exerciseId }),
        },
    };
}

/** Whether two workouts are the same apart from their ids. */
function sameWorkout(a: Workout, b: Workout): boolean {
    // By what the steps are, not the exercises they happen to be linked to
    const blocks = (workout: Workout) =>
        JSON.stringify(
            workout.blocks.map((block) =>
                block.kind === 'group'
                    ? {
                          ...block,
                          steps: block.steps.map((step) => {
                              const copy = copyStep(step, block.rounds);
                              return {
                                  ...copy,
                                  exerciseId: undefined,
                                  ...(copy.kind === 'reps' && copy.then
                                      ? { then: { name: copy.then.name } }
                                      : {}),
                              };
                          }),
                      }
                    : block
            )
        );
    return (
        a.title === b.title &&
        a.repeats === b.repeats &&
        a.timeLimitSeconds === b.timeLimitSeconds &&
        !!a.carryOn === !!b.carryOn &&
        blocks(a) === blocks(b)
    );
}

/**
 * A workout's saved blocks, or null if they aren't usable. A broken group makes the workout
 * unusable, as a broken step always has; a broken heading is only a label, so it's dropped,
 * as are any past MAX_HEADINGS.
 */
function readBlocks(saved: unknown): Block[] | null {
    if (!Array.isArray(saved)) {
        return null;
    }
    const blocks: Block[] = [];
    for (const value of saved) {
        if (typeof value !== 'object' || value === null) {
            return null;
        }
        const block = value as Record<string, unknown>;
        if (block['kind'] === 'heading') {
            const text = typeof block['text'] === 'string' ? block['text'].trim() : '';
            const headings = blocks.filter((kept) => kept.kind === 'heading').length;
            if (text && text.length <= MAX_HEADING_LENGTH && headings < MAX_HEADINGS) {
                blocks.push({ kind: 'heading', text });
            }
            continue;
        }
        const steps = block['steps'];
        if (
            block['kind'] !== 'group' ||
            !isWholeNumber(block['rounds'], 1, MAX_REPEATS) ||
            !isWholeNumber(block['restSeconds'], 0, MAX_STEP_SECONDS) ||
            !Array.isArray(steps) ||
            steps.length === 0 ||
            !steps.every((step) => isStep(step))
        ) {
            return null;
        }
        blocks.push({
            kind: 'group',
            rounds: block['rounds'] as number,
            restSeconds: block['restSeconds'] as number,
            steps: steps.map((step: Step) => copyStep(step, block['rounds'] as number)),
        });
    }
    return blocks;
}

/**
 * Reads one saved workout, from this device, a backup or another device, or returns null if it
 * isn't usable. Workouts saved before groups (data version 5) have a list of `steps`, which
 * become one group run once a round, and run exactly as before. Workouts saved before steps
 * existed (a single work and rest time) become a work step and,
 * if there was any rest, a rest step, which runs exactly as before. A `favourite` on it, from
 * before favourites were records of their own, is left out: `legacyFavourite()` reads that.
 */
export function readWorkout(value: unknown): Workout | null {
    if (typeof value !== 'object' || value === null) {
        return null;
    }
    const saved = value as Record<string, unknown>;
    // 0 is UNTIL_STOPPED
    if (
        typeof saved['id'] !== 'string' ||
        saved['id'] === '' ||
        typeof saved['title'] !== 'string' ||
        !isWholeNumber(saved['repeats'], 0)
    ) {
        return null;
    }
    const oldSteps = Array.isArray(saved['steps']) ? saved['steps'] : stepsFromWorkAndRest(saved);
    const blocks =
        saved['blocks'] !== undefined
            ? readBlocks(saved['blocks'])
            : oldSteps && readBlocks(asOneGroup(oldSteps));
    if (!blocks || !hasWork(allSteps({ blocks }))) {
        return null;
    }
    // A time limit runs as many rounds as fit, so it only goes with UNTIL_STOPPED
    const limit = saved['timeLimitSeconds'];
    const timeLimit =
        saved['repeats'] === UNTIL_STOPPED &&
        isWholeNumber(limit, 1) &&
        (limit as number) <= MAX_TIME_LIMIT_SECONDS
            ? { timeLimitSeconds: limit as number }
            : {};
    return {
        id: saved['id'],
        title: saved['title'],
        blocks,
        repeats: saved['repeats'] as number,
        ...timeLimit,
        ...(saved['carryOn'] === true ? { carryOn: true as const } : {}),
        // Missing only if saved oddly: older than any real change, so any other copy wins
        updatedAt: isWholeNumber(saved['updatedAt'], 0) ? (saved['updatedAt'] as number) : 0,
    };
}

/** The new id of a workout saved before ids were random, from its old number. */
function legacyWorkoutId(oldId: string): string | undefined {
    try {
        const ids: unknown = JSON.parse(localStorage.getItem(LEGACY_WORKOUT_IDS_KEY) ?? '{}');
        const id =
            typeof ids === 'object' && ids !== null
                ? (ids as Record<string, unknown>)[oldId]
                : undefined;
        return typeof id === 'string' ? id : undefined;
    } catch {
        return undefined;
    }
}

/**
 * The steps for a workout saved in the old format, from when it was a timer of one work and one
 * rest time, or null if it isn't one.
 */
function stepsFromWorkAndRest(saved: Record<string, unknown>): Step[] | null {
    if (
        !isWholeNumber(saved['timerMinutes'], 0, 99) ||
        !isWholeNumber(saved['timerSeconds'], 0, 59) ||
        !isWholeNumber(saved['restMinutes'], 0, 99) ||
        !isWholeNumber(saved['restSeconds'], 0, 59)
    ) {
        return null;
    }
    const work = (saved['timerMinutes'] as number) * 60 + (saved['timerSeconds'] as number);
    const rest = (saved['restMinutes'] as number) * 60 + (saved['restSeconds'] as number);
    const steps: Step[] = [{ kind: 'work', seconds: work, name: '' }];
    if (rest > 0) {
        steps.push({ kind: 'rest', seconds: rest, name: '' });
    }
    return steps;
}

/** The saved sides of the run in progress; anything missing or broken is the defaults. */
/** The run's saved swaps; any that aren't usable are left out. */
function readSwaps(saved: string | null): StepSwap[] {
    try {
        const parsed: unknown = JSON.parse(saved ?? '[]');
        return Array.isArray(parsed) ? parsed.filter(isSwap) : [];
    } catch {
        return [];
    }
}

/** The saved skips of the run in progress; anything broken is dropped. */
function readSkips(saved: string | null): StepSkip[] {
    try {
        const parsed: unknown = JSON.parse(saved ?? '[]');
        return Array.isArray(parsed) ? parsed.filter(isSkip) : [];
    } catch {
        return [];
    }
}

function isSkip(value: unknown): value is StepSkip {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const skip = value as Record<string, unknown>;
    return (
        isWholeNumber(skip['round'], 0) &&
        isWholeNumber(skip['stepIndex'], 0) &&
        isWholeNumber(skip['skippedMs'], 1)
    );
}

function isSwap(value: unknown): value is StepSwap {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const swap = value as Record<string, unknown>;
    return (
        isWholeNumber(swap['step'], 0) &&
        isWholeNumber(swap['from'], 0) &&
        isStep(swap['original']) &&
        isStep(swap['swapped']) &&
        (swap['edited'] === undefined || swap['edited'] === true)
    );
}

function readSides(saved: string | null): RunSides {
    try {
        const parsed: unknown = JSON.parse(saved ?? 'null');
        if (typeof parsed !== 'object' || parsed === null) {
            return DEFAULT_RUN_SIDES;
        }
        const { first, switchSeconds } = parsed as Record<string, unknown>;
        return (first === 'left' || first === 'right') &&
            isWholeNumber(switchSeconds, 0, MAX_SWITCH_SECONDS)
            ? { first, switchSeconds: switchSeconds as number }
            : DEFAULT_RUN_SIDES;
    } catch {
        return DEFAULT_RUN_SIDES;
    }
}

/** Whether a step's exercise, or its pair's, is no longer the one it is as saved. */
function swappedSince(step: Step, saved: Step | undefined): boolean {
    return [false, true].some((then) => {
        const [now, was] = [exerciseIn(saved, then), exerciseIn(step, then)];
        return now !== undefined && was !== undefined && now.id !== was.id;
    });
}
