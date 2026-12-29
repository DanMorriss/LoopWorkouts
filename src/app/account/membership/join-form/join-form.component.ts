import { Component, computed, input, model, output } from '@angular/core';
import { SlideDirective } from '../../../shared/components/carousel/carousel.component';
import { SwipeTabsComponent } from '../../../shared/components/swipe-tabs/swipe-tabs.component';
import type { PlanName } from '../billing.service';
import type { PlanTerms } from '../plan-terms';
import { WaitingComponent } from '../waiting/waiting.component';

const PLAN_NAMES: Record<PlanName, string> = { monthly: 'Monthly', yearly: 'Yearly' };

/** A plan to pick. */
export interface JoinPlan {
    plan: PlanName;
    terms: PlanTerms;
    /** 0 with no free trial. */
    trialDays: number;
}

/**
 * Picking a plan, by its tab or a swipe, and reading what it means, just above the button to pay
 * (MEM-3, MEM-6): the same for the website and the App Store, whose small print goes inside.
 */
@Component({
    selector: 'app-join-form',
    imports: [SlideDirective, SwipeTabsComponent, WaitingComponent],
    template: `
        <app-swipe-tabs
            label="Plan"
            [fitted]="true"
            [backFromFirst]="true"
            [chosen]="chosen()"
            (chosenChange)="plan.set(plans()[$event].plan)"
        >
            @for (each of plans(); track each.plan) {
                <ng-template [appSlide]="names[each.plan]">
                    <p class="join__price">
                        {{ each.terms.price }}
                        @if (each.trialDays; as days) {
                            <span class="join__trial">after {{ days }} days free</span>
                        }
                    </p>
                    <dl class="join__points">
                        @for (point of each.terms.points; track point.name) {
                            <dt class="join__name">{{ point.name }}</dt>
                            <dd class="join__text">{{ point.text }}</dd>
                        }
                    </dl>
                </ng-template>
            }
        </app-swipe-tabs>
        <button
            type="button"
            class="btn-main join__button"
            [attr.aria-disabled]="busy() || null"
            (click)="join.emit()"
        >
            {{ plans()[chosen()].terms.button }}
        </button>
        <app-waiting class="join__waiting" [text]="waiting()" />
        @if (problem()) {
            <p class="join__error" role="alert">{{ problem() }}</p>
        }
        <p class="join__small"><ng-content /></p>
    `,
    styles: `
        @use 'type' as *;

        :host {
            display: block;
        }

        .join__price {
            margin: 0.75rem 0 0;
            @include display;
            font-size: 1.6rem;
            color: var(--text-strong);
        }

        .join__trial {
            font-family: var(--font-text);
            font-size: 0.95rem;
            letter-spacing: normal;
            color: var(--text-muted);
        }

        .join__points {
            margin: 0.75rem 0 1.25rem;
            font-size: 0.9rem;
        }

        .join__name {
            margin-top: 0.75rem;
            color: var(--text-strong);
            font-weight: 600;
        }

        .join__text {
            margin: 0.15rem 0 0;
            overflow-wrap: anywhere;
            color: var(--text);
        }

        .join__button {
            width: 100%;
        }

        .join__waiting:not(:empty) {
            margin-top: 0.75rem;
        }

        .join__error,
        .join__small {
            margin: 0.75rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .join__error {
            color: var(--text-danger);
        }
    `,
})
export class JoinFormComponent {
    readonly plans = input.required<readonly JoinPlan[]>();
    readonly plan = model.required<PlanName>();
    /** Waiting, so it isn't sent twice. */
    readonly busy = input(false);
    /** What joining is waiting for, or empty. */
    readonly waiting = input('');
    /** Why it didn't work, or empty. */
    readonly problem = input('');
    readonly join = output<void>();

    protected readonly names = PLAN_NAMES;
    protected readonly chosen = computed(() =>
        Math.max(
            0,
            this.plans().findIndex(({ plan }) => plan === this.plan())
        )
    );
}
