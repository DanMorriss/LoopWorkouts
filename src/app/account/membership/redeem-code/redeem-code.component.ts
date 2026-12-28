import { Component, computed, inject, output, signal } from '@angular/core';
import { form, FormField, pattern, required } from '@angular/forms/signals';
import { injectFocusAfterRender } from '../../../shared/focus-after-render';
import { AccountService } from '../../account.service';
import { RedeemResult } from '../../membership.service';

/** 12 letters and digits, with any dashes and spaces between them. */
const CODE = /^[\s-]*(?:[0-9a-z][\s-]*){12}$/i;

const PROBLEMS: Record<Exclude<RedeemResult, 'redeemed'>, string> = {
    unknown: "That code isn't right. Check it against the one you were sent.",
    used: 'That code has been used already. Each one works once.',
    expired: 'That code has run out. Ask whoever sent it for a new one.',
    'not-needed':
        "Your membership is free for good already, so the code hasn't been used. Someone else can have it.",
    paying: "You're paying for a membership, so the code hasn't been used. Cancel first, and it adds to the time you've paid for.",
    failed: "The code couldn't be checked. Check your connection and try again.",
};

/** A box for a code that gives a free membership, for the signed-in account (MEM-1). */
@Component({
    selector: 'app-redeem-code',
    imports: [FormField],
    template: `
        <form novalidate (submit)="redeem($event)">
            <div class="picker-field">
                <label class="picker-field__label" for="membership-code">Code</label>
                <input
                    class="picker-field__input redeem__code"
                    id="membership-code"
                    type="text"
                    autocomplete="off"
                    autocapitalize="characters"
                    spellcheck="false"
                    [formField]="codeForm.code"
                    [attr.aria-invalid]="!!message()"
                    [attr.aria-describedby]="
                        message() ? 'membership-code-error' : 'membership-code-hint'
                    "
                />
            </div>
            @if (message(); as problem) {
                <p class="redeem__error" id="membership-code-error" role="alert">{{ problem }}</p>
            } @else {
                <p class="redeem__hint" id="membership-code-hint">
                    12 letters and digits, like K7QM-2XVD-9RTA.
                </p>
            }
            <button
                type="submit"
                class="btn-pill redeem__submit"
                [attr.aria-disabled]="busy() || null"
            >
                Use code
            </button>
        </form>
    `,
    styles: `
        :host {
            display: block;
        }

        .redeem__code {
            text-transform: uppercase;
        }

        .redeem__hint,
        .redeem__error {
            margin: 0.5rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .redeem__error {
            color: var(--text-danger);
        }

        .redeem__submit {
            margin-top: 0.75rem;
        }
    `,
})
export class RedeemCodeComponent {
    /** The code's been used: its membership is the account's. */
    readonly redeemed = output<void>();

    private readonly account = inject(AccountService);
    private readonly focus = injectFocusAfterRender();

    /** Waiting on the server, so it isn't sent twice. */
    protected readonly busy = signal(false);
    /** Why the server turned a code down, until it's changed. */
    private readonly problem = signal<{ code: string; text: string } | null>(null);

    private readonly model = signal({ code: '' });
    protected readonly codeForm = form(this.model, (fields) => {
        required(fields.code, { message: 'Enter the code you were sent.' });
        pattern(fields.code, CODE, {
            message: 'The code is 12 letters and digits, like K7QM-2XVD-9RTA.',
        });
    });
    protected readonly message = computed(() => {
        const code = this.codeForm.code();
        const problem = this.problem();
        return (
            (code.touched() ? code.errors().at(0)?.message : undefined) ??
            (problem?.code === this.model().code ? problem.text : undefined)
        );
    });

    protected async redeem(event: Event) {
        event.preventDefault();
        if (this.busy()) {
            return;
        }
        this.codeForm.code().markAsTouched();
        if (this.codeForm().invalid()) {
            this.focus('membership-code');
            return;
        }
        const code = this.model().code;
        this.busy.set(true);
        this.problem.set(null);
        const result = await this.account.redeemCode(code);
        this.busy.set(false);
        if (result === 'redeemed') {
            this.codeForm().reset({ code: '' });
            this.redeemed.emit();
        } else {
            this.problem.set({ code, text: PROBLEMS[result] });
            this.focus('membership-code');
        }
    }
}
