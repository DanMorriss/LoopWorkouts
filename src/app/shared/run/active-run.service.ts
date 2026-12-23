import {
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    inject,
    Service,
    signal,
    untracked,
} from '@angular/core';
import { Exercise } from '../../models/exercise';
import { HistoryEntry, historyId, isTimedSet, RepSet } from '../../models/history';
import { kettlebellSteps, withKettlebellWeight, withMyKettlebell } from '../../models/kettlebell';
import { lastRepSets } from '../../models/last-sets';
import { startingWeight, withStartingWeights } from '../../models/starting-weights';
import { canTakeEdit, editSwaps } from '../../models/run-edit';
import {
    laterAt,
    laterRunOut,
    laterState,
    passFirst,
    putAside,
    sameStep,
    withLaterAlarms,
} from '../../models/later';
import { nextWait } from '../../models/wait-to-start';
import {
    runPosition,
    StepSwap,
    swappedStep,
    swapsInForce,
    withSwaps,
} from '../../models/step-swap';
import {
    allSteps,
    placedHeadings,
    placedSupersets,
    RepSetAmount,
    RepStep,
    RunningWorkout,
    Step,
    stepExerciseIds,
    runPlan,
    stepForSet,
    stepRounds,
    withEachRepSet,
    withRepSet,
    Workout,
    workoutSeconds,
} from '../../models/workout';
import { alarmEvents } from '../../models/alarm-schedule';
import {
    isSetAt,
    nextRepStep,
    placeAt,
    placeFields,
    setsDone,
    stepsIntoRound,
    timeLimitEnd,
    workoutStateAt,
} from '../../models/workout-state';
import { AlarmService } from '../alarms/alarm.service';
import { ExerciseStore } from '../state/exercise-store.service';
import { HistoryStore } from '../state/history-store.service';
import { SettingsStore } from '../state/settings-store.service';
import { WorkoutStore } from '../state/workout-store.service';
import { KeepAwakeService } from './keep-awake.service';
import { onAppPause } from '../native/app-pause';

// How often the clock ticks, in ms, at most
const TICK_MS = 250;

// How many rounds of alarms to book at a time
const ALARM_WINDOW = 100;

// How late a vibration can be and still be worth doing, e.g. not after a background tab wakes up
const VIBRATE_LATE_LIMIT_MS = 1000;

/**
 * The workout in progress, wherever in the app the user is. It keeps the clock, books the
 * alarms, vibrates, keeps the screen on, and logs the run to the history; the workout page
 * shows it and sends it the user's presses. Started at app start, so a refreshed page
 * picks the run up again on any page.
 *
 * A run ends when it's stopped, when another workout is started in its place, or when the
 * tab closes, and is logged then (and when it finishes).
 */
@Service()
export class ActiveRunService {
    private readonly store = inject(WorkoutStore);
    private readonly history = inject(HistoryStore);
    private readonly exercises = inject(ExerciseStore);
    private readonly alarms = inject(AlarmService);
    private readonly settings = inject(SettingsStore);
    private readonly keepAwake = inject(KeepAwakeService);

    readonly workout = this.store.activeWorkout;
    /**
     * The workout as it runs, with how it does exercises each side (see `RunningWorkout`) and
     * any exercises swapped for others (RUN-11): what its clock, alarms and sets are worked
     * out from. `workout` is the saved one, without the swaps.
     */
    readonly running = computed((): RunningWorkout | null => {
        const workout = this.workout();
        return (
            workout && {
                ...withSwaps(workout, this.store.activeSwaps()),
                sides: this.store.activeSides(),
            }
        );
    });
    readonly isPaused = this.store.isPaused;

    private readonly _held = signal(false);
    /**
     * The clock is stopped, as when paused, but the workout page shows the run as going, e.g.
     * while the tour of it (RUN-13) points at Pause and Skip. Kept in memory only, so a
     * reload while held carries on paused.
     */
    readonly held = this._held.asReadonly();

    // Everything below is worked out from the clock rather than counted tick by tick,
    // so the workout stays correct even when ticks arrive late or not at all
    private readonly now = signal(Date.now());

    /**
     * How long the clock has run, in ms, or null if there's no workout: on past a rep step or
     * a timed exercise being waited on, so Done or Start knows how long that took.
     */
    private readonly clockMs = computed(() => {
        const startedAt = this.store.activeWorkoutStartedAt();
        // While paused, time stands still at the moment of the pause. The clock only moves on
        // a tick, so a run started since the last one could look a moment short of its
        // start (e.g. 20:01 left of 20:00): it never counts from before it began.
        const at = this.store.activeWorkoutPausedAt() ?? Math.max(this.now(), startedAt ?? 0);
        return this.workout() && startedAt !== null ? at - startedAt : null;
    });

    /**
     * The clock with the steps picked to do next (RUN-16) in it (see `laterAt()`): the
     * workout's own clock, held where they were picked while they run, and the step done
     * later that's on now, if any.
     */
    private readonly laterClock = computed(() => {
        const workout = this.running();
        const clockMs = this.clockMs();
        return workout && clockMs !== null
            ? laterAt(
                  workout,
                  this.store.activeLater().queue,
                  clockMs,
                  this.store.activeRepStepsDone()
              )
            : null;
    });
    /** How long the workout's own clock has run: the clock less the steps done later. */
    private readonly runClockMs = computed(() => this.laterClock()?.clockMs ?? null);

