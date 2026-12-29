import { computed, inject, Service, signal } from '@angular/core';
import {
    BODY_FIGURE_CHOICES,
    BodyFigure,
    Equipment,
    readMyEquipment,
    TRAIN_AT_CHOICES,
    TrainAt,
} from '../../models/exercise';
import {
    DEFAULT_WEEKLY_SETS,
    readWeeklySets,
    TRAINING_GOALS,
    TrainingGoal,
} from '../../models/muscle-balance';
import { cleanName, kettlebellOf, Profile, PROFILE_FIELDS } from '../../models/profile';
import {
    BodyWeightRecord,
    readBodyWeightKg,
    readKettlebellKg,
    WEIGHT_UNITS,
    WeightUnit,
} from '../../models/weight';
import { PLAN_DAYS_A_WEEK } from '../../models/plan';
import { DEFAULT_RUN_SIDES, MAX_SWITCH_SECONDS, Side } from '../../models/workout';
import { WORKOUT_KINDS, WorkoutKind } from '../../models/workout-kind';
import { TourKey, toursSeenOf } from '../../models/tours-seen';
import { SyncClock } from './sync-clock.service';
import { ToursSeen } from './tours-seen.service';

export type Theme = 'dark' | 'light' | 'system';
const THEMES: readonly Theme[] = ['dark', 'light', 'system'];

export interface Settings {
    /** Colour theme; 'system' follows the device's light or dark setting. */
    theme: Theme;
    /** Play a sound as each phase starts. */
    sound: boolean;
    /** Vibrate as each phase starts, where the device can. */
    vibration: boolean;
    /** Light taps as wheels, switches, pickers and tabs move, in the apps (SET-9). */
    haptics: boolean;
    /** Count down the last seconds of each timed step and rest with a beep. */
    countdownBeeps: boolean;
    /** Stop the screen locking during a workout, where the browser can. */
    keepScreenOn: boolean;
    /**
     * A timed exercise after a long rest waits for Start, rather than starting as the rest
     * ends (see `models/wait-to-start.ts`).
     */
    waitToStart: boolean;
    /** What weights are shown and picked in; they're always saved in kg. */
    weightUnit: WeightUnit;
    /** Which figure the body map draws. */
    bodyFigure: BodyFigure;
    /** What you train for, which sets `weeklySets` to start with (PRG-8). */
    trainingGoal: TrainingGoal;
    /**
     * The sets a week each muscle aims at on the muscle bars (PRG-8), fewer for small muscles
     * (`weeklyAim()`). Changing `trainingGoal` puts it back to that goal's default.
     */
    weeklySets: number;
    /** The equipment you have, picked on the Exercises page, in the order it's offered. */
    myEquipment: Equipment[];
    /** Show only the exercises you can do with `myEquipment` on the Exercises page. */
    onlyMyEquipment: boolean;
    /** Which kind of workout the Workouts page lists (LIB-10): all, training or stretches. */
    workoutKind: WorkoutKind;
    /**
     * Your kettlebell's weight in kg, which every kettlebell workout starts from (PRG-14), or
     * null if not known yet. Set on Profile, or by the weight last put on a kettlebell step
     * mid-workout.
     */
    kettlebellWeight: number | null;
    /** Which side an exercise done each side starts with (BLD-10). */
    eachSideFirst: Side;
    /** The countdown between a timed step's two sides, in seconds; 0 for none. */
    switchSidesSeconds: number;
    /** Whether a ready-made plan's card starts with its active rest days in (PLN-6). */
    includeActiveRest: boolean;
    /**
     * The days you can train, from 0 for Monday, that ready-made plans are fitted to (PLN-6);
     * none for each as it comes.
     */
    canTrainOn: number[];
    /** Where you train (NAV-4), as answered in the setup; null if it's not been asked. */
    trainAt: TrainAt | null;
    /**
     * How many days a week you'd like to train (NAV-4), as answered in the setup: the plans
     * training on that many come first (`plansForYou`). Null if it's not been asked.
     */
    daysAWeek: number | null;
    /** What Home greets you by (NAV-4); '' if not given. */
    name: string;
    /**
     * Your body weight in kg, for the calories a workout burns (CAL-2), or null if not given.
     * Health data, so it isn't part of the profile: it syncs on its own, and only with consent
     * (CAL-6).
     */
    bodyWeight: number | null;
    /** When the body weight last changed, by the sync clock; 0 if it never has here. */
    bodyWeightUpdatedAt: number;
    /**
     * When the profile (`PROFILE_FIELDS`), which syncs, last changed; 0 if it never has here,
     * as on a device that's not been set up, or signed out of.
     */
    profileUpdatedAt: number;
}

