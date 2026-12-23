import { NgTemplateOutlet } from '@angular/common';
import {
    Component,
    computed,
    inject,
    input,
    signal,
    viewChild,
    ViewContainerRef,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { InfoTipComponent } from '../../shared/components/info-tip/info-tip.component';
import {
    CarouselComponent,
    SlideDirective,
} from '../../shared/components/carousel/carousel.component';
import { MUSCLE_LABELS, MuscleGroup } from '../../models/exercise';
import { inLastSevenDays } from '../../models/history';
import { muscleBalance, setsByMuscle } from '../../models/muscle-balance';
import { lazyComponent } from '../../shared/lazy-component';
import { PageSlide } from '../../shared/navigation/page-slide';
import { ExerciseStore } from '../../shared/state/exercise-store.service';
import { ShownHistory } from '../shown-history';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { MuscleBarsComponent } from '../muscle-bars/muscle-bars.component';
import type { BodyMapComponent } from '../../shared/components/body-map/body-map.component';

let nextId = 0;

/** The body map's code, loaded once for both its slides. */
const loadBodyMap = () =>
    import('../../shared/components/body-map/body-map.component').then(
        (loaded) => loaded.BodyMapComponent
    );

/**
 * A card with the muscles used in the last seven days, on the Progress page and Today: a body
 * map shaded by sets (PRG-6), then a bar per muscle group against the sets a week aimed for
 * (PRG-8), what they are behind an ⓘ. Tapping a muscle on the map or a bar picks it in both,
 * with a way to the exercises for it between them. `compact` (Today) has the list of muscles
 * the map shows to swipe to instead of the bars, with See this week's progress, a button to
 * them on Progress, and shows nothing with no sets in the week.
 */
@Component({
    selector: 'app-muscles-this-week',
    imports: [
        CarouselComponent,
        IconComponent,
        InfoTipComponent,
        MuscleBarsComponent,
        NgTemplateOutlet,
        RouterLink,
        SlideDirective,
    ],
    template: `
        @if (musclesWorked().hasData) {
            <section class="muscles-week" [attr.aria-labelledby]="id">
                <h3
                    class="muscles-week__title"
                    [class.muscles-week__title--label]="compact()"
                    [id]="id"
                >
                    Muscles worked this week
                </h3>
                @if (compact()) {
                    <app-carousel label="Muscles worked this week" itemName="View">
                        <ng-template appSlide="Body map">
                            <ng-container [ngTemplateOutlet]="figure" />
                        </ng-template>
                        <ng-template appSlide="Muscle list">
                            <div class="muscles-week__list">
                                <ng-container #list />
                            </div>
                        </ng-template>
                    </app-carousel>
                } @else {
                    <ng-container [ngTemplateOutlet]="figure" />
                }
                <!-- Room kept for the button, so the bars don't move as a muscle's picked -->
                <div class="muscles-week__pick" aria-live="polite">
                    @if (picked(); as picked) {
                        <a
                            class="btn-pill muscles-week__exercises"
                            [href]="picked.url"
                            (click)="slide.follow($event, picked.url, 'in')"
                        >
                            Exercises for {{ picked.label }}
                            <app-icon>chevron_right</app-icon>
                        </a>
                    } @else {
                        <p class="muscles-week__hint">Tap a muscle to find exercises for it</p>
                    }
                </div>
                @if (compact()) {
                    <a
                        class="btn-pill muscles-week__more"
                        routerLink="/history"
                        [queryParams]="{ tab: 'muscles' }"
                    >
                        <app-icon>insights</app-icon>
                        See this week's progress
                        <app-icon>chevron_right</app-icon>
                    </a>
                } @else {
                    <div class="muscles-week__bars-head">
                        <h4 class="muscles-week__bars-title">Sets per muscle</h4>
                        <app-info-tip buttonId="muscle-bars-info" label="About sets per muscle">
                            The line is the sets a week to aim for, set in You → Profile, fewer for
                            small muscles like the forearms. A set counts 1 for the muscles it
                            mainly works, ½ for the ones that help.
                        </app-info-tip>
                    </div>
                    <app-muscle-bars
                        [balance]="musclesWorked().balance"
                        [selected]="selected()"
                        (muscleTapped)="pick($event)"
                    />
                }
            </section>
        } @else if (!compact()) {
            <section class="muscles-week" [attr.aria-labelledby]="id">
                <h3 class="muscles-week__title" [id]="id">Muscles worked this week</h3>
                <p class="muscles-week__none">
                    None in the last 7 days yet. Do a workout and the muscles it works show here.
                </p>
            </section>
        }
        <ng-template #figure>
            <!-- Its drawings (58 KiB) load only once there's something to show on
                 it, so a new guest's Today and Progress never wait on them; its
                 space is kept till then -->
            <div class="muscles-week__map">
                <ng-container #map />
                <div class="muscles-week__map-space" aria-hidden="true">
                    <span class="muscles-week__figure-space"></span>
                    <span class="muscles-week__figure-space"></span>
                </div>
            </div>
        </ng-template>
    `,
    styleUrl: './muscles-this-week.component.scss',
})
export class MusclesThisWeekComponent {
    /** Just the body map, with a link to the bars on Progress (Today). */
    readonly compact = input(false);

    private readonly history = inject(ShownHistory);
    private readonly exercises = inject(ExerciseStore);
    private readonly settings = inject(SettingsStore);
    protected readonly slide = inject(PageSlide);
    private readonly now = Date.now();
    protected readonly id = `muscles-week-title-${nextId++}`;

    /** Sets per muscle in the last seven days. */
    private readonly weekSets = computed(() =>
        setsByMuscle(inLastSevenDays(this.history.entries(), this.now), (id) =>
            this.exercises.byId(id)
        )
    );

    /**
     * Against each muscle's aim, as its bar is: one that's reached it shades strongest on the
     * body map (as main), one worked but short of it softer (as supporting), and the rest not
     * at all, so the map shows what's missing. The bars go most worked first.
     */
    protected readonly musclesWorked = computed(() => {
        const balance = muscleBalance(this.weekSets(), this.settings.weeklySets());
        return {
            hasData: this.weekSets().size > 0,
            main: balance.filter(({ status }) => status === 'reached').map(({ muscle }) => muscle),
            supporting: balance
                .filter(({ sets, status }) => sets > 0 && status === 'under')
                .map(({ muscle }) => muscle),
            balance,
        };
    });

    /** The muscle picked on the map, or its list or the bars, or null. */
    protected readonly selected = signal<MuscleGroup | null>(null);

    /** The picked muscle's name, and the Exercises list cut down to it, with ‹ back here. */
    protected readonly picked = computed(() => {
        const muscle = this.selected();
        return muscle === null
            ? null
            : {
                  label: MUSCLE_LABELS[muscle],
                  url: `/exercises?muscles=${muscle}&from=${this.compact() ? 'home' : 'history'}`,
              };
    });

    /** Picks `muscle`, or unpicks it if it's picked. */
    protected pick(muscle: MuscleGroup) {
        this.selected.update((picked) => (picked === muscle ? null : muscle));
    }

    /** The body map, made in `#map` once there's something to show on it, and its list in `#list`. */
    private readonly mapSlot = viewChild('map', { read: ViewContainerRef });
    private readonly listSlot = viewChild('list', { read: ViewContainerRef });

    constructor() {
        const show = (slot: typeof this.mapSlot, inputs: Record<string, unknown>) =>
            lazyComponent<BodyMapComponent>({
                load: loadBodyMap,
                slot,
                when: () => this.musclesWorked().hasData,
                inputs: () => {
                    const { main, supporting } = this.musclesWorked();
                    return { main, supporting, selected: this.selected(), ...inputs };
                },
                made: (ref) => ref.instance.muscleTapped.subscribe((muscle) => this.pick(muscle)),
            });
        show(this.mapSlot, { figureOnly: true, tappable: true });
        show(this.listSlot, {
            listOnly: true,
            selectable: true,
            headings: { main: 'Aim reached', supporting: 'Under aim' },
        });
    }
}
