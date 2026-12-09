import { computed, inject, Injectable, untracked } from '@angular/core';
import { formatWeight, weightIn } from '../models/weight';
import {
    hasSets,
    GroupSet,
    RepStep,
    repStepsPerRound,
    runPlan,
    runsUntilStopped,
    sideName,
    Step,
    secondName,
    shownName,
    stepKindName,
    StepKind,
    workoutSeconds,
} from '../models/workout';
import { formatSeconds } from '../shared/format-time';
import { ActiveRunService } from '../shared/run/active-run.service';
import { ExerciseStore } from '../shared/state/exercise-store.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { StripStep } from './step-strip/step-strip.component';
import { STEP_COUNTDOWN } from '../models/alarm-schedule';
import { placeAt, WorkoutState } from '../models/workout-state';
import { roundDots, secondSide, setDots, setOf, setText, startsSet } from './round-progress';

/** Each kind of step's icon by its name, so the kinds aren't told apart by colour alone. */
const KIND_ICONS: Record<StepKind, string> = {
    work: 'timer',
    rest: 'self_improvement',
    reps: 'fitness_center',
};

// The countdown of a timed step pops on each of its last this many seconds
const POP_SECONDS = 3;

/**

/**
 * What the workout page shows, worked out from the run in ActiveRunService: only reading it.
 * One for each workout page, shared with the parts of it.
 */
@Injectable()
export class WorkoutView {
    private readonly run = inject(ActiveRunService);
    private readonly workoutStore = inject(WorkoutStore);
    private readonly settings = inject(SettingsStore);
    private readonly exercises = inject(ExerciseStore);

    readonly workout = this.run.workout;
    /** The workout as it runs, with how it does exercises each side: what its plan is made of. */
    readonly running = this.run.running;
    /** Paused, as shown: not while the run's only held, for the tour of the page (RUN-13). */
    readonly isPaused = computed(() => this.run.isPaused() && !this.run.held());
    /** The summary is open over the page, so its keys are left to it. */
    readonly summaryOpen = this.run.summaryOpen;
    readonly state = this.run.state;
    readonly nextState = this.run.nextState;
    /**
     * Where the clock is, for the round line: the step on now, or, during a step skipped
     * earlier and done later (RUN-16), the place the run carries on from.
     */
    private readonly clockState = this.run.clockState;

    readonly isWorkActive = computed(() => this.state()?.phase === 'work');
    readonly isRestActive = computed(() => this.state()?.phase === 'rest');
    readonly isRepsActive = computed(() => this.state()?.phase === 'reps');
    /**
     * A timed exercise after a long rest waiting for Start (see `ActiveRunService.waiting`):
     * the big button is Start, in Pause's place, and Space presses it.
     */
    readonly isWaiting = computed(() => this.run.waiting() && !this.isPaused());
    readonly isComplete = computed(() => this.state()?.phase === 'complete');
    /** The rep step's count, e.g. 20, or 0 when it isn't a rep step. */
    readonly reps = computed(() => {
        const step = this.state()?.step;
        return step?.kind === 'reps' ? step.reps : 0;
    });
    /** The rep step's weight, e.g. "60 kg", or '' when there's none. */
    readonly weight = computed(() => {
        const step = this.state()?.step;
        return step?.kind === 'reps' ? this.weightText(step) : '';
    });

    readonly weightUnit = this.settings.weightUnit;

    /** The rep step's weight as its wheel shows it, or 0 for none. */
    readonly weightValue = computed(() => {
        const step = this.state()?.step;
        return step?.kind === 'reps' && step.weight ? weightIn(step.weight, this.weightUnit()) : 0;
    });
    /** The rep set being waited on, so Done swells once for each. */
    readonly currentSet = computed(() => {
        const state = this.state();
        return state?.phase === 'reps'
            ? `${this.workoutStore.activeRunStartedAt()}-${this.workoutStore.activeRepStepsDone()}`
            : null;
    });

