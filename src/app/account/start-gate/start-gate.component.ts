import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { StartLock } from '../../shared/run/start-lock.service';
import { AccountService } from '../account.service';
import { MembershipService } from '../membership.service';
import { stillRunning } from '../remembered-membership';

const TITLES = {
    checking: 'Checking your membership…',
    needed: 'You need a membership to start',
    unchecked: "Your membership couldn't be checked",
};

/**
 * What stands between Start and a workout once that needs a membership (MEM-7, StartLock): a
 * member's starts at once, from what this device knows, signal or not. For anyone else the
 * account's looked up again first, as they may have just joined; then it says they need one,
 * or that it couldn't be checked. Loaded as the app opens, which has the membership looked up
 * before Start's pressed.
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
                        @case ('needed') {
                            Your workouts, plan and history are still here to see, change and
                            export.
                            @if (signedOut()) {
                                If you have a membership already, sign in to use it here.
                            }
                        }
                        @case ('unchecked') {
                            Connect to the internet and try again. Your workouts, plan and history
                            are still here to see, change and export.
                        }
                    }
                </p>
                @if (now === 'needed') {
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
        }
    `,
})
export class StartGateComponent {
    protected readonly lock = inject(StartLock);
    private readonly account = inject(AccountService);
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
        if (this.isMember()) {
            this.lock.letThrough();
            return;
        }
        this.show('checking');
        const known = await this.account.checkMembership();
        if (this.lock.asked() !== asked) {
            // Closed, or another workout's Start pressed, since
            return;
        }
        if (this.isMember()) {
            this.lock.letThrough();
        } else {
            this.show(known ? 'needed' : 'unchecked');
        }
    }

    private isMember(): boolean {
        const current = this.membership.current();
        return !!current && stillRunning(current);
    }

    private show(found: keyof typeof TITLES) {
        this.found.set(found);
        this.focus('start-gate-title');
    }
}
