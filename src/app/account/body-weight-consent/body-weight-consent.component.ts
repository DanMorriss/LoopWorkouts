import { Component, inject } from '@angular/core';
import { AccountService } from '../account.service';
import { ConsentService } from '../consent.service';
import { ConsentSwitchComponent } from '../consent-switch/consent-switch.component';

/**
 * On the You tab, signed in, beside notes': the switch that keeps your body weight (set on
 * Profile) with your account, so your other devices have it (CAL-6). Turning it off withdraws
 * the consent, and the server deletes the weight it kept.
 */
@Component({
    selector: 'app-body-weight-consent',
    imports: [ConsentSwitchComponent],
    template: `
        <app-consent-switch
            prefix="keep-weight"
            name="Keep body weight with my account"
            givenHint="Body weight is health data. Turn off to delete it from your account; it stays on this device."
            notGivenHint="Body weight is health data, so it stays on this device. Turn on to agree to keeping it with your account, so your other devices have it."
            [given]="consent.weightGiven()"
            [save]="save"
        />
    `,
    styles: `
        :host {
            display: block;
        }
    `,
})
export class BodyWeightConsentComponent {
    protected readonly consent = inject(ConsentService);
    private readonly account = inject(AccountService);

    protected readonly save = (keep: boolean) => this.account.keepBodyWeight(keep);
}