    /**
     * The next timed exercise to wait for Start after a long rest (see `nextWait()`), when the
     * run waits, and no rep step comes before it: the clock is held at a rep step first.
     */
    private readonly nextWait = computed(() => {
        const workout = this.running();
        if (!workout || !this.store.activeWaitToStart()) {
            return null;
        }
        const wait = nextWait(workout, this.store.activeWaitsPassed() - 1);
        const repStep = nextRepStep(workout, this.store.activeRepStepsDone());
        return wait && (!repStep || repStep.atMs > wait.atMs) ? wait : null;
    });

    /**
     * A timed exercise after a long rest is waiting for Start (see `startExercise()`), with the
     * setting on: its time stands full, and nothing sounds, until it's pressed.
     */
    readonly waiting = computed(() => {
        const wait = this.nextWait();
        const clockMs = this.runClockMs();
        return !!wait && clockMs !== null && clockMs >= wait.atMs && !this.laterClock()?.on;
    });

    /**
     * How long the workout has run, in ms, or null if there's no workout: the clock, held at
     * a timed exercise waiting for Start.
     */
    readonly elapsedMs = computed(() => {
        const clockMs = this.runClockMs();
        const wait = this.nextWait();
        return clockMs !== null && wait ? Math.min(clockMs, wait.atMs) : clockMs;
    });

    /**
     * Where the workout is on its clock: the step on now, unless that's a step done later
     * (RUN-16), when it's where the clock holds for it. What the sets and the history go by.
     */
    readonly clockState = computed(() => {
        const workout = this.running();
        const elapsedMs = this.elapsedMs();
        return workout && elapsedMs !== null
            ? workoutStateAt(
                  workout,
                  elapsedMs,
                  this.store.activeRepStepsDone(),
                  this.store.activeOffClockMs()
              )
            : null;
    });

    /** The step on now: where the clock is, or a step done later (RUN-16) while it runs. */
    readonly state = computed(() => {
        const clock = this.clockState();
        const on = this.laterClock()?.on;
        const workout = this.running();
        return (on && workout && clock && laterState(workout, on.step, on.ms, clock)) || clock;
    });

    /**
     * What comes after the current step: the state at the moment it ends, or a step picked to
     * do next (RUN-16). After a step done later, the next one picked, or where the clock holds.
     */
    readonly nextState = computed(() => {
        const workout = this.running();
        const state = this.state();
        const clock = this.clockState();
        const elapsedMs = this.elapsedMs();
        if (!workout || !state || !clock || elapsedMs === null || state.phase === 'complete') {
            return null;
        }
        const queue = this.store.activeLater().queue;
        const on = this.laterClock()?.on;
        if (on && queue) {
            const after = queue.steps[queue.steps.findIndex((step) => sameStep(step, on.step)) + 1];
            return (after && laterState(workout, after, 0, clock)) || clock;
        }
        const end = this.stepEnd();
        return end && this.stateFrom(end.ms, end.repStepsDone, end.offClockMs);
    });

    /**
     * Where the clock is as the step on now ends: when, and the rep steps done and time on
     * them by then. A rep step ends with Done, which adds one to the rep steps done, and its
     * wait to the time on rep steps.
     */
    private readonly stepEnd = computed(() => {
        const state = this.state();
        const elapsedMs = this.elapsedMs();
        if (!state || elapsedMs === null) {
            return null;
        }
        const reps = state.phase === 'reps';
        return {
            ms: elapsedMs - state.phaseElapsedMs + state.phaseSeconds * 1000,
            repStepsDone: this.store.activeRepStepsDone() + (reps ? 1 : 0),
            offClockMs: this.store.activeOffClockMs() + (reps ? state.phaseElapsedMs : 0),
        };
    });

    /**
     * When what comes next is a rest on the clock, what comes after it, so the Up next card
     * can say what the rest is before; otherwise null. A rest is timed, so it only moves the
     * clock on.
     */
    readonly afterNextRest = computed(() => {
        const next = this.nextState();
        const end = this.stepEnd();
        // Not after a step done later (RUN-16), where what's next is wherever the clock holds
        if (next?.phase !== 'rest' || next.later || !end || this.laterClock()?.on) {
            return null;
        }
        const restEndMs = end.ms + next.phaseSeconds * 1000 - next.phaseElapsedMs;
        const after = this.stateFrom(restEndMs, end.repStepsDone, end.offClockMs);
        return after?.step ? after : null;
    });

    /**
     * The state as a step ends at `stepEndMs` on the clock: the first exercise picked to do
     * next (RUN-16) once it's due, or else where the clock is then.
     */
    private stateFrom(stepEndMs: number, repStepsDone: number, offClockMs: number) {
        const workout = this.running();
        const clock = this.clockState();
        if (!workout || !clock) {
            return null;
        }
        const queue = this.store.activeLater().queue;
        if (queue && stepEndMs >= queue.atMs && repStepsDone >= queue.repStepsDone) {
            const first = laterState(workout, queue.steps[0], 0, clock);
            if (first) {
                return first;
            }
        }
        return workoutStateAt(workout, stepEndMs, repStepsDone, offClockMs);
    }

    /**
     * The exercises skipped to do later (RUN-16), each with its step as it runs, in the order
     * they were skipped; not those picked to do next.
     */
    readonly aside = computed(() => {
        const workout = this.running();
        if (!workout) {
            return [];
        }
        const { steps } = runPlan(workout);
        return this.store
            .activeLater()
            .aside.flatMap((later) =>
                steps[later.stepIndex] ? [{ ...later, step: steps[later.stepIndex] }] : []
            );
    });