const DEFAULT_SETTINGS: Settings = {
    theme: 'dark',
    sound: true,
    vibration: true,
    haptics: true,
    countdownBeeps: true,
    keepScreenOn: true,
    waitToStart: true,
    weightUnit: 'kg',
    bodyFigure: 'male',
    trainingGoal: 'muscle',
    weeklySets: DEFAULT_WEEKLY_SETS.muscle,
    myEquipment: [],
    onlyMyEquipment: false,
    workoutKind: 'all',
    kettlebellWeight: null,
    eachSideFirst: DEFAULT_RUN_SIDES.first,
    switchSidesSeconds: DEFAULT_RUN_SIDES.switchSeconds,
    includeActiveRest: true,
    canTrainOn: [],
    trainAt: null,
    daysAWeek: null,
    name: '',
    bodyWeight: null,
    bodyWeightUpdatedAt: 0,
    profileUpdatedAt: 0,
};
const STORAGE_KEY = 'settings';

/**
 * The user's settings, saved in the browser so they apply every time. Most are a choice for
 * each device; the profile among them syncs, so each change to it is dated by the sync clock.
 */
@Service()
export class SettingsStore {
    private readonly clock = inject(SyncClock);
    private readonly tours = inject(ToursSeen);
    private readonly settings = signal<Settings>(loadSettings());

    readonly theme = computed(() => this.settings().theme);
    readonly sound = computed(() => this.settings().sound);
    readonly vibration = computed(() => this.settings().vibration);
    readonly haptics = computed(() => this.settings().haptics);
    readonly countdownBeeps = computed(() => this.settings().countdownBeeps);
    readonly keepScreenOn = computed(() => this.settings().keepScreenOn);
    readonly waitToStart = computed(() => this.settings().waitToStart);
    readonly weightUnit = computed(() => this.settings().weightUnit);
    readonly bodyFigure = computed(() => this.settings().bodyFigure);
    readonly trainingGoal = computed(() => this.settings().trainingGoal);
    readonly weeklySets = computed(() => this.settings().weeklySets);
    readonly myEquipment = computed(() => this.settings().myEquipment);
    readonly onlyMyEquipment = computed(() => this.settings().onlyMyEquipment);
    readonly workoutKind = computed(() => this.settings().workoutKind);
    readonly kettlebellWeight = computed(() => this.settings().kettlebellWeight);
    /** A kettlebell among your equipment, or a weight for one already known. */
    readonly hasKettlebell = computed(
        () => this.myEquipment().includes('kettlebell') || this.kettlebellWeight() !== null
    );
    readonly eachSideFirst = computed(() => this.settings().eachSideFirst);
    readonly switchSidesSeconds = computed(() => this.settings().switchSidesSeconds);
    readonly includeActiveRest = computed(() => this.settings().includeActiveRest);
    readonly canTrainOn = computed(() => this.settings().canTrainOn);
    readonly trainAt = computed(() => this.settings().trainAt);
    readonly daysAWeek = computed(() => this.settings().daysAWeek);
    readonly name = computed(() => this.settings().name);
    readonly bodyWeight = computed(() => this.settings().bodyWeight);
    /** The body weight as it syncs, with consent (CAL-6); null if it's never been set here. */
    readonly bodyWeightRecord = computed(
        (): BodyWeightRecord | null => {
            const { bodyWeight, bodyWeightUpdatedAt } = this.settings();
            return bodyWeightUpdatedAt > 0
                ? { kg: bodyWeight, updatedAt: bodyWeightUpdatedAt }
                : null;
        },
        { equal: (a, b) => a?.updatedAt === b?.updatedAt }
    );

    /** The profile, as it syncs. */
    readonly profile = computed(
        (): Profile => {
            const settings = this.settings();
            return {
                name: settings.name,
                bodyFigure: settings.bodyFigure,
                trainingGoal: settings.trainingGoal,
                weeklySets: settings.weeklySets,
                weightUnit: settings.weightUnit,
                myEquipment: settings.myEquipment,
                ...kettlebellOf(settings.kettlebellWeight),
                ...toursSeenOf(this.tours.all()),
                updatedAt: settings.profileUpdatedAt,
            };
        },
        { equal: (a, b) => a.updatedAt === b.updatedAt }
    );
    /** Whether the profile's been set on this device, or fetched from the account. */
    readonly hasProfile = computed(() => this.settings().profileUpdatedAt > 0);

