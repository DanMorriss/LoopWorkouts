import { Component, inject } from '@angular/core';
import { AccountService } from '../account.service';
import { ConsentService } from '../consent.service';
import { ConsentSwitchComponent } from '../consent-switch/consent-switch.component';

/**
 * On the You tab, signed in: the switch that keeps your notes, which may mention your health,
 * with your account (SYN-10), so your other devices have them. Turning it off withdraws the
 * consent, and the server deletes the notes it kept.
 */
@Component({
    selector: 'app-notes-consent',
    imports: [ConsentSwitchComponent],
    template: `
        <app-consent-switch
            prefix="keep-notes"
            name="Keep notes with my account"
            givenHint="Notes may mention your health. Turn off to delete them from your account; they stay on this device."
            notGivenHint="Notes may mention your health, so they stay on this device. Turn on to agree to keeping them with your account, so your other devices have them."
            [given]="consent.given()"
            [save]="save"
        />
    `,
    styles: `
        :host {
            display: block;
        }
    `,
})
export class NotesConsentComponent {
    protected readonly consent = inject(ConsentService);
    private readonly account = inject(AccountService);

    protected readonly save = (keep: boolean) => {
        const state = this.account.state();
        if (state.status === 'signed-in') {
            // An answer, so it isn't asked just after signing in as well
            this.consent.notesAnswered(state.email);
        }
        return this.account.keepNotes(keep);
    };
}