    /** The sets done so far, rep and timed, in the order they were done. */
    readonly sets = computed(() => {
        const workout = this.running();
        const state = this.clockState();
        return workout && state
            ? setsDone(
                  workout,
                  state,
                  this.store.activeSets(),
                  this.store.activeSwaps(),
                  this.store.activeSkips(),
                  this.store.activeLater().done
              )
            : [];
    });

    /**
     * Time left of a time limit, in ms, rep steps and rests included: the clock plus the time
     * off it (see `WorkoutStore.activeOffClockMs`). Null without a time limit (or a run).
     */
    readonly timeLeftMs = computed(() => {
        const limit = this.workout()?.timeLimitSeconds;
        const elapsedMs = this.elapsedMs();
        if (limit === undefined || elapsedMs === null) {
            return null;
        }
        return Math.max(0, limit * 1000 - elapsedMs - this.store.activeOffClockMs());
    });

    /**
     * The workout's reached its end with exercises still put aside to do later (RUN-16), so it
     * asks first whether to do one, rather than finishing: it's held there, unlogged and with
     * no summary, until one's picked (see `leaveFinish()`) or Finish is pressed.
     */
    readonly askingFinish = computed(
        () => this.state()?.phase === 'complete' && this.aside().length > 0
    );

    /** Finished: at the end, and not asking about anything put aside (see `askingFinish`). */
    readonly isComplete = computed(
        () => this.state()?.phase === 'complete' && !this.askingFinish()
    );

    /**
     * The rep step time ran out on, part-way through, while its set hasn't been logged with
     * logLastSet(); null otherwise. Its reps are the step's, as a starting point.
     */
    readonly unloggedLastSet = computed(() => {
        const workout = this.running();
        const state = this.clockState();
        if (!workout || !state?.cutShort) {
            return null;
        }
        const step = runPlan(workout).steps[state.stepIndex];
        const place = placeAt(workout, state.stepIndex);
        if (step?.kind !== 'reps' || !place) {
            return null;
        }
        const logged = this.store.activeSets().some((set) => isSetAt(set, state.round, place));
        return logged ? null : { step, round: state.round, place };
    });
    /**
     * Time ran out part-way through a rep step, so how many reps were done of it is asked
     * before the summary, until it's answered with logLastSet() or passed with passLastSet().
     */
    readonly askingLastSet = computed(
        () => !!this.unloggedLastSet() && !this.store.activeLastSetPassed()
    );
    /** End workout was pressed: the summary is open over the run, which waits, paused. */
    readonly ending = signal(false);
    /** The summary shows once the run is finished, or ended with End workout. */
    readonly summaryOpen = computed(() => !!this.workout() && (this.ending() || this.isComplete()));
    /** A run is going, and not paused: the clock ticks, alarms sound, the screen stays on. */
    readonly isRunning = computed(() => !!this.workout() && !this.isPaused() && !this.isComplete());

    // Alarms are booked ALARM_WINDOW rounds at a time, starting from a multiple of half that,
    // so a workout that runs until stopped is topped up halfway through each batch.
    // Finite workouts (30 rounds at most) fit in the first batch.
    private readonly alarmBatch = computed(() =>
        Math.floor((this.clockState()?.round ?? 0) / (ALARM_WINDOW / 2))
    );

    /**
     * When the run last resumed. Resuming moves the clock on by the pause, so an alarm that
     * sounded just before it now looks due a moment ago, and alarms that late still play
     * (for the first one after Start); anything due by this was heard already. Skip sets it
     * too, just before the next step's alarm, as the skipped step's countdown beeps are
     * now past and never to be heard.
     */
    private readonly resumedAt = signal(0);

    // Changes when the workout starts, pauses, resumes or needs its next batch, or countdown
    // beeps are turned on or off; not every tick
    private readonly alarmEvents = computed(() => {
        const workout = this.running();
        const startedAt = this.store.activeWorkoutStartedAt();
        const fromRound = (this.alarmBatch() * ALARM_WINDOW) / 2;
        const resumedAt = this.resumedAt();
        // Nothing past a timed exercise waiting for Start, as no one knows when that will be
        const wait = this.nextWait();
        const waitAt = startedAt !== null && wait ? startedAt + wait.atMs : Infinity;
        if (!workout || startedAt === null || this.isPaused()) {
            return [];
        }
        const repStepsDone = this.store.activeRepStepsDone();
        const events = alarmEvents(
            workout,
            startedAt,
            fromRound,
            ALARM_WINDOW,
            repStepsDone,
            this.store.activeOffClockMs(),
            this.settings.countdownBeeps()
        ).filter((event) => event.at < waitAt);
        // With the steps picked to do next in, and everything after them moved on (RUN-16)
        return withLaterAlarms(
            events,
            workout,
            this.store.activeLater().queue,
            startedAt,
            repStepsDone,
            this.settings.countdownBeeps()
        ).filter((event) => event.at > resumedAt);
    });
    private lastAlarmCheck = Date.now() - VIBRATE_LATE_LIMIT_MS;