    /** Changes settings; a change to the profile, or the body weight, is dated, so it syncs. */
    update(changes: Partial<Omit<Settings, 'profileUpdatedAt' | 'bodyWeightUpdatedAt'>>) {
        const settings = this.settings();
        const next = { ...settings, ...changes };
        if (changes.name !== undefined) {
            next.name = cleanName(changes.name);
        }
        // A new goal starts its own sets a week, unless they're changed with it
        if (next.trainingGoal !== settings.trainingGoal && changes.weeklySets === undefined) {
            next.weeklySets = DEFAULT_WEEKLY_SETS[next.trainingGoal];
        }
        if (PROFILE_FIELDS.some((field) => !sameValue(next[field], settings[field]))) {
            next.profileUpdatedAt = this.clock.now(settings.profileUpdatedAt);
        }
        if (next.bodyWeight !== settings.bodyWeight) {
            next.bodyWeightUpdatedAt = this.clock.now(settings.bodyWeightUpdatedAt);
        }
        this.save(next);
    }

    /** Dates the profile as it is, if it's never been: set up, even if nothing was changed. */
    keepProfile() {
        if (!this.hasProfile()) {
            this.save({ ...this.settings(), profileUpdatedAt: this.clock.now() });
        }
    }

    /**
     * A tour's been seen (or turned down): kept here, and with the profile, once there's one.
     * That's dated only just after its last change, so it goes to the account without an old
     * name or goal here winning over one changed since on another device.
     */
    tourSeen(key: TourKey) {
        if (this.tours.has(key)) {
            return;
        }
        const saved = this.tours.add([key]);
        const { profileUpdatedAt } = this.settings();
        if (saved && profileUpdatedAt > 0) {
            this.save({ ...this.settings(), profileUpdatedAt: profileUpdatedAt + 1 });
        }
    }

    /**
     * Takes another copy's profile (from another device) if it changed more recently than this
     * one. Returns whether it did. The tours seen on either are kept whichever it is, and if
     * the copy kept hadn't them all, it's dated just after, so it's sent with them.
     */
    mergeProfile(profile: Profile): boolean {
        const { updatedAt, toursSeen: theirs = [], ...fields } = profile;
        const here = this.settings().profileUpdatedAt;
        const kept = updatedAt >= here ? theirs : this.tours.all();
        this.tours.add(theirs);
        const more = this.tours.all().length > kept.length ? 1 : 0;
        if (updatedAt <= here) {
            if (more) {
                this.save({ ...this.settings(), profileUpdatedAt: here + more });
            }
            return false;
        }
        this.save({
            ...this.settings(),
            ...fields,
            myEquipment: [...fields.myEquipment],
            kettlebellWeight: fields.kettlebellWeight ?? null,
            profileUpdatedAt: updatedAt + more,
        });
        return true;
    }

    /**
     * Takes the body weight kept with the account (CAL-6), from another device, if it changed
     * more recently than this one. Returns whether it did.
     */
    mergeBodyWeight(record: BodyWeightRecord): boolean {
        if (record.updatedAt <= this.settings().bodyWeightUpdatedAt) {
            return false;
        }
        this.save({
            ...this.settings(),
            bodyWeight: record.kg,
            bodyWeightUpdatedAt: record.updatedAt,
        });
        return true;
    }

    /**
     * Leaving an account the body weight was kept with (CAL-6): it goes from this device too,
     * as the account's name does.
     */
    forgetBodyWeight() {
        this.save({ ...this.settings(), bodyWeight: null, bodyWeightUpdatedAt: 0 });
    }

    /**
     * Leaving the account: the name goes, as it's the account's, and the rest stays as this
     * device's choice, but undated, so it isn't sent to the next account signed in here.
     */
    forgetProfile() {
        this.save({ ...this.settings(), name: '', profileUpdatedAt: 0 });
    }

