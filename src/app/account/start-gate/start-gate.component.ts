import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { StartLock } from '../../shared/run/start-lock.service';
import { AccountService } from '../account.service';
import { MembershipService } from '../membership.service';

const TITLES = {
    checking: 'Checking your membership…',
    none: 'You need a membership to start',
    elsewhere: 'You already have a membership',
    unchecked: "Your membership couldn't be checked",
};

/**
 * What stands between Start and a workout once that needs a membership (MEM-7, StartLock): a
 * member's starts at once, from what this device knows, signal or not. For anyone else the
 * account's looked up again first, as they may have just joined, and in the iPhone app the App
 * Store's asked, as it may be a new iPhone; then it says they need one, that Apple has one to
 * restore or sign in to, or that it couldn't be checked. Loaded as the app opens, which has the
 * membership looked up before Start's pressed.
 */
@Component({
    selector: 'app-start-gate',
    imports: [DialogComponent, RouterLink],
    template: `
        @if (showing(); as now) {
            <app-dialog
                animate.leave="dialog-leave"
                labelledBy="start-gate-title"
                describedBy="start-gate-hint"
                [width]="420"
                (closed)="lock.drop()"
            >
                <h2 class="start-gate__title" id="start-gate-title" tabindex="-1">
                    {{ titles[now] }}
                </h2>
                <p class="start-gate__hint" id="start-gate-hint">
                    @switch (now) {
                        @case ('checking') {
                            Your workout starts once it's found.
                        }
                        @case ('none') {
                            Your workouts, plan and history are still here to see, change and
                            export.
                            @if (signedOut()) {
                                If you have a membership already, sign in to use it here.
                            }
                        }
                        @case ('elsewhere') {
                            @if (account.email(); as email) {
                                This iPhone's Apple Account has one, but it isn't kept with
                                {{ email }}. Restoring it, in Membership, moves it to this account,
                                from any other it's kept with.
                            } @else {
                                This iPhone's Apple Account has one. If you kept it with a Loop
                                Workouts account, sign in to that account. If not, restore it. You
                                can do either in Membership.
                            }
                        }
                        @case ('unchecked') {
                            Connect to the internet and try again. Your workouts, plan and history
                            are still here to see, change and export.
                        }
                    }
                </p>
                @if (now === 'none' || now === 'elsewhere') {
                    <a
                        dialogActions
                        class="btn-main"
                        routerLink="/account/membership"
                        (click)="lock.drop()"
                        >See membership</a
                    >
                }
                @if (now === 'unchecked') {
                    <button type="button" dialogActions class="btn-main" (click)="check()">
                        Try again
                    </button>
                }
            </app-dialog>
        }
    `,
    styles: `
        @use 'type' as *;

        .start-gate__title {
            @include dialog-title;

            // Focus goes to it to have it read out; there's nothing to press
            &:focus {
                outline: none;
            }
        }

        .start-gate__hint {
            margin: 0;
            color: var(--text);
            line-height: 1.45;
            overflow-wrap: anywhere;
        }
    `,
})
export class StartGateComponent {
    protected readonly lock = inject(StartLock);
    protected readonly account = inject(AccountService);
    private readonly membership = inject(MembershipService);
    private readonly focus = injectFocusAfterRender();
    protected readonly titles = TITLES;
    protected readonly signedOut = computed(() => this.account.state().status === 'signed-out');

    private readonly found = signal<keyof typeof TITLES | null>(null);
    protected readonly showing = computed(() => (this.lock.asked() ? this.found() : null));

    constructor() {
        effect(() => {
            if (this.lock.asked()) {
                untracked(() => void this.check());
            } else {
                this.found.set(null);
            }
        });
        // It belongs to the page Start was pressed on
        inject(Router)
            .events.pipe(
                filter((event) => event instanceof NavigationStart),
                takeUntilDestroyed()
            )
            .subscribe(() => this.lock.drop());
    }

    protected async check() {
        const asked = this.lock.asked();
        this.found.set(null);
        if (this.membership.isMember()) {
            this.lock.letThrough();
            return;
        }
        this.show('checking');
        const found = await this.account.checkToStart();
        if (this.lock.asked() !== asked) {
            // Closed, or another workout's Start pressed, since
            return;
        }
        if (this.membership.isMember()) {
            this.lock.letThrough();
        } else {
            this.show(found);
        }
    }

    private show(found: keyof typeof TITLES) {
        this.found.set(found);
        this.focus('start-gate-title');
    }
}
