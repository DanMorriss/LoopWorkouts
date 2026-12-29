import {
    afterRenderEffect,
    Component,
    computed,
    ElementRef,
    input,
    model,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

/** How many digits the sign-in code has (Supabase's Email OTP Length). */
export const CODE_LENGTH = 6;
const BOXES = Array.from({ length: CODE_LENGTH }, (_, i) => i);

const digitsIn = (text: string) => text.replace(/\D/g, '');

/**
 * The sign-in code (SYN-3): one field, drawn as a box for each digit. One, as a phone offers
 * the code from the email only to a field that asks for it (`one-time-code`), and with a field
 * a digit it depended on which had focus. Its own text is see-through, under the boxes.
 *
 * Typing moves along the boxes; pressing one, or an arrow key, selects its digit, so the next
 * one typed replaces it. Pasting a whole code replaces what's there. Says when the last box is
 * filled (`complete`), so the code can be sent without pressing anything.
 *
 * Works with Signal Forms (`[formField]`): its value is the digits typed.
 */
@Component({
    selector: 'app-code-input',
    template: `
        <!-- No maxlength: it would cut short a code pasted or filled in with a space in it -->
        <input
            #field
            class="code-input__field"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            [attr.id]="inputId()"
            [attr.aria-labelledby]="labelledBy()"
            [attr.aria-invalid]="hasError()"
            [attr.aria-describedby]="describedBy() ?? null"
            [disabled]="disabled()"
            (focus)="focused()"
            (blur)="left()"
            (click)="pressed($event)"
            (input)="typed()"
            (keydown)="key($event)"
            (paste)="pasted($event)"
        />
        @for (box of boxes; track box) {
            <span
                class="picker-field__input code-input__box"
                [class.code-input__box--active]="box === active()"
                [class.code-input__box--wrong]="hasError()"
                aria-hidden="true"
                >{{ value()[box] }}</span
            >
        }
    `,
    styleUrl: './code-input.component.scss',
})
export class CodeInputComponent implements FormValueControl<string> {
    readonly value = model('');
    readonly disabled = input(false);
    /** The field's id. */
    readonly inputId = input.required<string>();
    /** What names the code, e.g. its visible label. */
    readonly labelledBy = input.required<string>();
    readonly describedBy = input<string | null>();
    /** Whether an error is showing for it, for screen readers. */
    readonly hasError = input(false);
    /** Focus has left the code, for Signal Forms' touched. */
    readonly touch = output<void>();
    /** A digit typed, pasted or filled in has made every box full. */
    readonly complete = output<void>();

    protected readonly boxes = BOXES;
    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
    private readonly hasFocus = signal(false);
    /** How many digits are before the cursor. */
    private readonly cursor = signal(0);
    /** The box the next digit goes in, or the last once they're full; none without focus. */
    protected readonly active = computed(() =>
        this.hasFocus() ? Math.min(this.cursor(), this.value().length, CODE_LENGTH - 1) : null
    );

    constructor() {
        // The field has the code, however it changed (typed, pasted or reset)
        afterRenderEffect(() => this.show(this.value()));
    }

    /** Focuses the code after its last digit, for Signal Forms (e.g. on an invalid submission). */
    focus() {
        this.field().nativeElement.focus();
    }

    protected focused() {
        this.hasFocus.set(true);
        this.moveTo(this.value().length);
    }

    protected left() {
        this.hasFocus.set(false);
        this.touch.emit();
    }

    /** Goes to the box pressed, as the field's own text isn't lined up with them. */
    protected pressed(event: MouseEvent) {
        const { left, width } = this.field().nativeElement.getBoundingClientRect();
        this.moveTo(Math.floor(((event.clientX - left) / width) * CODE_LENGTH));
    }

    protected typed() {
        const { value, selectionStart } = this.field().nativeElement;
        const before = digitsIn(value.slice(0, selectionStart ?? value.length)).length;
        this.enter(digitsIn(value), before);
    }

    protected pasted(event: ClipboardEvent) {
        const digits = digitsIn(event.clipboardData?.getData('text') ?? '');
        // Part of a code goes in where the cursor is, as typing does
        if (digits.length >= CODE_LENGTH) {
            event.preventDefault();
            this.enter(digits, CODE_LENGTH);
        }
    }

    protected key(event: KeyboardEvent) {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (step && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            this.moveTo((this.active() ?? 0) + step);
        }
    }

    /** Takes the first six of `digits`, with the cursor after `before` of them. */
    private enter(digits: string, before: number) {
        const code = digits.slice(0, CODE_LENGTH);
        // A digit too many, typed after a whole code, isn't a code to send again; the same one
        // filled in again is, e.g. after a dropped connection
        const extra = digits.length > CODE_LENGTH && code === this.value();
        this.value.set(code);
        // Letters, or a seventh digit, don't stay in the field
        this.show(code);
        this.moveTo(before);
        if (!extra && code.length === CODE_LENGTH) {
            this.complete.emit();
        }
    }

    private show(code: string) {
        const field = this.field().nativeElement;
        if (field.value !== code) {
            field.value = code;
        }
    }

    /** To a box, selecting its digit so one typed replaces it, or after the last digit. */
    private moveTo(box: number) {
        const { length } = this.value();
        const at = Math.min(Math.max(box, 0), length);
        this.cursor.set(at);
        if (length) {
            this.field().nativeElement.setSelectionRange(at, Math.min(at + 1, length));
        }
    }
}
