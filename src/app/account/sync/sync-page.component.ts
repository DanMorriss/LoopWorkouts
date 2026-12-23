import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SyncStarter } from '../../sync/sync-starter.service';
import { syncText } from '../../sync/sync-text';
import { AccountService } from '../account.service';
import { KeptWithAccountComponent } from '../kept-with-account/kept-with-account.component';
import { SignInComponent } from '../sign-in/sign-in.component';
import { YouPageComponent } from '../you-page/you-page.component';

/**
 * You → Sync and privacy (SYN-3, SYN-7, SYN-10, CAL-6), or Sign in when signed out: signing
 * in, or who's signed in, how sync is going, and what's kept with the account only with its
 * own consent.
 */
@Component({
    selector: 'app-sync-page',
    imports: [KeptWithAccountComponent, SignInComponent, YouPageComponent],
    template: `
        <app-you-page
            [heading]="account.state().status === 'signed-out' ? 'Sign in' : 'Sync and privacy'"
        >
            @switch (account.state().status) {
                @case ('loading') {
                    <p class="sync__hint">Checking whether you're signed in…</p>
                }
                @case ('signed-in') {
                    <p class="sync__who">
                        Signed in as <strong class="sync__email">{{ account.email() }}</strong
                        >.
                    </p>
                    <p class="sync__status">{{ syncText() }}</p>
                    <p class="sync__hint">
                        Workouts, history, exercises and your profile sync. Settings stay on each
                        device.
                    </p>
                    <app-kept-with-account class="sync__kept" />
                }
                @case ('signed-out') {
                    <app-sign-in
                        intro="Have the same workouts and history on every device. An account is optional: without one, everything stays on this device."
                        legalFrom="sign-in"
                        (signedIn)="signedIn()"
                    />
                }
            }
        </app-you-page>
    `,
    styles: `
        .sync__who {
            margin: 0;
            color: var(--text);
        }

        // A long address breaks rather than widening the page
        .sync__email {
            overflow-wrap: anywhere;
            color: var(--text-strong);
        }

        .sync__status {
            margin: 0.25rem 0 0;
            color: var(--text);
        }

        .sync__hint {
            margin: 0.5rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .sync__kept {
            margin-top: 1.5rem;
        }
    `,
})
export class SyncPageComponent {
    protected readonly account = inject(AccountService);
    private readonly sync = inject(SyncStarter);
    private readonly router = inject(Router);

    /** How sync is going, e.g. "Synced at 12:30." */
    protected readonly syncText = computed(() => syncText(this.sync.status()));

    /** Signed in with the code: on to Today, in place of this page. */
    protected signedIn() {
        void this.account.goHomeSignedIn(this.router);
    }
}
