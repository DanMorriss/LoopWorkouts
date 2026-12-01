import {
    afterNextRender,
    Component,
    ElementRef,
    inject,
    Injector,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';

/**
 * A red button for something that can't be undone (Clear this device, Delete account), which
 * rather than going ahead with an Undo, as deleting does elsewhere, first opens its warning in
 * place (the content), with the action and Cancel. The warning takes focus, so it's read out;
 * Cancel puts focus back on the button. While `busy`, the action says so but keeps focus, so
 * one that fails can be pressed again.
 */
@Component({
    selector: 'app-ask-first',
    template: `
        @if (asking()) {
            <div class="ask-first__ask" role="group" [attr.aria-labelledby]="warningId()">
                <p class="ask-first__warning" [id]="warningId()" tabindex="-1" #warning>
                    <ng-content />
                </p>
                <div class="ask-first__actions">
                    <button
                        type="button"
                        class="btn-pill btn-pill--danger"
                        [attr.aria-disabled]="busy() || null"
                        (click)="confirm()"
                    >
                        {{ action() }}
                    </button>
                    <button type="button" class="btn-pill" (click)="cancel()">Cancel</button>
                </div>
            </div>
        } @else {
            <button type="button" class="btn-pill btn-pill--danger" #start (click)="ask()">
                {{ label() }}
            </button>
        }
    `,
    styles: `
        :host {
            display: block;
        }

        .ask-first__warning {
            margin: 0;
            font-size: 0.85rem;
            color: var(--text-danger);

            &:focus {
                outline: none;
            }
        }

        .ask-first__actions {
            display: flex;
            flex-wrap: wrap;
            gap: 0.75rem;
            margin-top: 0.75rem;
        }
    `,
})
export class AskFirstComponent {
    /** The button that opens the warning, e.g. "Clear this device". */
    readonly label = input.required<string>();
    /** The button that goes ahead, e.g. "Clear everything". */
    readonly action = input.required<string>();
    /** The warning's id, which the group is labelled by. */
    readonly warningId = input.required<string>();
    /** Going ahead, so the action can't be pressed twice. */
    readonly busy = input(false);
    /** The action was pressed. */
    readonly confirmed = output<void>();

    private readonly injector = inject(Injector);
    private readonly warning = viewChild<ElementRef<HTMLElement>>('warning');
    private readonly start = viewChild<ElementRef<HTMLButtonElement>>('start');

    protected readonly asking = signal(false);

    /** Opens the warning, and moves focus to it so it's read out. */
    protected ask() {
        this.asking.set(true);
        afterNextRender(() => this.warning()?.nativeElement.focus(), { injector: this.injector });
    }

    /** Closes the warning, focus going back to the button that opened it. */
    protected cancel() {
        this.asking.set(false);
        afterNextRender(() => this.start()?.nativeElement.focus(), { injector: this.injector });
    }

    protected confirm() {
        if (!this.busy()) {
            this.confirmed.emit();
        }
    }
}
