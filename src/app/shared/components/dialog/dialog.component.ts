import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    forwardRef,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { DialogBackComponent } from '../dialog-back/dialog-back.component';
import { UnsavedChangesDialogComponent } from '../unsaved-changes-dialog/unsaved-changes-dialog.component';
import { growFromClick } from '../../dialog-origin';
import { injectPrefersReducedMotion } from '../../reduced-motion';
import { SheetDrag } from '../../sheet-drag';

/**
 * What every dialog over the page is: the dimmed, blurred page behind, and a card scrolling
 * within itself, with ‹ Back at its top, and its title small beside it once the title has
 * scrolled up under it. Focus is trapped inside, starting on what has `cdkFocusInitial` (kept
 * for a decision, e.g. Keep editing), or else its title, so it's read from the top. ‹ Back,
 * Escape or a click outside close it; Escape goes no further, so a dialog opened over another,
 * such as the workout summary, closes only itself.
 *
 * Its buttons go at its foot, held there as the rest scrolls, main button first and full
 * width: `<button dialogActions class="btn-main">`. With something typed or picked that
 * would be lost (`unsaved`, saying what), every way of closing it asks first, in "Discard
 * your changes?"; one that must be answered (`dismissable` false, e.g. how many reps were
 * done) closes only by its own buttons.
 *
 * On a phone it's a sheet: it rises from the bottom of the screen, and can be dragged back
 * down by its grabber, or anywhere on it while it's scrolled to the top (SheetDrag). On a
 * wider screen it's a card in the middle, growing out of what opened it (growFromClick).
 *
 *     <app-dialog labelledBy="thing-title" (closed)="closed.emit()">
 *         <h2 id="thing-title">Thing</h2>
 *     </app-dialog>
 *
 * The component using it has animate.leave="dialog-leave" where it's used, which keeps it on
 * the page while it goes as it came, from wherever it is (styles/_dialog.scss).
 */
@Component({
    selector: 'app-dialog',
    imports: [CdkTrapFocus, DialogBackComponent, forwardRef(() => UnsavedChangesDialogComponent)],
    template: `
        <div
            #overlay
            class="dialog-overlay"
            role="presentation"
            (click)="close()"
            (keydown.escape)="$event.stopPropagation(); close()"
            (animationstart)="leaving($event)"
        >
            <!-- Scrolled to the top, a finger moving down anywhere on it drags the sheet -->
            <div
                #card
                class="dialog-card"
                cdkTrapFocus
                [cdkTrapFocusAutoCapture]="true"
                aria-modal="true"
                [attr.role]="alert() ? 'alertdialog' : 'dialog'"
                [attr.aria-labelledby]="labelledBy()"
                [attr.aria-describedby]="describedBy()"
                [style.width]="cardWidth()"
                (click)="$event.stopPropagation()"
                (scroll)="sheet.onBodyScroll($event); checkTitle()"
                (touchstart)="sheet.onBodyTouchStart($event)"
                (touchmove)="sheet.onBodyTouchMove($event)"
                (touchend)="sheet.onBodyTouchEnd($event)"
                (touchcancel)="sheet.onBodyTouchEnd($event)"
            >
                <div class="dialog-top">
                    <!-- Drags the sheet down to close it, on a phone; pointer only, as ‹ Back
                         and Escape do the same -->
                    <div
                        #grabber
                        class="dialog-grabber"
                        aria-hidden="true"
                        (pointerdown)="sheet.grab($event)"
                        (pointermove)="sheet.drag($event)"
                        (pointerup)="sheet.letGo($event)"
                        (pointercancel)="sheet.letGo($event)"
                    ></div>
                    @if (dismissable()) {
                        <app-dialog-back class="dialog-top__back" (back)="close()" />
                    }
                    <!-- A screen reader has the title itself -->
                    @if (titleShown()) {
                        <span class="dialog-top__title" aria-hidden="true">{{ title() }}</span>
                    }
                </div>
                <ng-content />
                <div class="dialog-actions">
                    <ng-content select="[dialogActions]" />
                </div>
            </div>
        </div>
        @if (asking(); as hint) {
            <app-unsaved-changes-dialog
                animate.leave="dialog-leave"
                [hint]="hint"
                (keepEditing)="asking.set(null)"
                (discard)="asking.set(null); closed.emit()"
            />
        }
    `,
    styleUrl: './dialog.component.scss',
})
export class DialogComponent {
    /** The id of its title. */
    readonly labelledBy = input.required<string>();
    /** The id of what says more about it, if anything does. */
    readonly describedBy = input<string | null>(null);
    /** Whether it asks something that can't be left unanswered: an `alertdialog`. */
    readonly alert = input(false);
    /** How wide the card can get, in px; narrower screens fit it to them. */
    readonly width = input(480);
    /**
     * What closing it now would lose, e.g. "Your new exercise hasn't been saved.", or null
     * with nothing to lose: with it, closing asks first.
     */
    readonly unsaved = input<string | null>(null);
    /** Whether it can be closed without an answer: ‹ Back, Escape, a click outside or a drag. */
    readonly dismissable = input(true);
    /** It's closing: by ‹ Back, Escape, a click outside or a drag, once anything unsaved is let go. */
    readonly closed = output<void>();