    /** Rounds left, including the one in progress. */
    readonly repeats = computed(() => this.state()?.roundsLeft ?? 0);
    readonly untilStopped = computed(() => {
        const workout = this.workout();
        return workout !== null && runsUntilStopped(workout);
    });
    /** As many rounds as fit in a time limit, rather than a number of them. */
    readonly timeLimited = computed(() => this.workout()?.timeLimitSeconds !== undefined);
    /**
     * Time left of the time limit, e.g. "12:34 left", or '' without one. Once it's run out
     * part-way through a timed exercise, which runs on to its end, "Time's up · finish this
     * one".
     */
    readonly timeLeft = computed(() => {
        const ms = this.run.timeLeftMs();
        if (ms === null) {
            return '';
        }
        if (ms === 0 && !this.run.isComplete()) {
            return "Time's up · finish this one";
        }
        return `${formatSeconds(Math.ceil(ms / 1000))} left`;
    });
    /** The last 10 seconds of a time limit, as the countdown beeps. */
    readonly timeNearlyUp = computed(() => {
        const ms = this.run.timeLeftMs();
        return ms !== null && ms <= 10_000;
    });
    /**
     * Time left of the whole workout, e.g. "12:34", for a set number of rounds of timed steps
     * only: '' with a time limit (which has its own), until stopped, or with rep steps, which
     * take as long as they take.
     */
    readonly totalLeft = computed(() => {
        const workout = this.running();
        const elapsedMs = this.run.elapsedMs();
        if (
            !workout ||
            elapsedMs === null ||
            this.timeLimited() ||
            this.untilStopped() ||
            repStepsPerRound(workout) > 0
        ) {
            return '';
        }
        const seconds = Math.max(0, Math.ceil(workoutSeconds(workout) - elapsedMs / 1000));
        return formatSeconds(seconds);
    });
    /** The round in progress, counting from 1. */
    readonly roundNumber = computed(() => (this.clockState()?.round ?? 0) + 1);

    /**
     * The set in progress of an exercise with more than one, e.g. set 1 (from 0) of 3, or
     * null. The rest after a set is part of that set.
     */
    readonly groupSet = computed(() => {
        const state = this.clockState();
        const workout = this.running();
        return state && workout && state.phase !== 'complete'
            ? setOf(workout, state.stepIndex)
            : null;
    });

