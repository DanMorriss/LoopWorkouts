import { Component, computed, inject, input } from '@angular/core';
import { AppStoreService } from '../../app-store.service';
import type { PaidMembership } from '../../membership.service';
import { ManageAppleDirective } from '../manage-apple.directive';
import { paidStatus } from '../paid-status';
import { WaitingComponent } from '../waiting/waiting.component';

/**
 * A membership paid for through Apple (MEM-6): when it's next paid for or ends, and where it's
 * cancelled, which only they can do, with Apple.
 */
@Component({
    selector: 'app-apple-membership',
    imports: [ManageAppleDirective, WaitingComponent],
    template: `
        <p class="apple__status" [id]="statusId()" tabindex="-1">{{ status() }}</p>
        <p class="apple__hint">
            You pay through Apple, so that's where to cancel or change it. On your iPhone, it's in
            Settings, under your name, then Subscriptions.
        </p>
        <a class="btn-pill apple__link" appManageApple> Manage with Apple </a>
        <app-waiting
            class="apple__waiting"
            [text]="checking() ? 'Checking your membership…' : ''"
        />
    `,
    styles: `
        :host {
            display: block;
        }

        .apple__status {
            margin: 0;
            color: var(--text-strong);

            &:focus {
                outline: none;
            }
        }

        .apple__hint {
            margin: 0.5rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .apple__link {
            margin-top: 1rem;
        }

        .apple__waiting:not(:empty) {
            margin-top: 0.75rem;
        }
    `,
})
export class AppleMembershipComponent {
    readonly paid = input.required<PaidMembership>();
    /** Its status's id, for the page to put focus there; another beside one from the website. */
    readonly statusId = input('membership-status');

    /** After Apple's sheet, where they may have cancelled. */
    protected readonly checking = inject(AppStoreService).checking;
    protected readonly status = computed(() =>
        paidStatus(this.paid(), 'Check your card with Apple')
    );
}
