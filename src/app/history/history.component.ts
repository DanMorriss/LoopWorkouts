import { DatePipe } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HistoryEntry, inLastSevenDays, withSetChanges } from '../models/history';
import { sinceLastTime } from '../models/since-last-time';
import { changeSmoothly } from '../shared/layout-change';
import { injectPrefersReducedMotion } from '../shared/reduced-motion';
import { HistoryStore } from '../shared/state/history-store.service';
import { ShownHistory } from './shown-history';
import { searchLog } from './log-search';
import { ExerciseStore } from '../shared/state/exercise-store.service';
import { SearchFieldComponent } from '../shared/components/search-field/search-field.component';
import { counted } from '../shared/format-count';
import { provideShownHistoryWithSample } from './shown-history-with-sample';
import { UndoService } from '../shared/undo/undo.service';
import { HistoryEntryComponent } from './history-entry/history-entry.component';
import { ExercisesThisWeekComponent } from './exercises-this-week/exercises-this-week.component';
import { WeekBestsComponent } from './week-bests/week-bests.component';
import { MusclesThisWeekComponent } from './muscles-this-week/muscles-this-week.component';
import { TimePerWeekComponent } from './time-per-week/time-per-week.component';
import { dayKey, entryName, formatDuration, recentDayName } from './history-format';
import { injectFocusAfterRender } from '../shared/focus-after-render';
import { SetsChanged } from './set-lines/change-set-lines.component';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';