    private save(settings: Settings) {
        this.settings.set(settings);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
}

function sameValue(a: unknown, b: unknown): boolean {
    return Array.isArray(a) && Array.isArray(b)
        ? a.length === b.length && a.every((item, i) => item === b[i])
        : a === b;
}

// Anything missing or unreadable falls back to the default, so a bad value can't break the app
function loadSettings(): Settings {
    let saved: Record<string, unknown> = {};
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
        if (typeof parsed === 'object' && parsed !== null) {
            saved = parsed as Record<string, unknown>;
        }
    } catch {
        // Corrupted: use the defaults
    }
    const flag = (
        key:
            | 'sound'
            | 'vibration'
            | 'haptics'
            | 'countdownBeeps'
            | 'keepScreenOn'
            | 'waitToStart'
            | 'onlyMyEquipment'
            | 'includeActiveRest'
    ) => (typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_SETTINGS[key]);
    const theme = THEMES.find((t) => t === saved['theme']) ?? DEFAULT_SETTINGS.theme;
    const weightUnit =
        WEIGHT_UNITS.find((u) => u === saved['weightUnit']) ?? DEFAULT_SETTINGS.weightUnit;
    const trainingGoal =
        TRAINING_GOALS.find((g) => g === saved['trainingGoal']) ?? DEFAULT_SETTINGS.trainingGoal;
    return {
        theme,
        sound: flag('sound'),
        vibration: flag('vibration'),
        haptics: flag('haptics'),
        countdownBeeps: flag('countdownBeeps'),
        keepScreenOn: flag('keepScreenOn'),
        waitToStart: flag('waitToStart'),
        weightUnit,
        bodyFigure:
            BODY_FIGURE_CHOICES.find((f) => f === saved['bodyFigure']) ??
            DEFAULT_SETTINGS.bodyFigure,
        trainingGoal,
        weeklySets: readWeeklySets(saved['weeklySets'], trainingGoal),
        // Kept in the order it's offered, so it reads the same however it was picked
        myEquipment: readMyEquipment(saved['myEquipment']) ?? DEFAULT_SETTINGS.myEquipment,
        onlyMyEquipment: flag('onlyMyEquipment'),
        workoutKind:
            WORKOUT_KINDS.find((k) => k === saved['workoutKind']) ?? DEFAULT_SETTINGS.workoutKind,
        kettlebellWeight: readKettlebellKg(saved['kettlebellWeight']),
        eachSideFirst:
            saved['eachSideFirst'] === 'left' || saved['eachSideFirst'] === 'right'
                ? saved['eachSideFirst']
                : DEFAULT_SETTINGS.eachSideFirst,
        switchSidesSeconds:
            Number.isInteger(saved['switchSidesSeconds']) &&
            (saved['switchSidesSeconds'] as number) >= 0 &&
            (saved['switchSidesSeconds'] as number) <= MAX_SWITCH_SECONDS
                ? (saved['switchSidesSeconds'] as number)
                : DEFAULT_SETTINGS.switchSidesSeconds,
        includeActiveRest: flag('includeActiveRest'),
        canTrainOn: readDays(saved['canTrainOn']),
        trainAt: TRAIN_AT_CHOICES.find((at) => at === saved['trainAt']) ?? DEFAULT_SETTINGS.trainAt,
        daysAWeek:
            PLAN_DAYS_A_WEEK.find((days) => days === saved['daysAWeek']) ??
            DEFAULT_SETTINGS.daysAWeek,
        name: typeof saved['name'] === 'string' ? cleanName(saved['name']) : DEFAULT_SETTINGS.name,
        bodyWeight: readBodyWeightKg(saved['bodyWeight']) ?? DEFAULT_SETTINGS.bodyWeight,
        bodyWeightUpdatedAt:
            Number.isSafeInteger(saved['bodyWeightUpdatedAt']) &&
            (saved['bodyWeightUpdatedAt'] as number) >= 0
                ? (saved['bodyWeightUpdatedAt'] as number)
                : DEFAULT_SETTINGS.bodyWeightUpdatedAt,
        profileUpdatedAt:
            Number.isSafeInteger(saved['profileUpdatedAt']) &&
            (saved['profileUpdatedAt'] as number) >= 0
                ? (saved['profileUpdatedAt'] as number)
                : DEFAULT_SETTINGS.profileUpdatedAt,
    };
}

/** Days of the week, from 0 for Monday, each once and in order; none if it isn't a list. */
function readDays(value: unknown): number[] {
    return Array.isArray(value)
        ? [...new Set(value)]
              .filter((day): day is number => Number.isInteger(day) && day >= 0 && day < 7)
              .sort((a, b) => a - b)
        : [];
}