    constructor() {
        // Tick while there's something to count; a paused or finished run stands still.
        // The signal each tick sets is what updates the page.
        effect((onCleanup) => {
            if (!this.isRunning()) {
                return;
            }
            let id: ReturnType<typeof setTimeout>;
            const tick = () => {
                this.sync();
                id = setTimeout(tick, this.msToNextTick());
            };
            const first = untracked(() => this.msToNextTick());
            id = setTimeout(tick, first);
            onCleanup(() => clearTimeout(id));
        });

        // Log the workout once it's done, wherever the user is. Recording the same run
        // again (e.g. after a refresh) only updates its entry.
        effect(() => {
            if (this.isComplete()) {
                untracked(() => this.recordRun('finished'));
            }
        });

        // Hand the whole workout's alarms to the audio clock up front, and again whenever
        // the workout pauses, resumes, or sound is unlocked or turned on or off
        effect(() => {
            const events = this.alarmEvents();
            // Reading sound() here reschedules (or silences) when it's changed in settings
            if (this.alarms.unlocked() || !this.settings.sound()) {
                this.alarms.schedule(events);
            }
        });

        // Vibrate as each alarm comes due
        effect(() => {
            const now = this.now();
            const due = this.alarmEvents().filter(
                (event) =>
                    event.at > this.lastAlarmCheck &&
                    event.at <= now &&
                    event.at > now - VIBRATE_LATE_LIMIT_MS
            );
            this.lastAlarmCheck = now;
            if (due.length > 0) {
                this.alarms.vibrate(due[due.length - 1].kind);
            }
        });

        // Keep the screen from locking mid-workout, if the setting is on
        effect(() => this.keepAwake.hold(this.settings.keepScreenOn() && this.isRunning()));

        // Browsers pause or slow timers in background tabs, so catch up as soon as the page
        // is visible again. Closing the tab (or refreshing) logs the run as it stands; a
        // refresh then carries on, and the entry is updated when it's stopped or finishes.
        const document = inject(DOCUMENT);
        const window = document.defaultView!;
        const onVisible = () => this.sync();
        const onPageHide = () => {
            this.sync();
            this.recordRun(this.outcome());
        };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('pagehide', onPageHide);
        // In the app, going to the background may be the last it hears before it's closed
        const stopPause = onAppPause(onPageHide);
        inject(DestroyRef).onDestroy(() => {
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('pagehide', onPageHide);
            stopPause();
        });
    }

    /**
     * Starts `workout` from the beginning. A run already going is logged as stopped first,
     * as starting another one ends it.
     */
    start(workout: Workout) {
        if (!this.isComplete()) {
            this.sync();
            this.recordRun(this.outcome());
        }
        this.store.setActiveWorkout(
            workout,
            {
                first: this.settings.eachSideFirst(),
                switchSeconds: this.settings.switchSidesSeconds(),
            },
            this.settings.waitToStart()
        );
        this.resumedAt.set(0);
        this._held.set(false);
        this.ending.set(false);
        this._steppedUp.set(new Set());
        this._keptSwaps.set(new Set());
        this.useMyKettlebell();
        const started = this.workout();
        if (started) {
            // In this run only, so starting a workout doesn't change the saved one
            this.store.takeActiveEdit(this.withWeights(started), []);
        }
        this.sync();
    }

    /**
     * A kettlebell workout starts at your kettlebell's weight (PRG-14), in this run and the
     * saved workout, where it's at one weight or none: so a heavier kettlebell set in one
     * workout moves them all.
     */
    private useMyKettlebell() {
        const kg = this.settings.kettlebellWeight();
        const workout = this.workout();
        if (kg === null || !workout) {
            return;
        }
        const steps = allSteps(workout);
        const kettlebell = kettlebellSteps(steps, (id) => this.exercises.byId(id));
        for (const [index, step] of withMyKettlebell(steps, kettlebell, kg)) {
            this.store.updateActiveStep(index, step);
        }
    }

    /**
     * `workout` with a weight on each step that has none but whose exercise takes one: last
     * time's, or a light one to start at (PRG-18), rather than asking for it mid-workout.
     */
    private withWeights(workout: Workout): Workout {
        return withStartingWeights(workout, {
            unit: this.settings.weightUnit(),
            equipmentOf: (id) => this.exercises.byId(id),
            lastSets: (id) => lastRepSets(this.history.entries(), id, this.runId()),
            myKettlebell: this.settings.kettlebellWeight(),
        });
    }

    /** Whether hold() paused the run, so release() resumes it; one already paused stays so. */
    private heldFromRunning = false;

    /**
     * Stops the clock without showing the run paused: see `held`. A run already paused is
     * shown running too, and stays paused after. Undone by release().
     */
    hold() {
        if (!this.workout() || this.isComplete() || this._held()) {
            return;
        }
        this.heldFromRunning = !this.isPaused();
        this.store.pause();
        this._held.set(true);
        this.sync();
    }

    /** Undoes hold(): the clock starts again, unless the run was paused before. */
    release() {
        if (!this._held()) {
            return;
        }
        this._held.set(false);
        if (this.heldFromRunning) {
            this.togglePause();
        }
    }

    togglePause() {
        this._held.set(false);
        if (this.isPaused()) {
            this.store.resume();
            this.resumedAt.set(Date.now());
        } else {
            this.store.pause();
        }
        this.sync();
    }

    /**
     * Done on a rep step: on to the next step. The time it took comes off the countdown's
     * clock, so the next step starts from its beginning.
     */
    finishReps() {
        this.sync();
        const state = this.state();
        const place = state && placeAt(this.running()!, state.stepIndex);
        if (state?.phase !== 'reps' || state.step?.kind !== 'reps' || !place) {
            return;
        }
        const { name, reps, weight, exerciseId, then } = state.step;
        const set: RepSet = {
            round: state.round,
            step: place.step,
            ...placeFields(place),
            name,
            reps,
            ...(weight === undefined ? {} : { weight }),
            ...(exerciseId === undefined ? {} : { exerciseId }),
            // A pair's second exercise (BLD-19), done the same reps with it
            ...(then ? { then: { ...then } } : {}),
        };
        if (state.later) {
            // Logged where it was skipped, as if done then
            const later = passFirst(this.store.activeLater());
            this.store.passLater(state.phaseElapsedMs, later, { set, rep: true, resume: true });
        } else {
            this.store.finishRepStep(state.phaseElapsedMs, set);
        }
        this.sync();
    }

