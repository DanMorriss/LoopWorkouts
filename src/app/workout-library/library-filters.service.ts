import { computed, inject, Service, signal } from '@angular/core';
import { isActiveRest } from '../models/active-rest';
import { MUSCLE_LABELS, MuscleGroup } from '../models/exercise';
import { aToZ, Workout } from '../models/workout';
import { canDoWorkoutWith, filterWorkouts, WorkoutFilters } from '../models/workout-filter';
import { WorkoutKind } from '../models/workout-kind';
import { counted } from '../shared/format-count';
import { ExerciseStore } from '../shared/state/exercise-store.service';
import { Favourites } from '../shared/state/favourites.service';
import { HistoryStore } from '../shared/state/history-store.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import { WorkoutStore } from '../shared/state/workout-store.service';

/** How many ready-made workouts For your equipment shows, with none of yours yet. */
const FOR_YOU = 3;

/** One list of cards on the Workouts page, with the heading over it, if any. */
export interface LibrarySection {
    id: 'yours' | 'for-you' | 'training' | 'stretches';
    heading: string | null;
    workouts: Workout[];
}

/** A filter that's on, as the page shows it: what it's called, and how to take it off. */
export interface FilterOn {
    id: string;
    label: string;
    off: () => void;
}

export const WORKOUT_KIND_CHOICES: readonly { value: WorkoutKind; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'training', label: 'Training' },
    { value: 'stretches', label: 'Stretches' },
];

/**
 * What the Workouts page is searched and filtered by, and the workouts it leaves: yours, your
 * own and your favourites, first, the last done first (LIB-11), then the ready-made ones
 * (LIB-6), those your equipment allows first, then the workouts of only stretches (LIB-10). Kept for as long as the app's open, so coming back from a workout's details
 * finds the list as it was; the kind of workout and Only what I have are settings, so they're
 * kept for good, and Only what I have is shared with the Exercises list.
 */
@Service()
export class LibraryFilters {
    private readonly workouts = inject(WorkoutStore);
    private readonly exercises = inject(ExerciseStore);
    private readonly settings = inject(SettingsStore);
    private readonly favouriteIds = inject(Favourites).ids;
    private readonly history = inject(HistoryStore);

    /** All, Training or Stretches (LIB-10), remembered with the settings. */
    readonly kind = this.settings.workoutKind;
    /** Only your own workouts, not the ready-made ones. */
    readonly mine = signal(false);
    readonly query = signal('');
    readonly favourites = signal(false);
    readonly muscles = signal<MuscleGroup[]>([]);

    private readonly filters = computed<WorkoutFilters>(() => ({
        kind: this.kind(),
        query: this.query(),
        favourites: this.favourites(),
        muscles: this.muscles(),
        onlyMine: this.settings.onlyMyEquipment(),
        myEquipment: this.settings.myEquipment(),
    }));

    /** The workouts that pass the search and filters, A to Z. */
    private readonly found = computed(() => {
        const favourites = this.favouriteIds();
        return aToZ(
            filterWorkouts(
                this.mine() ? this.workouts.workouts() : this.workouts.allWorkouts(),
                this.filters(),
                (id) => this.exercises.byId(id),
                (id) => favourites.has(id)
            )
        );
    });