interface DayGroup {
    /** e.g. "2026-10-18", for tracking and ids. */
    key: string;
    /** "Today", "Yesterday", or the date. */
    label: string;
    /** For days before yesterday, the date to format; null for Today and Yesterday. */
    date: number | null;
    entries: HistoryEntry[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** How far back the log goes to start with; older workouts are behind Show older. */
const RECENT_DAYS = 28;

/**
 * The Progress tab: the last seven days, the time per week (PRG-12), the muscles worked this week (PRG-6, PRG-8), the
 * exercises done this week with their new bests (PRG-13), then the log, every workout done by day, whose sets can be corrected (HIS-6). The workout to do next is on Today and the workout summary,
 * not here. Its address stays /history, as links to a run in it use it. Arriving from the workout summary, `?run=<id>` highlights that run and
 * brings it into view, and `?note=<id>` does the same with its note box open.
 */
@Component({
    selector: 'app-history',
    imports: [
        TopBarComponent,
        DatePipe,
        ExercisesThisWeekComponent,
        WeekBestsComponent,
        HistoryEntryComponent,
        MusclesThisWeekComponent,
        RouterLink,
        SearchFieldComponent,
        TimePerWeekComponent,
    ],
    templateUrl: './history.component.html',
    styleUrl: './history.component.scss',
    providers: [provideShownHistoryWithSample()],
    host: {
        // A click anywhere else closes an open menu
        '(document:click)': 'openMenuId.set(null)',
    },
})
export class HistoryComponent {
    private readonly history = inject(HistoryStore);
    private readonly exercises = inject(ExerciseStore);
    /** What's listed: the history, or examples while the tour shows the page. */
    protected readonly shown = inject(ShownHistory);
    private readonly injector = inject(Injector);
    private readonly focusAfterRender = injectFocusAfterRender();
    private readonly reducedMotion = injectPrefersReducedMotion();
    private readonly now = Date.now();

    /** What's typed in the log's search, finding workouts by their name or an exercise's. */
    protected readonly logQuery = signal('');
    protected readonly searching = computed(() => this.logQuery().trim() !== '');
    private readonly found = computed(() =>
        searchLog(this.shown.entries(), this.logQuery(), (id) => this.exercises.byId(id)?.name)
    );
    protected readonly foundCount = computed(() => counted(this.found().length, 'workout'));

    /** The workouts found, grouped by the day they started, newest first. */
    protected readonly groups = computed(() => {
        const groups: DayGroup[] = [];
        for (const entry of this.found()) {
            const key = dayKey(entry.startedAt);
            let group = groups.at(-1);
            if (group?.key !== key) {
                const label = recentDayName(entry.startedAt, this.now) ?? '';
                group = { key, label, date: label ? null : entry.startedAt, entries: [] };
                groups.push(group);
            }
            group.entries.push(entry);
        }
        return groups;
    });

    /** Whether the log shows every workout, not only the last RECENT_DAYS days'. */
    protected readonly olderOpen = signal(false);
    private readonly recentFrom = this.now - RECENT_DAYS * DAY_MS;
    /** The days the log shows: the last 4 weeks', or every one once older are shown. */
    protected readonly shownGroups = computed(() =>
        this.olderOpen() || this.searching()
            ? this.groups()
            : this.groups().filter((group) => group.entries[0].startedAt >= this.recentFrom)
    );
    /** The workouts before those, behind Show older. */
    protected readonly older = computed(() =>
        this.searching()
            ? []
            : this.shown.entries().filter((entry) => entry.startedAt < this.recentFrom)
    );

    /** For each workout shown, the exercises it set a new best in (PRG-2), as the summary says. */
    protected readonly bestsIn = computed(() => {
        const all = this.shown.entries();
        return new Map(
            this.shownGroups()
                .flatMap((group) => group.entries)
                .map((entry) => [
                    entry.id,
                    sinceLastTime(entry, all)
                        .filter((line) => line.best)
                        .map((line) => line.exerciseId),
                ])
        );
    });

    /** Workouts and time spent over the last seven days. */
    protected readonly lastWeek = computed(() => {
        const recent = inLastSevenDays(this.shown.entries(), this.now);
        return {
            workouts: recent.length,
            time: formatDuration(recent.reduce((total, entry) => total + entry.activeSeconds, 0)),
        };
    });

    private readonly undo = inject(UndoService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    /** Whose menu is open, and whose note is being edited: one of each at most. */
    protected readonly openMenuId = signal<string | null>(null);
    protected readonly editingId = signal<string | null>(null);
    /** Whose sets are being changed, if anyone's. */
    protected readonly changingSetsId = signal<string | null>(null);
    /** The run arrived at from the workout summary. */
    protected readonly highlightedId = signal<string | null>(null);

    protected readonly entryName = entryName;

    constructor() {
        const params = inject(ActivatedRoute).snapshot.queryParamMap;
        const noteFor = params.get('note');
        const run = noteFor ?? params.get('run');
        const found = this.history.entries().find((entry) => entry.id === run);
        if (run && found) {
            // An older one's behind Show older, so all are shown
            this.olderOpen.set(found.startedAt < this.recentFrom);
            this.highlightedId.set(run);
            this.editingId.set(noteFor);
            this.bringIntoView(run, !noteFor);
        }
    }

    /** Shows the older workouts, focus going to the first of them, as the button goes. */
    protected showOlder() {
        const first = this.older()[0];
        this.olderOpen.set(true);
        if (first) {
            this.focusAfterRender(`entry-${first.id}`);
        }
    }

    protected toggleMenu(id: string) {
        this.openMenuId.update((open) => (open === id ? null : id));
    }

    /** Closes a menu from inside it (Escape, or once it's done), returning focus to its button. */
    protected closeMenu(id: string) {
        if (this.openMenuId() !== id) {
            return;
        }
        this.openMenuId.set(null);
        this.focusAfterRender(`menu-${id}`);
    }

    protected editNote(id: string) {
        this.openMenuId.set(null);
        this.changingSetsId.set(null);
        this.editingId.set(id);
    }

    protected changeSets(id: string) {
        this.openMenuId.set(null);
        this.editingId.set(null);
        this.changingSetsId.set(id);
    }

    /**
     * Corrects some of a workout's sets, e.g. the weight typed wrong, and offers to put them
     * back. Its bests on Progress and its exercises' pages follow, as they're worked out from
     * the history. The saved workout isn't changed: what's done is done.
     */
    protected correctSets(entry: HistoryEntry, { line, changes }: SetsChanged) {
        const before = entry.sets ?? [];
        this.history.setSets(entry.id, withSetChanges(before, changes));
        this.undo.offerUndo({
            message: `Changed ${line.name}`,
            undo: () => {
                this.history.setSets(entry.id, before);
                this.focusAfterRender(`menu-${entry.id}`);
            },
        });
    }

    protected closeNote(id: string) {
        if (this.editingId() === id) {
            this.editingId.set(null);
        }
    }

    /** Deletes a workout from the history, and offers to put it back, note and all. */
    protected delete(entry: HistoryEntry) {
        this.openMenuId.set(null);
        this.closeNote(entry.id);
        if (this.changingSetsId() === entry.id) {
            this.changingSetsId.set(null);
        }
        // The entries and days after it close up the gap, and open it again on Undo
        this.smoothChange(() => this.history.delete(entry.id));
        this.undo.offerUndo({
            message: `Deleted ${entryName(entry)}`,
            undo: () => {
                this.smoothChange(() => this.history.restore(entry));
                this.focusAfterRender(`menu-${entry.id}`);
            },
        });
    }

    /** Makes a change to the history, with the days and entries sliding to their new places. */
    private smoothChange(change: () => void) {
        changeSmoothly(this.host.nativeElement, '.history__day, .entry', this.injector, change);
    }

    /**
     * Scrolls a run to the middle of the screen. Its note box takes focus itself when open;
     * otherwise the entry does, so a screen reader starts from it.
     */
    private bringIntoView(id: string, focus: boolean) {
        afterNextRender(
            () => {
                const element = document.getElementById(`entry-${id}`);
                element?.scrollIntoView({
                    block: 'center',
                    behavior: this.reducedMotion() ? 'auto' : 'smooth',
                });
                if (focus) {
                    element?.focus({ preventScroll: true });
                }
            },
            { injector: this.injector }
        );
    }
}