    /**
     * Skip (RUN-12): on to the next step, from its full time, as Done does. A rep step skipped
     * is Done without its set, so it isn't logged. Of a timed step or rest, what was left is
     * added to the clock, so a time limit still runs out on time, with more rounds in it; a
     * skipped timed exercise is logged with the time it ran.
     */
    skipStep() {
        this.sync();
        if (this.state()?.later) {
            this.skipLater();
            return;
        }
        // Skip on a timed exercise waiting for Start skips it from its full time
        this.passWait();
        const state = this.state();
        if (state?.phase === 'reps') {
            this.store.finishRepStep(state.phaseElapsedMs);
            this.sync();
            return;
        }
        if (state?.phase !== 'work' && state?.phase !== 'rest') {
            return;
        }
        const skippedMs = state.phaseSeconds * 1000 - state.phaseElapsedMs;
        this.store.skipStep({ round: state.round, stepIndex: state.stepIndex, skippedMs });
        this.sync();
        // Skipping a rest says you're ready, so a timed exercise after it starts at once
        this.passWait();
        // The next step starts now, and its alarm with it
        this.resumedAt.set(Date.now() - 1);
        this.sync();
    }

    /**
     * Skip on a step done later (RUN-16): back on the list, to do later still. Of a timed one,
     * the time it ran is logged, as for any timed exercise skipped part-way.
     */
    private skipLater() {
        const state = this.state();
        if (!state?.later) {
            return;
        }
        const ran = { round: state.round, stepIndex: state.stepIndex, ranMs: state.phaseElapsedMs };
        const later = putAside(passFirst(this.store.activeLater()), state);
        const done =
            state.phase === 'work' && ran.ranMs >= 1000 ? [...later.done, ran] : later.done;
        this.store.passLater(state.phaseElapsedMs, { ...later, done }, { resume: true });
        this.sync();
        // The next step starts now, and its alarm with it
        this.resumedAt.set(Date.now() - 1);
        this.sync();
    }

    /**
     * Start on a timed exercise waiting for it after a long rest (see `waiting`): its time
     * starts now, and its alarm with it. From a pause too, which it ends.
     */
    startExercise() {
        this.sync();
        if (!this.passWait()) {
            return;
        }
        this.resumedAt.set(Date.now() - 1);
        this.sync();
    }

    /** Lets the run past the timed exercise waiting for Start, if there is one. */
    private passWait(): boolean {
        const wait = this.nextWait();
        const clockMs = this.runClockMs();
        if (!this.waiting() || !wait || clockMs === null) {
            return false;
        }
        this.store.passWait(wait.position, clockMs - wait.atMs);
        this.sync();
        return true;
    }

    /**
     * Changes the reps or weight of the rep step being waited on, e.g. going up a weight, in
     * this run and the saved workout, so next time starts there: for this set and the rest of
     * the run, or, on a step whose sets vary (BLD-11), for this set only. Both sides of a set
     * go together. A weight of undefined is none. A step swapped for another exercise (RUN-11)
     * changes in this run only, unless the swap's been kept for next time. In a kettlebell
     * workout, a weight goes on its other kettlebell steps too (`shareKettlebell()`).
     */
    changeReps(change: { reps: number } | { weight: number | undefined }) {
        const state = this.state();
        const step = state?.step;
        const place = state && placeAt(this.running()!, state.stepIndex);
        const saved = place && allSteps(this.running()!)[place.step];
        if (state?.phase !== 'reps' || step?.kind !== 'reps' || saved?.kind !== 'reps' || !place) {
            return;
        }
        const reps = 'reps' in change ? change.reps : step.reps;
        const weight = 'weight' in change ? change.weight : step.weight;
        // No weight is left out, rather than saved as undefined
        this.updateStep(
            place.step,
            withRepSet(saved, place.set, { reps, ...(weight === undefined ? {} : { weight }) })
        );
        if ('weight' in change && change.weight !== undefined) {
            this.shareKettlebell(place.step, step.weight, change.weight);
        }
    }

    /**
     * In a kettlebell workout (PRG-14), done with one kettlebell, a weight put on one of its
     * kettlebell steps goes on the rest, wherever they're at the old weight or have none: so
     * it's said once at the start, and once again on getting a heavier one. It's your
     * kettlebell from then on, which the next kettlebell workout starts at.
     */
    private shareKettlebell(changed: number, from: number | undefined, to: number) {
        const steps = allSteps(this.running()!);
        const kettlebell = kettlebellSteps(steps, (id) => this.exercises.byId(id));
        if (!kettlebell.has(changed)) {
            return;
        }
        this.settings.update({ kettlebellWeight: to });
        for (const index of kettlebell) {
            const step = steps[index];
            const shared = step.kind === 'reps' ? withKettlebellWeight(step, from, to) : step;
            if (shared !== step) {
                this.updateStep(index, shared);
            }
        }
    }

