import { Component, inject, signal } from '@angular/core';
import { AskFirstComponent } from '../../shared/components/ask-first/ask-first.component';
import { DeviceDataService } from '../../shared/state/device-data.service';
import { AccountService } from '../account.service';

/**
 * Delete account (SYN-8), on You → Your data beside Clear this device, away from Sign out.
 * It can't be undone, so it asks first (AskFirstComponent); then it deletes the account and
 * everything of it on the server, and clears this device as signing out does, keeping its
 * settings, and the app reloads and says so. If it can't, it says why, and stays as it was.
 */
@Component({
    selector: 'app-delete-account',
    imports: [AskFirstComponent],
    template: `
        <app-ask-first
            label="Delete account"
            action="Delete my account"
            warningId="account-delete-warning"
            [busy]="deleting()"
            (confirmed)="deleteAccount()"
        >
            This deletes your account and everything of yours, on the server and on this device. It
            can't be undone. To keep a copy, export a backup first.
        </app-ask-first>
        <p class="delete-account__status" role="status">{{ message() }}</p>
    `,
    styles: `
        :host {
            display: block;
        }

        .delete-account__status {
            margin: 0;
            font-size: 0.85rem;
            color: var(--text-danger);

            &:not(:empty) {
                margin-top: 0.75rem;
            }
        }
    `,
})
export class DeleteAccountComponent {
    private readonly account = inject(AccountService);
    private readonly deviceData = inject(DeviceDataService);

    protected readonly deleting = signal(false);
    /** Why it couldn't be deleted, read out as it changes. */
    protected readonly message = signal('');

    protected async deleteAccount() {
        this.deleting.set(true);
        this.message.set('');
        if (await this.account.deleteAccount()) {
            await this.deviceData.clear({ leaving: 'deleted' });
        } else {
            this.deleting.set(false);
            this.message.set(
                "Your account couldn't be deleted. Check your connection and try again."
            );
        }
    }
}
