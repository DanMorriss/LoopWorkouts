import { DatePipe } from '@angular/common';
import { Component, input, signal, viewChild } from '@angular/core';
import { ToggleSwitchComponent } from '../../shared/components/toggle-switch/toggle-switch.component';
import { HealthConsent } from '../consent.service';

/**
 * A switch that keeps some health data with the account: notes (SYN-10) or body weight
 * (CAL-6). Turning it on is explicit consent, saved with the account and dated by the
 * server, and it then says when it was agreed; turning it off withdraws it. `save` does
 * either, and if it can't, the switch goes back and says so. Nothing while the account's
 * answer isn't known, e.g. offline.
 */
@Component({
    selector: 'app-consent-switch',
    imports: [DatePipe, ToggleSwitchComponent],
    template: `
        @let agreed = given();
        @if (agreed !== undefined) {
            <div class="consent-switch">
                <div class="consent-switch__text">
                    <span class="consent-switch__name" [id]="prefix() + '-label'">{{
                        name()
                    }}</span>
                    <span class="consent-switch__hint" [id]="prefix() + '-hint'">
                        @if (agreed) {
                            Agreed on {{ agreed.at | date: 'd MMMM y' }}. {{ givenHint() }}
                        } @else {
                            {{ notGivenHint() }}
                        }
                    </span>
                </div>
                <app-toggle-switch
                    [checked]="!!agreed"
                    (checkedChange)="keep($event)"
                    [disabled]="busy()"
                    [labelledBy]="prefix() + '-label'"
                    [describedBy]="prefix() + '-hint'"
                />
            </div>
        }
        <p class="consent-switch__problem" role="status">{{ problem() }}</p>
    `,
    styles: `
        @use 'switch-row' as *;

        :host {
            display: block;
        }

        .consent-switch {
            @include switch-row;
        }

        .consent-switch__text {
            @include switch-row-text;
        }

        .consent-switch__name {
            @include switch-row-name;
        }

        .consent-switch__hint {
            @include switch-row-hint;
        }

        // A save that failed is an error, so it's in the error colour
        .consent-switch__problem {
            margin: 0;
            font-size: 0.85rem;
            color: var(--text-danger);

            &:not(:empty) {
                margin-top: 0.5rem;
            }
        }
    `,
})
export class ConsentSwitchComponent {
    /** The start of its ids: `<prefix>-label` names the switch, `<prefix>-hint` describes it. */
    readonly prefix = input.required<string>();
    /** What it keeps, e.g. "Keep notes with my account". */
    readonly name = input.required<string>();
    /** The account's consent: undefined while it isn't known, null when not given. */
    readonly given = input.required<HealthConsent | null | undefined>();
    /** After "Agreed on <date>.", what turning it off does. */
    readonly givenHint = input.required<string>();
    /** Why it's off to begin with, and what turning it on does. */
    readonly notGivenHint = input.required<string>();
    /** Gives (true) or withdraws (false) the consent, saying whether it was saved. */
    readonly save = input.required<(keep: boolean) => Promise<boolean>>();

    /** The switch, put back by hand if a change can't be saved, as its binding hasn't changed. */
    private readonly switch = viewChild(ToggleSwitchComponent);
    /** Waiting on the server, so it can't be switched twice. */
    protected readonly busy = signal(false);
    /** What went wrong, read out; empty when nothing has. */
    protected readonly problem = signal('');

    protected async keep(keep: boolean) {
        this.busy.set(true);
        this.problem.set('');
        const saved = await this.save()(keep);
        this.busy.set(false);
        if (!saved) {
            this.switch()?.checked.set(!!this.given());
            this.problem.set("That couldn't be saved. Check your connection and try again.");
        }
    }
}