    /**
     * The rep step being waited on with `change` made to each of its sets, e.g. last time's
     * suggested step up on every set of a pyramid (PRG-5), in this run and the saved workout.
     */
    changeEachSet(change: (amount: RepSetAmount) => RepSetAmount) {
        const state = this.state();
        const place = state && placeAt(this.running()!, state.stepIndex);
        const saved = place && allSteps(this.running()!)[place.step];
        if (state?.phase !== 'reps' || saved?.kind !== 'reps' || !place) {
            return;
        }
        this.updateStep(place.step, withEachRepSet(saved, change));
    }

    /** A step changed mid-workout, in this run and the saved workout, or the run's swap. */
    private updateStep(step: number, changed: Step) {
        if (this.swappedSteps().has(step)) {
            this.store.updateActiveSwap(step, changed);
            if (!this._keptSwaps().has(step)) {
                return;
            }
        }
        this.store.updateActiveStep(step, changed);
    }

    /**
     * The steps swapped for another exercise in this run (RUN-11), by their place in the
     * workout, each with what it was at first and what it is now.
     */
    readonly swaps = computed(() => {
        const latest = new Map<number, { step: number; was: Step; now: Step }>();
        for (const swap of this.store.activeSwaps()) {
            // An edit made it what the saved workout has, so it starts again from there
            if (swap.edited) {
                latest.delete(swap.step);
                continue;
            }
            const was = latest.get(swap.step)?.was ?? swap.original;
            latest.set(swap.step, { step: swap.step, was, now: swap.swapped });
        }
        // Swapped back to what it was is no swap at all
        return (
            [...latest.values()]
                // Either of a pair (BLD-19)
                .filter(
                    (swap) => stepExerciseIds(swap.now).join() !== stepExerciseIds(swap.was).join()
                )
                .sort((a, b) => a.step - b.step)
        );
    });
    /**
     * The steps swapped in this run (RUN-11), by their place in the workout, and not edited
     * back to the workout's own since.
     */
    readonly swappedSteps = computed(
        () => new Set(swapsInForce(this.store.activeSwaps()).map((swap) => swap.step))
    );

    private readonly _keptSwaps = signal<ReadonlySet<number>>(new Set());
    /** Swapped steps the summary was told to keep for next time (see `keepSwap()`). */
    readonly keptSwaps = this._keptSwaps.asReadonly();

    /**
     * Swaps the step in progress for `exercise` (RUN-11), for the rest of this run: the same
     * reps or time, sets and sides, at the weight in `lastSets`, its sets last time, or its
     * starting weight (PRG-18). Sets already done stay as they were. With `next`, it's the step
     * after this one instead, e.g. during the rest before it; with `then`, a pair's second
     * exercise (BLD-19). Returns the swap, or null if the step isn't an exercise.
     */
    swapExercise(
        exercise: Exercise,
        lastSets: readonly RepSet[],
        next = false,
        then = false
    ): StepSwap | null {
        const workout = this.running();
        const state = next ? this.nextState() : this.state();
        // Not a step done later (RUN-16), whose swap would be from where it was skipped
        const place = workout && state && !state.later ? placeAt(workout, state.stepIndex) : null;
        const current = workout && place ? allSteps(workout)[place.step] : undefined;
        if (
            !workout ||
            !state?.step ||
            !place ||
            current?.kind === 'rest' ||
            !current?.exerciseId
        ) {
            return null;
        }
        const swap: StepSwap = {
            step: place.step,
            from: runPosition(state.round, state.stepIndex, runPlan(workout).steps.length),
            original: current,
            swapped: swappedStep(
                current,
                exercise,
                lastSets,
                then,
                this.swapWeight(workout, place.step, exercise)
            ),
        };
        this.store.swapActiveStep(swap);
        return swap;
    }

    /**
     * The weight for `exercise`, swapped to and never done (PRG-18): the kettlebell in your hand
     * where step `index` is still a kettlebell workout's (PRG-14), or its starting weight.
     */
    private swapWeight(workout: Workout, index: number, exercise: Exercise): number | undefined {
        const steps = allSteps(workout);
        const { kind, ...step } = steps[index];
        const swapped = steps.map((other, i) =>
            i === index ? { kind, exerciseId: exercise.id } : other
        );
        const inHand =
            'weight' in step && kettlebellSteps(swapped, (id) => this.exercises.byId(id)).has(index)
                ? step.weight
                : undefined;
        return inHand ?? startingWeight(exercise.id, this.settings.weightUnit());
    }

    /** Takes back the latest swap, e.g. with Undo. */
    undoSwap() {
        this.store.undoActiveSwap();
    }

    /** The summary's "Use … next time": the saved workout's step becomes the swapped one. */
    keepSwap(step: number) {
        const swap = this.swaps().find((swap) => swap.step === step);
        if (!swap) {
            return;
        }
        this.store.updateActiveStep(step, swap.now);
        this._keptSwaps.update((steps) => new Set([...steps, step]));
    }

    /**
     * The running workout saved in Create with changes (`edited`): the run takes them from
     * where it is, as long as they keep it to the same clock (see `canTakeEdit()`). Sets done
     * already stay as they were, as with a swap. Returns whether it took them; if not, they're
     * for next time, as is any change once the run's over.
     */
    takeEdit(edited: Workout): boolean {
        this.sync();
        const workout = this.workout();
        const running = this.running();
        const state = this.clockState();
        if (
            !workout ||
            !running ||
            !state ||
            workout.id !== edited.id ||
            this.summaryOpen() ||
            !canTakeEdit(workout, edited)
        ) {
            return false;
        }
        const from = runPosition(state.round, state.stepIndex, runPlan(running).steps.length);
        const taken = this.withWeights(edited);
        this.store.takeActiveEdit(taken, editSwaps(workout, taken, from));
        return true;
    }

