import { Component, input } from '@angular/core';

/**
 * That something's being waited on, and what, with a ring going round beside it: read out as it
 * changes, so it stays on the page with nothing to say.
 */
@Component({
    selector: 'app-waiting',
    template: `
        @if (text()) {
            <span class="waiting__ring" aria-hidden="true"></span>
            {{ text() }}
        }
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            gap: 0.6rem;
            color: var(--text);
        }

        .waiting__ring {
            flex: none;
            width: 1.1rem;
            height: 1.1rem;
            border: 2px solid color-mix(in srgb, var(--accent) 30%, transparent);
            border-top-color: var(--accent);
            border-radius: 50%;
            animation: waiting-turn 0.8s linear infinite;

            @media (prefers-reduced-motion: reduce) {
                animation: none;
            }
        }

        @keyframes waiting-turn {
            to {
                rotate: 1turn;
            }
        }
    `,
    host: { role: 'status' },
})
export class WaitingComponent {
    /** What it's waiting for, e.g. "Confirming with Apple…"; empty when it isn't. */
    readonly text = input.required<string>();
}
