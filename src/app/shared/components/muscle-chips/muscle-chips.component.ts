import {
    afterNextRender,
    Component,
    DestroyRef,
    ElementRef,
    inject,
    input,
    model,
    signal,
} from '@angular/core';
import { MUSCLE_LABELS, MuscleGroup } from '../../../models/exercise';

const MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleGroup[];

/**
 * The main-muscle chips the Exercises list (EXR-6) and Browse in Create (BLD-16) are cut down
 * by: All muscles, then one toggle per muscle, in one row that scrolls sideways so the list
 * starts high on a phone. Bind the picked ones with `[(selected)]`. Opened with muscles picked
 * (from the address), the row starts scrolled to the first of them, so they're in sight. Where
 * there are more chips off either end, that end fades out, to say the row scrolls. With `wraps`,
 * they take as many rows as they need instead.
 */
@Component({
    selector: 'app-muscle-chips',
    template: `
        <div
            class="muscle-chips"
            [class.muscle-chips--wraps]="wraps()"
            [class.muscle-chips--more-before]="moreBefore()"
            [class.muscle-chips--more-after]="moreAfter()"
            role="group"
            aria-label="Main muscle"
            (scroll)="measure()"
        >
            <button
                type="button"
                class="muscle-chips__chip"
                [attr.aria-pressed]="selected().length === 0"
                (click)="selected.set([])"
            >
                All muscles
            </button>
            @for (m of muscles; track m) {
                <button
                    type="button"
                    class="muscle-chips__chip"
                    [attr.aria-pressed]="selected().includes(m)"
                    (click)="toggle(m)"
                >
                    {{ labels[m] }}
                </button>
            }
        </div>
    `,
    styleUrl: './muscle-chips.component.scss',
})
export class MuscleChipsComponent {
    /** The main muscles picked, or empty for all. */
    readonly selected = model<MuscleGroup[]>([]);
    /** Whether they wrap, all in sight at once, where there's room (the Workouts filters). */
    readonly wraps = input(false);

    protected readonly muscles = MUSCLES;
    protected readonly labels = MUSCLE_LABELS;

    /** Whether there are chips off the row's start, and off its end, to scroll to. */
    protected readonly moreBefore = signal(false);
    protected readonly moreAfter = signal(false);

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly destroyRef = inject(DestroyRef);

    constructor() {
        afterNextRender(() => {
            this.showFirstPicked();
            // Measured again whenever the row's width changes: a turned phone, larger text
            const row = this.row();
            if (!row) return;
            const resized = new ResizeObserver(() => this.measure());
            resized.observe(row);
            this.destroyRef.onDestroy(() => resized.disconnect());
        });
    }

    protected measure() {
        const row = this.row();
        if (!row) return;
        // A pixel's leeway, as a zoomed page can stop the scroll a fraction short of either end
        this.moreBefore.set(row.scrollLeft > 1);
        this.moreAfter.set(row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
    }

    private row() {
        return this.host.nativeElement.querySelector<HTMLElement>('.muscle-chips');
    }

    // Only the row scrolls, not the page, so it's set by hand rather than with scrollIntoView
    private showFirstPicked() {
        const row = this.row();
        const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!row || !chip || this.selected().length === 0) return;
        const offset = chip.getBoundingClientRect().left - row.getBoundingClientRect().left;
        row.scrollLeft += offset - 4;
    }

    /** Picks `muscle`, or takes it out if it's picked. */
    toggle(muscle: MuscleGroup) {
        this.selected.update((picked) =>
            picked.includes(muscle) ? picked.filter((m) => m !== muscle) : [...picked, muscle]
        );
    }
}