    /**
     * Whether to say which step it is (the step strip, and to screen readers). Only for rounds
     * with more than one work or rep step: a plain work-and-rest workout doesn't need
     * "step 1 of 2". Nor does a workout with sets, whose round line says which set it's on.
     */
    readonly showStepCount = computed(() => {
        const workout = this.running();
        return (
            !!workout &&
            !hasSets(workout) &&
            runPlan(workout).steps.filter((step) => step.kind !== 'rest').length > 1
        );
    });
    /**
     * The step's name, or "Rest" or "Reps" for an unnamed one. Unnamed work shows just the
     * time.
     */
    readonly stepLabel = computed(() => {
        const step = this.state()?.step;
        return (
            (step && shownName(step)) ||
            (step && step.kind !== 'work' ? stepKindName(step.kind) : '')
        );
    });
    /** "Left side" or "Right side" for a step done each side (BLD-10), or ''. */
    readonly sideLabel = computed(() => {
        const state = this.state();
        const workout = this.running();
        const side = state && workout ? placeAt(workout, state.stepIndex)?.side : undefined;
        return side ? sideName(side) : '';
    });
    /**
     * Whether the run has a section line (RUN-10): it has headings, or more than one exercise
     * to count. Kept for the whole run, so its room doesn't come and go.
     */
    readonly showSection = computed(() => {
        const workout = this.running();
        return (
            !!workout &&
            (runPlan(workout).exercises > 1 ||
                workout.blocks.some((block) => block.kind === 'heading'))
        );
    });
    /**
     * What the section line says: the heading of the part it's in, if there's one before it,
     * and which exercise it's on of how many, a superset counting as one, e.g. "Knee
     * rehabilitation · 2 of 7". Null once finished.
     */
    readonly section = computed(() => {
        const state = this.state();
        const workout = this.running();
        if (!state || !workout || state.phase === 'complete' || !this.showSection()) {
            return null;
        }
        const plan = runPlan(workout);
        const at = plan.sections[state.stepIndex];
        if (!at) {
            return null;
        }
        return {
            heading: state.later ? 'Skipped earlier' : at.heading,
            count: plan.exercises > 1 ? { exercise: at.exercise, of: plan.exercises } : null,
            starts: at.starts,
        };
    });
    /** Your note on the step's exercise (EXR-10), e.g. "Pause at the bottom", or ''. */
    readonly exerciseNote = computed(() => {
        const step = this.state()?.step;
        return step?.exerciseId ? (this.exercises.noteFor(step.exerciseId) ?? '') : '';
    });
    /** The step's exercise, for its details from the (i) beside its name (RUN-9). */
    readonly stepExercise = computed(() => {
        const id = this.state()?.step?.exerciseId;
        return id ? this.exercises.byId(id) : undefined;
    });
    /**
     * A pair's (BLD-19) two, each its name as the face shows it and its exercise, for each one's
     * details from its name; null for a step that isn't a pair.
     */
    readonly stepPair = computed(() => {
        const step = this.state()?.step;
        if (step?.kind !== 'reps' || !step.then || !step.name.trim()) {
            return null;
        }
        const exercise = (id?: string) => (id ? this.exercises.byId(id) : undefined);
        return {
            first: { name: step.name.trim(), exercise: exercise(step.exerciseId) },
            then: { name: secondName(step.then), exercise: exercise(step.then.exerciseId) },
        };
    });
    /** The next step's exercise, for its details and Swap from the Up next card (RUN-11). */
    readonly nextExercise = computed(() => {
        const id = this.nextState()?.step?.exerciseId;
        return id ? this.exercises.byId(id) : undefined;
    });

    /**
     * What's over the greyed ring while paused: the step's name, with its exercise's (i); or,
     * in a rest before an exercise, "Rest, then Back squat" with that one's, so it can be
     * looked at and swapped while paused too (RUN-11). Null for no name.
     */
    readonly pausedName = computed(() => {
        const text = this.stepLabel();
        if (!text) {
            return null;
        }
        const own = this.stepExercise();
        if (own) {
            return { text, exercise: own, next: false };
        }
        const next = this.state()?.phase === 'rest' ? this.nextExercise() : undefined;
        // As the step's named, as the Up next card has it
        const nextStep = this.nextState()?.step;
        const name = (nextStep && shownName(nextStep)) || next?.name;
        return next
            ? { text: `${text}, then ${name}`, exercise: next, next: true }
            : { text, exercise: undefined, next: false };
    });

    /**
     * What's next in two parts: its name ("Squats", or "Right side" for a step's second side)
     * and its set and amount ("set 2 of 3 · 10 reps @ 60 kg", "00:45"). Null at the finish.
     */
    private readonly nextParts = computed(() => this.partsOf(this.nextState()));

    /** A step's name, and its set and amount, as `nextParts` says them. */
    private partsOf(next: WorkoutState | null) {
        const step = next?.step;
        if (!step) {
            return null;
        }
        const workout = this.running();
        // Which set, as one starts: a superset's other steps are in the round already said
        const set =
            step.kind !== 'rest' && workout && startsSet(workout, next.stepIndex)
                ? setOf(workout, next.stepIndex)
                : null;
        // A step's second side is the same exercise again, so it's only the side; not one
        // skipped earlier, which comes after something else
        const side = !next.later && workout && secondSide(workout, next.stepIndex);
        const name = side ? sideName(side) : shownName(step) || stepKindName(step.kind);
        const amount = this.amountText(step);
        const detail = side || !set ? amount : `${this.setWords(set)} · ${amount}`;
        return { name, detail, kind: step.kind, side: !!side };
    }

