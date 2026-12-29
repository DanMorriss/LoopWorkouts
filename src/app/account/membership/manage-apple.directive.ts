import { Directive, DOCUMENT, inject } from '@angular/core';
import { AppStoreService } from '../app-store.service';

/** Apple's page of someone's subscriptions, where one's cancelled or changed. */
const SUBSCRIPTIONS = 'https://apps.apple.com/account/subscriptions';

/**
 * A link to where a membership through Apple is cancelled, which only they can do (MEM-6): in
 * the iPhone app, Apple's own sheet over it, and anywhere else, or if that can't be opened, its
 * page. TestFlight's pretend memberships show only on the sheet.
 */
@Directive({
    selector: 'a[appManageApple]',
    host: {
        href: SUBSCRIPTIONS,
        target: '_blank',
        rel: 'noopener',
        '(click)': 'open($event)',
    },
})
export class ManageAppleDirective {
    private readonly appStore = inject(AppStoreService);
    private readonly window = inject(DOCUMENT).defaultView;
    private opened = false;

    protected async open(event: Event) {
        if (!this.appStore.sells) {
            return;
        }
        event.preventDefault();
        if (this.opened) {
            return;
        }
        this.opened = true;
        if (!(await this.appStore.manage())) {
            this.window?.open(SUBSCRIPTIONS, '_blank');
        }
        this.opened = false;
    }
}