    /** What closing would lose, while it asks whether to. */
    protected readonly asking = signal<string | null>(null);
    /** Its title has scrolled up under the top, so the top shows it small. */
    protected readonly titleShown = signal(false);
    protected readonly title = signal('');

    protected readonly cardWidth = computed(() => `min(${this.width()}px, 100%)`);
    private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
    private readonly overlay = viewChild.required<ElementRef<HTMLElement>>('overlay');
    private readonly grabber = viewChild.required<ElementRef<HTMLElement>>('grabber');
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    protected readonly sheet = new SheetDrag({
        sheet: () => this.card().nativeElement,
        grabber: () => this.grabber().nativeElement,
        scrim: () => this.overlay().nativeElement,
        // Its own content's, not a dialog's opened over it, nor a drag handle's, which drags
        // a row of a list in it
        ownsTouch: (target) =>
            target.closest('app-dialog') === this.host && !target.closest('.cdk-drag-handle'),
        // A card shrinks back into what opened it as it fades
        cardAway: { transform: 'scale(0.96)', opacity: 0 },
        reducedMotion: injectPrefersReducedMotion(),
        holdsOn: () => !this.dismissable() || this.unsaved() !== null,
        heldOn: () => this.close(),
        goneAway: () => {
            // Already gone, so nothing more to wait for as it's taken off the page
            // (styles/_dialog.scss). Set straight away, as closing it takes it off before a
            // binding would show.
            this.host.classList.add('dialog--gone');
            this.closed.emit();
        },
    });

    constructor() {
        afterNextRender(() => {
            growFromClick(this.card().nativeElement);
            // Its title first, unless it says where to start, so it's read from the top: marked
            // for the focus trap, and focused, whichever of the two gets there first
            const card = this.card().nativeElement;
            const heading = this.heading();
            if (heading && !card.querySelector('[cdkFocusInitial]')) {
                heading.tabIndex = -1;
                heading.setAttribute('cdkFocusInitial', '');
                heading.focus({ preventScroll: true });
            }
        });
    }

    /**
     * Closes it, if it can be closed without an answer: at once, or with something unsaved,
     * once "Discard your changes?" says so.
     */
    protected close() {
        if (!this.dismissable() || this.asking() !== null) {
            return;
        }
        const unsaved = this.unsaved();
        if (unsaved === null) {
            this.closed.emit();
        } else {
            this.asking.set(unsaved);
        }
    }

    /** Shows the title small in the top once the title itself has gone up under it. */
    protected checkTitle() {
        const heading = this.heading();
        const top = this.card().nativeElement.querySelector('.dialog-top');
        this.titleShown.set(
            !!heading &&
                !!top &&
                heading.getBoundingClientRect().bottom <= top.getBoundingClientRect().bottom
        );
        this.title.set(heading?.textContent?.trim() ?? '');
    }

    private heading(): HTMLElement | null {
        return this.card().nativeElement.querySelector<HTMLElement>(
            `#${CSS.escape(this.labelledBy())}`
        );
    }

    /**
     * The overlay's dialog-leave-start, as the element using it starts to leave
     * (styles/_dialog.scss): the card goes from wherever it is, caught on its way in included.
     */
    protected leaving(event: AnimationEvent) {
        if (event.target === event.currentTarget && event.animationName === 'dialog-leave-start') {
            void this.sheet.leave();
        }
    }
}
