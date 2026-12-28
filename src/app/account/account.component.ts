import { Component, computed, DOCUMENT, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { formatWeight } from '../models/weight';
import { counted } from '../shared/format-count';
import { SettingsStore } from '../shared/state/settings-store.service';
import { SyncStarter } from '../sync/sync-starter.service';
import { syncText } from '../sync/sync-text';
import { AccountRowComponent } from './account-row/account-row.component';
import { AccountService } from './account.service';
import { AppStoreService } from './app-store.service';
import { MembershipService } from './membership.service';
import { hasSignInTokens } from './sign-in-landing';

interface MenuRow {
    url: string;
    name: string;
    /** What it's set to now, e.g. "Muscle, 10 sets a week". */
    detail?: string;
}

/**
 * The You tab: who's signed in and how sync is going, or Sign in; then a short menu, each row
 * opening its own page, which slides in over it: Profile and Weights, Settings and Help, then
 * the account's: Sync and privacy, Membership (with one, or where one's sold), Backup and import, Sign out or delete, and About and legal.
 * Google's and Apple's sign-ins come back here.
 */
@Component({
    selector: 'app-account',
    imports: [AccountRowComponent, TopBarComponent],
    templateUrl: './account.component.html',
    styleUrl: './account.component.scss',
})
export class AccountComponent {
    protected readonly account = inject(AccountService);
    protected readonly settings = inject(SettingsStore);
    private readonly sync = inject(SyncStarter);
    private readonly membership = inject(MembershipService).current;
    private readonly appStore = inject(AppStoreService);

    /** How sync is going, e.g. "Synced at 12:30." */
    protected readonly syncText = computed(() => syncText(this.sync.status()));

    private readonly profileDetail = computed(() => {
        const goal = this.settings.trainingGoal() === 'muscle' ? 'Muscle' : 'Fitness';
        return `${goal}, ${counted(this.settings.weeklySets(), 'set')} a week`;
    });
    private readonly weightsDetail = computed(() => {
        const unit = this.settings.weightUnit();
        const kettlebell = this.settings.kettlebellWeight();
        return kettlebell ? `${unit}, ${formatWeight(kettlebell, unit)} kettlebell` : unit;
    });

    protected readonly groups = computed((): { id: string; heading: string; rows: MenuRow[] }[] => {
        const signedIn = this.account.state().status === 'signed-in';
        return [
            {
                id: 'about-you-heading',
                heading: 'About you',
                rows: [
                    { url: '/account/profile', name: 'Profile', detail: this.profileDetail() },
                    { url: '/account/weights', name: 'Weights', detail: this.weightsDetail() },
                ],
            },
            {
                id: 'app-heading',
                heading: 'App',
                rows: [
                    { url: '/settings', name: 'Settings' },
                    { url: '/help', name: 'Help' },
                ],
            },
            {
                id: 'data-heading',
                heading: signedIn ? 'Account' : 'Your data',
                rows: [
                    ...(signedIn ? [{ url: '/account/sync', name: 'Sync and privacy' }] : []),
                    // Only with one, or where one's sold (the iPhone app), as there's nothing
                    // to do there otherwise without a code
                    ...(this.membership() || this.appStore.sells
                        ? [{ url: '/account/membership', name: 'Membership' }]
                        : []),
                    { url: '/account/backup', name: 'Backup and import' },
                    {
                        url: '/account/leaving',
                        name: signedIn ? 'Sign out or delete' : 'Clear this device',
                    },
                    { url: '/account/about', name: 'About and legal' },
                ],
            },
        ];
    });

    constructor() {
        const router = inject(Router);
        // Back from Google or Apple with the account's tokens in the address, which Supabase's
        // client is reading: once it's signed in, on to Today
        const returning = hasSignInTokens(inject(DOCUMENT).location);
        effect(() => {
            if (returning && this.account.state().status === 'signed-in') {
                void this.account.goHomeSignedIn(router);
            }
        });
    }
}