    /**
     * End workout: the run is logged as it stands, any alarm sounding is silenced, and the
     * summary opens. The run is kept, paused, until the summary is closed with stop(), so
     * back() can take it up again.
     */
    end() {
        this.sync();
        this.store.pause();
        this.recordRun('stopped');
        this.alarms.cancel();
        this.ending.set(true);
    }

    /** From the summary back to the run, still paused where it was ended. */
    back() {
        this.ending.set(false);
    }

    /**
     * Corrects a set already done, from the summary, and updates its history entry. Only
     * this run's record changes; useSetsNextTime() carries it over to the saved workout.
     */
    changeSet(index: number, change: { reps?: number; weight?: number | undefined }) {
        const set = this.store.activeSets()[index];
        if (!set) {
            return;
        }
        const reps = change.reps ?? set.reps;
        const weight = 'weight' in change ? change.weight : set.weight;
        const { weight: _old, ...rest } = set;
        this.store.updateActiveSet(index, {
            ...rest,
            reps,
            ...(weight === undefined ? {} : { weight }),
        });
        this.recordRun(this.isComplete() ? 'finished' : 'stopped');
    }

    /**
     * Logs the set time ran out in (see unloggedLastSet), with how many reps were done of it
     * and the step's weight, and updates the history entry.
     */
    logLastSet(reps: number) {
        const last = this.unloggedLastSet();
        if (!last || reps < 1) {
            return;
        }
        const { name, weight, exerciseId } = last.step;
        this.store.addActiveSet({
            round: last.round,
            step: last.place.step,
            ...placeFields(last.place),
            name,
            reps,
            ...(weight === undefined ? {} : { weight }),
            ...(exerciseId === undefined ? {} : { exerciseId }),
        });
        this.recordRun('finished');
    }

    /** The set time ran out in is left out, as none of it was done: on to the summary. */
    passLastSet() {
        this.store.passLastSet();
    }

    private readonly _steppedUp = signal<ReadonlySet<number>>(new Set());
    /**
     * The steps given a Next time step-up on the summary (PRG-10), by their place in the
     * workout, which useSetsNextTime() leaves as they are.
     */
    readonly steppedUp = this._steppedUp.asReadonly();

    /** Step `step` was given a step-up on the summary, which "Yes, use next time" keeps. */
    keepStepUp(step: number) {
        this._steppedUp.update((steps) => new Set([...steps, step]));
    }

    /**
     * Makes each rep step of the saved workout start next time from its sets in this run, e.g.
     * after the summary's sets were corrected: each set as it was last done (both sides as one,
     * the second), and any not done as it was. Sets that came out alike are one reps and
     * weight; sets that differ vary (BLD-11), so a pyramid worked out mid-workout is kept. A
     * set cut short by a time limit doesn't count, as it wasn't all of the step. A step given a
     * step-up on the summary keeps it, as that was asked for since (see steppedUp).
     */
    useSetsNextTime() {
        const workout = this.running();
        const state = this.clockState();
        if (!workout) {
            return;
        }
        // The step time ran out on, which isn't done
        const cutAt = state?.cutShort ? placeAt(workout, state.stepIndex) : null;
        const cutShort = (set: RepSet) => !!cutAt && isSetAt(set, state!.round, cutAt);
        const done = this.store.activeSets().filter((set) => !cutShort(set));
        const lastSets = new Map(done.map((set) => [`${set.step}/${set.set ?? 0}`, set]));
        const rounds = stepRounds(workout);
        allSteps(workout).forEach((step, stepIndex) => {
            if (
                step.kind !== 'reps' ||
                this._steppedUp().has(stepIndex) ||
                (this.swappedSteps().has(stepIndex) && !this._keptSwaps().has(stepIndex)) ||
                !done.some((set) => set.step === stepIndex)
            ) {
                return;
            }
            const amounts = Array.from({ length: rounds[stepIndex] }, (_, set): RepSetAmount => {
                const { reps, weight } =
                    lastSets.get(`${stepIndex}/${set}`) ?? (stepForSet(step, set) as RepStep);
                return { reps, ...(weight === undefined ? {} : { weight }) };
            });
            const [first] = amounts;
            const alike = amounts.every(
                (amount) => amount.reps === first.reps && amount.weight === first.weight
            );
            const { sets: _sets, weight: _weight, ...rest } = step;
            this.store.updateActiveStep(stepIndex, {
                ...rest,
                ...first,
                ...(alike ? {} : { sets: amounts }),
            });
        });
    }

    /**
     * Ends the run for good, logging it (as finished if it was), and silences any alarm still
     * sounding.
     */
    stop() {
        this.sync();
        this.recordRun(this.outcome());
        this.store.stop();
        this.alarms.cancel();
        this._held.set(false);
        this.ending.set(false);
    }

    /**
     * How the run's logged if it ends now: finished at the end, even while it's asking about
     * exercises put aside (see `askingFinish`), as everything else in the workout has been
     * done; but not once ended with End workout there (e.g. by swiping the run bar), which
     * leaves them undone and logs it as ended, as its summary says.
     */
    private outcome(): HistoryEntry['outcome'] {
        return this.isComplete() || (this.askingFinish() && !this.ending())
            ? 'finished'
            : 'stopped';
    }