    /**
     * The lists shown (LIB-11): Yours, your own workouts and your favourites, the last done
     * first, then those never done, A to Z; then the ready-made ones, with any equipment picked
     * those using it first, then those needing none, then the rest, each A to Z (with none of
     * yours yet and nothing filtered, the first few under For your equipment); then the workouts of only stretches, A to Z,
     * under their own heading when All's picked (LIB-10). Yours and Ready-made have headings
     * when both are there. A list with nothing in it isn't there.
     */
    readonly sections = computed((): LibrarySection[] => {
        const found = this.found();
        const favourites = this.favouriteIds();
        const ownIds = new Set(this.workouts.workouts().map((workout) => workout.id));
        const training = found.filter((workout) => !isActiveRest(workout));
        const isYours = (workout: Workout) => ownIds.has(workout.id) || favourites.has(workout.id);
        const last = this.history.lastDone();
        const yours = training
            .filter(isYours)
            .sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0));
        const kit = this.settings.myEquipment();
        const byId = (id: string) => this.exercises.byId(id);
        // Those using your equipment first, then those needing none, then the rest
        const fit = (workout: Workout) =>
            !kit.length || !canDoWorkoutWith(workout, kit, byId)
                ? 2
                : canDoWorkoutWith(workout, [], byId)
                  ? 1
                  : 0;
        const readyMade = training
            .filter((workout) => !isYours(workout))
            .sort((a, b) => fit(a) - fit(b));
        // With none of yours yet, and nothing searched or filtered, the few that suit your
        // equipment best come first, under their own heading, so there's somewhere to start
        const forYou =
            !yours.length && !this.active() && kit.length
                ? readyMade.filter((workout) => fit(workout) === 0).slice(0, FOR_YOU)
                : [];
        const rest = readyMade.slice(forYou.length);
        const both = (yours.length > 0 || forYou.length > 0) && rest.length > 0;
        const sections: LibrarySection[] = [
            { id: 'yours', heading: both ? 'Yours' : null, workouts: yours },
            { id: 'for-you', heading: 'For your equipment', workouts: forYou },
            {
                id: 'training',
                heading: both ? (forYou.length ? 'More ready-made' : 'Ready-made') : null,
                workouts: rest,
            },
            {
                id: 'stretches',
                heading: this.kind() === 'all' ? 'Stretches' : null,
                workouts: found.filter((workout) => isActiveRest(workout)),
            },
        ];
        return sections.filter((section) => section.workouts.length > 0);
    });
    /** Every workout shown, in the order shown. */
    readonly shown = computed(() => this.sections().flatMap((section) => section.workouts));

    /**
     * How many show while any is hidden: "3 of 20 workouts", or with none, what wasn't found,
     * 'No workouts with "zumba"', or "No workouts match" the filters alone. Null when
     * nothing's hidden.
     */
    readonly shownCount = computed(() => {
        const shown = this.shown().length;
        const all = this.workouts.allWorkouts().length;
        if (shown === all) {
            return null;
        }
        if (shown) {
            return `${shown} of ${counted(all, 'workout')}`;
        }
        const query = this.query().trim();
        return query
            ? `No workouts with "${query}"`
            : (this.empty()?.status ?? 'No workouts match');
    });

    /**
     * Where to go from nothing shown: with only My own or Favourites on, and nothing yet to
     * show, how to have some, rather than a search to change; else a search or fewer filters.
     */
    readonly noneHint = computed(
        () =>
            this.empty()?.hint ??
            "Try an exercise's name, such as squat, or fewer filters. Or make your own with New."
    );

    /** My own or Favourites, alone, with none yet: what it says, and how to have some. */
    private readonly empty = computed(() => {
        const alone =
            this.kind() === 'all' &&
            this.query().trim() === '' &&
            !this.muscles().length &&
            !this.settings.onlyMyEquipment();
        if (!alone || this.shown().length) {
            return null;
        }
        if (this.mine() && !this.favourites() && !this.workouts.workouts().length) {
            return {
                status: 'None of your own yet',
                hint: 'Make one with New, or make a copy of a ready-made one from its ⋮ menu, to change it as you like.',
            };
        }
        if (this.favourites() && !this.mine() && !this.favouriteIds().size) {
            return {
                status: 'No favourites yet',
                hint: 'Tap the heart on a workout to keep it here, and at the top of the list.',
            };
        }
        return null;
    });

    /** Whether any search or filter is on, for Clear to take off. */
    readonly active = computed(() => this.query().trim() !== '' || this.on().length > 0);

    /** Each filter that's on, in the order the sheet has them; the search isn't one. */
    readonly on = computed((): FilterOn[] => {
        const kind = WORKOUT_KIND_CHOICES.find(({ value }) => value === this.kind());
        const on: FilterOn[] = [];
        if (kind && kind.value !== 'all') {
            on.push({ id: 'kind', label: kind.label, off: () => this.setKind('all') });
        }
        if (this.favourites()) {
            const off = () => this.favourites.set(false);
            on.push({ id: 'favourites', label: 'Favourites', off });
        }
        if (this.mine()) {
            on.push({ id: 'mine', label: 'My own', off: () => this.mine.set(false) });
        }
        for (const muscle of this.muscles()) {
            const off = () => this.muscles.update((picked) => picked.filter((m) => m !== muscle));
            on.push({ id: muscle, label: MUSCLE_LABELS[muscle], off });
        }
        if (this.settings.onlyMyEquipment()) {
            const off = () => this.settings.update({ onlyMyEquipment: false });
            on.push({ id: 'kit', label: 'What I have', off });
        }
        return on;
    });

    setKind(kind: WorkoutKind) {
        this.settings.update({ workoutKind: kind });
    }

    /** Shows everything again: no search, and no filters. */
    clear() {
        this.query.set('');
        this.clearFilters();
    }

    /** Takes every filter off, leaving the search. */
    clearFilters() {
        this.mine.set(false);
        this.favourites.set(false);
        this.muscles.set([]);
        if (this.kind() !== 'all' || this.settings.onlyMyEquipment()) {
            this.settings.update({ workoutKind: 'all', onlyMyEquipment: false });
        }
    }
}