    /**
     * What's after a rest that's next, e.g. "Then Squats" or "Then right side"; or '' for the
     * finish, or a step with no name, as "Then Timed" says nothing to get ready for.
     */
    private readonly thenText = computed(() => {
        const state = this.run.afterNextRest();
        const after = state?.step && shownName(state.step) ? this.partsOf(state) : null;
        if (!after) {
            return '';
        }
        return `Then ${after.side ? after.name.toLowerCase() : after.name}`;
    });

    /** A step's reps and weight, e.g. "10 reps @ 60 kg", or its time, "00:45". */
    private amountText(step: Step): string {
        if (step.kind !== 'reps') {
            return formatSeconds(step.seconds);
        }
        const weight = this.weightText(step);
        return `${step.reps} reps${weight ? ` @ ${weight}` : ''}`;
    }

    /**
     * The exercises skipped to do later (RUN-16), for the list at the top: each one's name,
     * which side and set (with the round, where there's more than one), and its amount.
     */
    readonly aside = computed(() => {
        const workout = this.running();
        // Still there at the end while the run asks about them (see `askingFinish`)
        if (!workout || this.run.isComplete()) {
            return [];
        }
        const rounds = workout.repeats !== 1;
        return this.run.aside().map((later) => {
            const place = placeAt(workout, later.stepIndex);
            const set = setOf(workout, later.stepIndex);
            const where = [
                rounds ? `Round ${later.round + 1}` : '',
                set ? this.setWords(set) : '',
                place?.side ? sideName(place.side) : '',
            ].filter(Boolean);
            return {
                key: `${later.round}-${later.stepIndex}`,
                later: { round: later.round, stepIndex: later.stepIndex },
                name: shownName(later.step) || stepKindName(later.step.kind),
                detail: [...where, this.amountText(later.step)].join(' · '),
            };
        });
    });

    /** e.g. "Plank · 00:45", "Squats · 10 reps @ 60 kg", or "finish" when the workout ends after this step. */
    readonly upNext = computed(() => {
        if (!this.nextState()) {
            return '';
        }
        const parts = this.nextParts();
        return parts ? `${parts.name} · ${parts.detail}` : 'finish';
    });

    /**
     * What's next, for the Up next card under the ring: its name, its set and amount ("Set 2
     * of 3 · 10 reps @ 60 kg"), its kind and icon, and its exercise, whose details and Swap the
     * card's (i) opens (RUN-11). A rest says what's after it too, e.g. "Then Squats", so it
     * can be got ready for before the rest starts. "Finish" before the end; null once finished.
     */
    readonly upNextCard = computed(() => {
        if (!this.nextState()) {
            return null;
        }
        const parts = this.nextParts();
        if (!parts) {
            return {
                name: 'Finish',
                detail: '',
                kind: 'finish',
                icon: 'check',
                exercise: undefined,
                then: '',
            };
        }
        return {
            name: parts.name,
            kind: parts.kind,
            detail: parts.detail.charAt(0).toUpperCase() + parts.detail.slice(1),
            icon: KIND_ICONS[parts.kind],
            exercise: this.nextExercise(),
            then: this.thenText(),
        };
    });

    /**
     * A timed step is nearly over, so "Next:" pulses to get ready: its last 3 seconds, so
     * each beat lands with a countdown beep (`STEP_COUNTDOWN`). Not on a rep step (Done is
     * the cue) or paused.
     */
    readonly nextSoon = computed(() => {
        const state = this.state();
        if (!state || this.isPaused() || (state.phase !== 'work' && state.phase !== 'rest')) {
            return false;
        }
        return state.remainingSeconds <= STEP_COUNTDOWN[0];
    });
    /**
     * Where the pulse starts in its one-second loop, as a negative animation delay, so each
     * beat lands on the clock's second, as the countdown beeps do, however late in the
     * second it started (e.g. on resuming). Worked out as it starts, not every tick.
     */
    readonly pulseDelay = computed(() => {
        if (!this.nextSoon()) {
            return null;
        }
        const state = untracked(this.state);
        return `${-((state?.phaseElapsedMs ?? 0) % 1000)}ms`;
    });

