import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { AlarmKind } from '../../models/alarm-schedule';
import { AlarmService } from '../../shared/alarms/alarm.service';

/** At least this long (ms), so even the countdown's tick shows it played. */
const SHOWN_FOR_MS = 800;
/** How long (ms) it says it couldn't play. */
const FAILED_FOR_MS = 3000;

type State = 'ready' | 'playing' | 'failed';

/**
 * Settings → Alarm sounds: Play for one alarm. While it sounds, the button says Playing, and
 * a screen reader is told; if this browser can't play sound, it says No sound instead, and why.
 */
@Component({
    selector: 'app-alarm-preview',
    template: `
        <button
            type="button"
            class="btn-pill alarm-preview"
            [class.alarm-preview--playing]="state() === 'playing'"
            [attr.aria-label]="'Play the ' + name().toLowerCase() + ' alarm'"
            (click)="play()"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                @if (state() === 'playing') {
                    <!-- A speaker sounding -->
                    <path
                        d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.47 4.47 0 0 0 16.5 12z"
                    />
                } @else {
                    <path d="M8 5v14l11-7z" />
                }
            </svg>
            {{ labels[state()] }}
        </button>
        <span class="sr-only" role="status">{{ said() }}</span>
    `,
    styles: `
        :host {
            display: inline-flex;
            flex-shrink: 0;
        }

        // A shared .btn-pill, the same width playing or not; its icon filled with the label colour
        .alarm-preview {
            min-width: 6.5rem;
            justify-content: center;

            svg {
                fill: currentColor;
            }
        }

        .alarm-preview--playing {
            border-color: var(--glow);
            color: var(--glow-text);
        }
    `,
})
export class AlarmPreviewComponent {
    readonly kind = input.required<AlarmKind>();
    /** The alarm's name, e.g. "Rest". */
    readonly name = input.required<string>();

    private readonly alarms = inject(AlarmService);
    protected readonly state = signal<State>('ready');
    protected readonly labels: Record<State, string> = {
        ready: 'Play',
        playing: 'Playing',
        failed: 'No sound',
    };
    /** Read out: that it's playing, or that it couldn't. */
    protected readonly said = signal('');
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor() {
        inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    }

    protected async play() {
        clearTimeout(this.timer);
        const seconds = await this.alarms.preview(this.kind());
        const played = seconds > 0;
        this.state.set(played ? 'playing' : 'failed');
        this.said.set(
            played
                ? `Playing the ${this.name().toLowerCase()} alarm`
                : "This browser couldn't play the sound."
        );
        this.timer = setTimeout(
            () => {
                this.state.set('ready');
                this.said.set('');
            },
            played ? Math.max(seconds * 1000, SHOWN_FOR_MS) : FAILED_FOR_MS
        );
    }
}
