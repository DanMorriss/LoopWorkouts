import {
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    output,
    runInInjectionContext,
    signal,
    viewChild,
} from '@angular/core';
import { focusLeft } from '../../shared/focus-left';
import { ActiveRunService } from '../../shared/run/active-run.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

/**
 * The run bar's ⋯: a menu over it of what can be done to the workout now, as a workout card's
 * ⋮ has. Pause or Resume, Skip (not while paused, as on the workout page) and End workout.
 * While it asks about exercises skipped to do later, only End workout.
 */
@Component({
    selector: 'app-run-bar-menu',
    imports: [IconComponent],
    template: `
        <button
            #button
            type="button"
            class="btn-icon"
            aria-label="Workout options"
            aria-controls="run-bar-menu"
            [attr.aria-expanded]="open()"
            (click)="open.set(!open())"
        >
            <app-icon>more_horiz</app-icon>
        </button>
        @if (open()) {
            <!-- A finger on it isn't swiping the bar -->
            <div
                id="run-bar-menu"
                class="menu bar-menu"
                role="group"
                aria-label="Workout options"
                animate.leave="menu--leaving"
                (pointerdown)="$event.stopPropagation()"
            >
                @if (!run.askingFinish()) {
                    <button type="button" class="menu__item" (click)="togglePause()">
                        <app-icon>{{ run.isPaused() ? 'play_arrow' : 'pause' }}</app-icon>
                        {{ run.isPaused() ? 'Resume' : 'Pause' }}
                    </button>
                    @if (!run.isPaused()) {
                        <button type="button" class="menu__item" (click)="skip()">
                            <app-icon>skip_next</app-icon>
                            {{ resting() ? 'Skip rest' : 'Skip step' }}
                        </button>
                    }
                }
                <button
                    type="button"
                    class="menu__item menu__item--danger"
                    (click)="open.set(false); ended.emit()"
                >
                    <app-icon>stop</app-icon>
                    End workout
                </button>
            </div>
        }
    `,
    styles: `
        :host {
            position: relative;
            flex-shrink: 0;
        }

        // Over the bar, growing out of the button
        .bar-menu {
            position: absolute;
            right: 0;
            bottom: calc(100% + 0.6rem);
            width: max-content;
            min-width: 10rem;
            transform-origin: bottom right;
        }
    `,
    host: {
        '(document:click)': 'clickedAway($event)',
        '(focusout)': 'focusLeft($event) && open.set(false)',
        '(keydown.escape)': 'escape($event)',
    },
})
export class RunBarMenuComponent {
    protected readonly run = inject(ActiveRunService);
    private readonly injector = inject(Injector);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');
    /** End workout pressed. */
    readonly ended = output<void>();

    protected readonly open = signal(false);
    protected readonly resting = computed(() => this.run.state()?.phase === 'rest');
    protected readonly focusLeft = focusLeft;

    protected togglePause() {
        this.close();
        this.run.togglePause();
    }

    /**
     * As Skip on the workout page: an exercise skipped is kept to do later (RUN-16). What does
     * that is loaded as it's pressed, to stay out of the first download.
     */
    protected async skip() {
        this.close();
        const { LaterPicks } = await import('../../workout/later-picks');
        runInInjectionContext(this.injector, () => new LaterPicks().skip());
    }

    /** Closed, with focus back on the button. */
    private close() {
        this.open.set(false);
        this.button().nativeElement.focus();
    }

    protected escape(event: Event) {
        if (this.open()) {
            event.stopPropagation();
            this.close();
        }
    }

    protected clickedAway(event: Event) {
        if (this.open() && !this.host.contains(event.target as Node)) {
            this.open.set(false);
        }
    }
}