    // The face's text is keyed by step, so a new step's text slides in as the last one's
    // slides out; a new round slides right to left, with the round line, rather than up.
    // Each is a snapshot of what it shows, so the text sliding out keeps its last values
    // rather than showing the new step's.
    /** Which step is showing, so each gets its own text on the face: 'complete' at the end. */
    readonly stepKey = computed(() => {
        const state = this.state();
        return !state || state.phase === 'complete' ? 'complete' : this.keyOf(state);
    });
    keyOf(state: Pick<WorkoutState, 'round' | 'stepIndex' | 'later'>) {
        const later = state.later ? 'later-' : '';
        return `${this.workoutStore.activeRunStartedAt()}-${later}${state.round}-${state.stepIndex}`;
    }
    readonly faceSlides = computed(() => {
        const state = this.state();
        const step = state?.step;
        return [
            {
                key: this.stepKey(),
                complete: !step,
                icon: step ? KIND_ICONS[step.kind] : '',
                label: this.stepLabel(),
                side: this.sideLabel(),
                exercise: this.stepExercise(),
                pair: this.stepPair(),
                reps: this.isRepsActive() ? this.reps() : null,
                weight: this.weight(),
                weightValue: this.weightValue(),
                time: this.time(),
                // A timed step's last seconds: each one pops, to hurry the last effort along
                pop:
                    state?.phase === 'work' &&
                    state.phaseSeconds > POP_SECONDS &&
                    state.remainingSeconds <= POP_SECONDS,
            },
        ];
    });
    readonly roundSlides = computed(() => {
        const set = this.groupSet();
        // Keyed by set too, so each new set's line turns in as a new round's does
        const setKey = set ? `-${this.setStartIndex()}` : '';
        return [
            {
                key: `${this.workoutStore.activeRunStartedAt()}-${this.roundNumber()}${setKey}`,
                round: this.roundNumber(),
                set,
                untilStopped: this.untilStopped(),
                timeLimited: this.timeLimited(),
                timeLeft: this.timeLeft(),
                timeNearlyUp: this.timeNearlyUp(),
                totalRounds: this.totalRounds(),
                totalLeft: this.totalLeft(),
                // The workout's last round, shown only when it has more than one
                last: !set && this.repeats() === 1,
                // The whole workout is this one superset or giant set: just "Round 2 of 3"
                soleGroup: this.soleGroup(),
                // Not with the strip, under a line that already says which round: the dots
                // only said it again (2026-11-23)
                dots: this.stepStrip().length
                    ? []
                    : set
                      ? setDots(set)
                      : this.totalRounds() > 1
                        ? this.roundDots()
                        : [],
                strip: this.stepStrip(),
            },
        ];
    });
    /**
     * The workout is one superset or giant set and nothing else, as Bodyweight basics is, so
     * its rounds are the workout's: "Round 2 of 3", not "Giant set round 2 of 3", a name it
     * needs only to tell it from the rest of a workout.
     */
    private readonly soleGroup = computed(() => {
        const workout = this.running();
        if (!workout) {
            return false;
        }
        const groups = workout.blocks.filter((block) => block.kind === 'group');
        const first = runPlan(workout).sets.find(Boolean);
        return (
            groups.length === 1 && workout.repeats === 1 && !!first && first.group !== 'exercise'
        );
    });

    /**
     * Which set or round, in words: "set 2 of 3", "superset round 2 of 3", or just "round 2 of
     * 3" where the workout is that one group (`soleGroup`), as the round line says it. For Up
     * next, Later's list and what screen readers hear.
     */
    private setWords(set: GroupSet): string {
        return this.soleGroup() ? `round ${set.set + 1} of ${set.of}` : setText(set);
    }