    /**
     * Lets the run past its end, where it holds while asking about exercises put aside (see
     * `askingFinish`): the clock goes back to the end, as the time spent deciding isn't the
     * workout's, and alarms due by now were heard already; with `doingOne`, but for the start
     * of a step done there now. Returns where the clock is, for a step to be picked to run
     * from (see `pickAt()`), or null when it isn't asking.
     */
    leaveFinish(doingOne: boolean): { atMs: number; repStepsDone: number } | null {
        this.sync();
        const workout = this.running();
        const elapsedMs = this.elapsedMs();
        if (!this.askingFinish() || !workout || elapsedMs === null) {
            return null;
        }
        const endMs = workoutSeconds(workout) * 1000;
        const now = this.now();
        this.store.passHeld(elapsedMs - endMs);
        this.resumedAt.set(doingOne ? now - 1 : now);
        return { atMs: endMs, repStepsDone: this.store.activeRepStepsDone() };
    }

    /** The run's id in the history, or null with no run. */
    runId(): string | null {
        const workout = this.workout();
        const runStartedAt = this.store.activeRunStartedAt();
        return workout && runStartedAt !== null ? historyId(runStartedAt, workout.id) : null;
    }

    sync() {
        this.now.set(Date.now());
        this.passLaterRunOut();
    }

    /**
     * Takes each timed step done later (RUN-16) off the queue once it's run its time, moving
     * the start time on by it (see `laterRunOut()`). What's shown doesn't change, as
     * `laterAt()` already takes it out of the clock: only what's saved does.
     */
    private passLaterRunOut() {
        const workout = this.running();
        const clockMs = this.clockMs();
        const later = this.store.activeLater();
        const done =
            workout &&
            clockMs !== null &&
            laterRunOut(workout, later.queue, clockMs, this.store.activeRepStepsDone());
        if (!done) {
            return;
        }
        this.store.passLater(done.ranMs, { ...passFirst(later), done: [...later.done, done] }, {});
        this.passLaterRunOut();
    }

    /**
     * How long until the next tick: the next quarter second of the clock, or the next alarm
     * if that's sooner. Steps start on whole seconds of the clock, but a time limit's end
     * needn't (it's moved by the time on rep steps), so a tick lands on each alarm too: the
     * face rolls on and the phone vibrates in the very tick the beep was booked for, rather
     * than up to a quarter second after it.
     */
    private msToNextTick(): number {
        const now = Date.now();
        const elapsedMs = now - (this.store.activeWorkoutStartedAt() ?? now);
        const toQuarter = TICK_MS - (((elapsedMs % TICK_MS) + TICK_MS) % TICK_MS);
        const nextAlarm = this.alarmEvents()
            .map((event) => event.at - now)
            .filter((ms) => ms > 0);
        return Math.min(toQuarter, ...nextAlarm);
    }

    /**
     * Adds this run to the history. A stopped run is only logged once at least one step
     * has been done, so starting a workout by mistake and stopping it leaves no trace.
     */
    private recordRun(outcome: HistoryEntry['outcome']) {
        const workout = this.running();
        const state = this.clockState();
        const id = this.runId();
        const startedAt = this.store.activeWorkoutStartedAt();
        const elapsedMs = this.elapsedMs();
        if (!workout || !state || !id || startedAt === null || elapsedMs === null) {
            return;
        }
        const finished = outcome === 'finished';
        if (!finished && state.round === 0 && state.stepIndex === 0) {
            return;
        }
        // A finish is dated when the workout actually ended, even if the page only notices
        // later (e.g. it was in the background); startedAt has moved on by any pauses and by
        // the time spent on rep steps, which the clock leaves out, and back by any time
        // skipped, which it adds. A time limit ends when the clock and the time off it add up
        // to it, or at the end of the timed exercise it ran out in.
        const limit = workout.timeLimitSeconds;
        const offClockMs = this.store.activeOffClockMs();
        const finishMs =
            limit === undefined
                ? workoutSeconds(workout) * 1000
                : timeLimitEnd(workout, this.store.activeRepStepsDone(), offClockMs).endMs;
        const countdownMs = finished ? finishMs : elapsedMs;
        const activeSeconds = Math.floor((countdownMs + offClockMs) / 1000);
        const sets = this.sets();
        const headings = placedHeadings(workout);
        const supersets = placedSupersets(workout);
        // The time on rep steps done, for the estimate to learn your pace from their sets
        const repSeconds = sets.some((set) => !isTimedSet(set))
            ? Math.round(this.store.activeRepMs() / 1000)
            : null;
        const timeLimit =
            limit === undefined
                ? {}
                : {
                      timeLimitSeconds: limit,
                      ...(finished ? { stepsIntoRound: stepsIntoRound(workout, state) } : {}),
                  };
        this.history.record({
            id,
            workoutId: workout.id,
            title: workout.title,
            startedAt: this.store.activeRunStartedAt()!,
            endedAt: finished ? startedAt + countdownMs : Date.now(),
            activeSeconds,
            // When time ran out, the round it was in is the full rounds done
            roundsCompleted: finished && limit === undefined ? workout.repeats : state.round,
            totalRounds: workout.repeats,
            outcome,
            ...timeLimit,
            ...(sets.length > 0 ? { sets } : {}),
            ...(headings.length > 0 ? { headings } : {}),
            ...(supersets.length > 0 ? { supersets } : {}),
            ...(repSeconds === null ? {} : { repSeconds }),
        });
    }
}
