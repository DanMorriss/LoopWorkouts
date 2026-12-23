import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { barsTop } from '../../bars-top';
import { IconComponent } from '../icon/icon.component';

/**
 * An ⓘ with a short tip under it, for what's worth knowing once and not worth the room:
 * `<app-info-tip buttonId="steps-info" label="About steps">Each round…</app-info-tip>`. It
 * shows on hover or focus, and on a tap for touch screens; Escape, or a press anywhere else,
 * hides it. It opens over the button instead where the bars at the bottom of the screen would
 * cover it. The looks are styles/_info.scss.
 */
@Component({
    selector: 'app-info-tip',
    imports: [IconComponent],
    template: `
        <button
            type="button"
            class="info__button"
            [id]="buttonId()"
            [attr.aria-label]="label()"
            [attr.aria-describedby]="buttonId() + '-tip'"
            (focus)="show()"
            (blur)="open.set(false)"
            (click)="show()"
            (keydown.escape)="open.set(false)"
        >
            <app-icon class="icon-outline">info</app-icon>
        </button>
        <span
            #tip
            class="info__tip"
            [class.info__tip--above]="above()"
            [class.info__tip--open]="open()"
            [id]="buttonId() + '-tip'"
            role="tooltip"
        >
            <ng-content />
        </span>
    `,
    host: {
        class: 'info',
        '(mouseenter)': 'show()',
        '(mouseleave)': 'open.set(false)',
        // Safari doesn't focus a button that's tapped, so there's no blur to close it
        '(document:click)': 'closeUnlessIn($event)',
    },
})
export class InfoTipComponent {
    /** The button's id; the tip's is the same with "-tip" after it. */
    readonly buttonId = input.required<string>();
    /** What it's about, e.g. "About steps". */
    readonly label = input.required<string>();

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly tip = viewChild.required<ElementRef<HTMLElement>>('tip');
    protected readonly open = signal(false);
    protected readonly above = signal(false);

    /** The tip is laid out while hidden, so there's its height to go by. */
    protected show() {
        const button = this.host.getBoundingClientRect();
        const height = this.tip().nativeElement.offsetHeight + 8;
        this.above.set(button.bottom + height > barsTop() && button.top >= height);
        this.open.set(true);
    }

    protected closeUnlessIn(event: MouseEvent) {
        if (!(event.target instanceof Node && this.host.contains(event.target))) {
            this.open.set(false);
        }
    }
}