    /** The step in progress began a new round, or a new set, so it slides in sideways. */
    readonly newRound = computed(() => {
        const state = this.state();
        const workout = this.running();
        if (!state || !workout || state.phase === 'complete' || state.later) {
            return false;
        }
        if (state.stepIndex === 0) {
            return state.round > 0;
        }
        // The first step of a set after the first, after the rest that ends the one before
        const { sets } = runPlan(workout);
        const i = state.stepIndex;
        return sets[i].set > 0 && sets[i - 1] !== sets[i];
    });

    /** Where the set in progress begins in the round, which tells one set from the next. */
    private readonly setStartIndex = computed(() => {
        const state = this.clockState();
        const workout = this.running();
        if (!state || !workout) {
            return 0;
        }
        const { sets } = runPlan(workout);
        return sets.indexOf(sets[state.stepIndex]);
    });

    /**
     * The round's steps as a strip in their kinds' colours: done, the one in progress, and
     * those to go. Only where there's more than one work or rep step, and not once finished.
     * In a workout with sets, a superset's round (BLD-12), with the rest after it.
     */
    readonly stepStrip = computed((): StripStep[] => {
        const state = this.clockState();
        const workout = this.running();
        if (!workout || !state || state.phase === 'complete') {
            return [];
        }
        const plan = runPlan(workout);
        const set = plan.sets[state.stepIndex];
        const shown = this.showStepCount()
            ? plan.steps.map((_, i) => i)
            : set && set.group !== 'exercise'
              ? plan.sets.flatMap((other, i) => (other === set ? [i] : []))
              : [];
        // Put aside to do later (RUN-16): not done, so not drawn as done (2026-11-24)
        const aside = new Set(
            this.run
                .aside()
                .filter((later) => later.round === state.round)
                .map((later) => later.stepIndex)
        );
        return shown.map((i) => ({
            kind: plan.steps[i].kind,
            state:
                i === state.stepIndex
                    ? 'current'
                    : aside.has(i)
                      ? 'skipped'
                      : i < state.stepIndex
                        ? 'done'
                        : 'left',
        }));
    });

    private readonly remaining = computed(() => this.state()?.remainingSeconds ?? 0);
    private readonly time = computed(() => formatSeconds(this.remaining()));

    /** How many rounds the workout runs for (0 when it runs until stopped or to a time limit). */
    readonly totalRounds = computed(() =>
        this.untilStopped() ? 0 : (this.workout()?.repeats ?? 0)
    );

    /** One dot per round, for workouts short enough for a row of them to fit on a phone. */
    readonly roundDots = computed(() => roundDots(this.totalRounds(), this.roundNumber() - 1));

    // The ring sweep is a CSS animation that runs for the whole step, so the browser can
    // animate it without repainting. This only changes when a new step starts, which
    // recreates the ring element and restarts the animation from the right point.
    private readonly ringSweep = computed(
        () => {
            const state = this.state();
            // A rep step has no countdown, so its ring is full and still; a timed exercise
            // waiting for Start (RUN-14) hasn't begun, so its ring is empty till Start, when
            // the fill starts afresh (Start moves the start time on, so the key is new)
            if (
                !state ||
                state.phase === 'complete' ||
                state.phase === 'reps' ||
                this.run.waiting()
            ) {
                return null;
            }
            const halfMs = (state.phaseSeconds * 1000) / 2;
            return {
                key: `${this.workoutStore.activeWorkoutStartedAt()}-${this.keyOf(state)}`,
                halfDuration: `${halfMs}ms`,
                // Negative delays start part-way through, e.g. when resuming after a refresh
                firstHalfDelay: `${-state.phaseElapsedMs}ms`,
                secondHalfDelay: `${halfMs - state.phaseElapsedMs}ms`,
            };
        },
        { equal: (a, b) => a?.key === b?.key }
    );

