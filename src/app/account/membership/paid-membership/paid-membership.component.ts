import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { injectFocusAfterRender } from '../../../shared/focus-after-render';
import { isNativeApp } from '../../../shared/native/native-app';
import type { PaidMembership } from '../../membership.service';
import { BillingService } from '../billing.service';
import { LEAVE_FOR } from '../leave-for';

/**
 * A membership paid for on the website (MEM-4): when it's next paid for or ends, cancelling it
 * or keeping it after all, and Stripe's page for the card and receipts. The iPhone and Android
 * apps can cancel, but not open Stripe's page, which is about paying outside the app.
 */
@Component({
    selector: 'app-paid-membership',
    imports: [DatePipe],
    template: `
        @let ends = paid().until | date: 'd MMMM y';
        <p class="paid__status" id="membership-status" tabindex="-1">
            @if (!paid().renews) {
                Your membership is cancelled. You have it until {{ ends }}, and won't be charged
                again.
            } @else if (paid().status === 'past_due') {
                Your last payment didn't go through. Check your card, and it'll be tried again.
            } @else if (paid().status === 'trialing') {
                Your free trial ends on {{ ends }}, when you'll be charged for the first time.
            } @else {
                Your membership renews on {{ ends }}.
            }
        </p>
        @if (confirming()) {
            <div role="group" aria-labelledby="membership-cancel-warning">
                <p class="paid__warning" id="membership-cancel-warning" tabindex="-1">
                    Cancel your membership? You keep it until {{ ends }}, and won't be charged
                    again.
                </p>
                <div class="paid__actions">
                    <button
                        type="button"
                        class="btn-pill btn-pill--danger"
                        [attr.aria-disabled]="busy() || null"
                        (click)="setRenewing(false)"
                    >
                        Cancel membership
                    </button>
                    <button type="button" class="btn-pill" (click)="keep()">Keep it</button>
                </div>
            </div>
        } @else {
            <div class="paid__actions">
                @if (paid().renews) {
                    <button
                        type="button"
                        class="btn-pill"
                        id="membership-cancel"
                        (click)="askToCancel()"
                    >
                        Cancel membership
                    </button>
                } @else {
                    <button
                        type="button"
                        class="btn-pill"
                        [attr.aria-disabled]="busy() || null"
                        (click)="setRenewing(true)"
                    >
                        Keep my membership
                    </button>
                }
                @if (onWebsite) {
                    <button
                        type="button"
                        class="btn-pill"
                        [attr.aria-disabled]="busy() || null"
                        (click)="manage()"
                    >
                        Card and receipts
                    </button>
                }
            </div>
        }
        @if (failed()) {
            <p class="paid__error" role="alert">
                That couldn't be done, and nothing's changed. Check your connection and try again.
            </p>
        }
    `,
    styles: `
        :host {
            display: block;
        }

        .paid__status,
        .paid__warning {
            margin: 0;
            color: var(--text-strong);

            &:focus {
                outline: none;
            }
        }

        .paid__warning {
            margin-top: 1rem;
        }

        .paid__actions {
            display: flex;
            flex-wrap: wrap;
            gap: 0.75rem;
            margin-top: 1rem;
        }

        .paid__error {
            margin: 0.75rem 0 0;
            font-size: 0.85rem;
            color: var(--text-danger);
        }
    `,
})
export class PaidMembershipComponent {
    readonly paid = input.required<PaidMembership>();

    private readonly billing = inject(BillingService);
    private readonly leaveFor = inject(LEAVE_FOR);
    private readonly focus = injectFocusAfterRender();

    protected readonly onWebsite = !isNativeApp();
    protected readonly confirming = signal(false);
    /** Waiting on the server, so nothing's sent twice. */
    protected readonly busy = signal(false);
    protected readonly failed = signal(false);

    protected askToCancel() {
        this.failed.set(false);
        this.confirming.set(true);
        this.focus('membership-cancel-warning');
    }

    protected keep() {
        this.confirming.set(false);
        this.focus('membership-cancel');
    }

    protected setRenewing(renew: boolean) {
        return this.run(async () => {
            const done = await this.billing.renew(renew);
            this.confirming.set(false);
            this.focus(done || renew ? 'membership-status' : 'membership-cancel');
            return done;
        });
    }

    protected manage() {
        return this.run(async () => {
            const answer = await this.billing.manage();
            if (answer === 'failed') {
                return false;
            }
            this.leaveFor(answer.url);
            return true;
        });
    }

    private async run(action: () => Promise<boolean>) {
        if (this.busy()) {
            return;
        }
        this.busy.set(true);
        this.failed.set(false);
        this.failed.set(!(await action()));
        this.busy.set(false);
    }
}