    /** What the ring shows: null once the workout's finished. */
    readonly ringPhase = computed(() => {
        const phase = this.state()?.phase;
        return phase === 'complete' || phase === undefined ? null : phase;
    });

    readonly ringSweeps = computed(() => {
        const sweep = this.ringSweep();
        return sweep ? [sweep] : [];
    });

    readonly progress = computed(() => {
        const state = this.state();
        if (!state) {
            return 0;
        }
        if (state.phase === 'complete') {
            return 1;
        }
        // Nothing to measure while it waits for Done
        if (state.phase === 'reps') {
            return 0;
        }
        return 1 - state.remainingSeconds / state.phaseSeconds;
    });

    readonly progressPercent = computed(() => Math.round(this.progress() * 100));

    /**
     * What screen readers announce. It only changes when a step starts, so the live region
     * speaks at the start of each step and at the end, not every second. With several
     * steps it says which one, so back-to-back steps of the same kind are each announced.
     */
    readonly announcement = computed(() => {
        const state = this.state();
        const workout = this.running();
        if (!state || !workout) {
            return '';
        }
        if (this.isPaused() && state.phase !== 'complete') {
            return 'Paused';
        }
        if (!state.step) {
            return 'Finished';
        }
        const parts: string[] = [];
        // Which part of the workout, as each exercise starts
        const section = this.section();
        if (section?.starts && (section.heading || section.count)) {
            const count = section.count
                ? `exercise ${section.count.exercise} of ${section.count.of}`
                : '';
            parts.push([section.heading, count].filter(Boolean).join(', '));
        }
        if (state.later) {
            parts.push('skipped earlier');
        }
        parts.push(shownName(state.step) || stepKindName(state.step.kind));
        if (this.sideLabel()) {
            parts.push(this.sideLabel().toLowerCase());
        }
        if (state.step.kind === 'reps') {
            const weight = this.weightText(state.step);
            parts.push(`${state.step.reps} reps${weight ? ` at ${weight}` : ''}`);
        }
        if (this.isWaiting()) {
            parts.push('waiting: press Start when you are ready');
        }
        if (this.exerciseNote()) {
            parts.push(`your note: ${this.exerciseNote()}`);
        }
        if (this.showStepCount()) {
            parts.push(`step ${state.stepIndex + 1} of ${runPlan(workout).steps.length}`);
        }
        const set = setOf(workout, state.stepIndex);
        if (set && state.step.kind !== 'rest') {
            const last =
                set.group === 'exercise'
                    ? 'last set'
                    : this.soleGroup()
                      ? 'last round'
                      : `${set.group}, last round`;
            parts.push(set.set === set.of - 1 ? last : this.setWords(set));
        }
        // The round is given as each round starts
        if (state.stepIndex === 0 && !state.later) {
            if (this.timeLimited()) {
                parts.push(`round ${state.round + 1}, ${this.timeLeft()}`);
            } else if (this.untilStopped()) {
                parts.push(`round ${state.round + 1}`);
            } else if (state.roundsLeft === 1 && workout.repeats > 1) {
                parts.push('last round');
            } else {
                parts.push(`round ${state.round + 1} of ${workout.repeats}`);
            }
        }
        return parts.join(', ');
    });

    /** A rep step's weight in the unit chosen in settings, e.g. "60 kg", or '' for none. */
    private weightText(step: RepStep): string {
        return step.weight ? formatWeight(step.weight, this.settings.weightUnit()) : '';
    }

    /** What was left when paused, e.g. "00:23" or "20 reps". */
    readonly pausedOn = computed(() => (this.isRepsActive() ? `${this.reps()} reps` : this.time()));
}

export type FaceSlide = ReturnType<WorkoutView['faceSlides']>[number];
export type RoundSlide = ReturnType<WorkoutView['roundSlides']>[number];
