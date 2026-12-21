import { Component, inject, input, output } from '@angular/core';
import { BuiltInPlan } from '../../models/built-in-plans';
import {
    CarouselComponent,
    SlideDirective,
} from '../../shared/components/carousel/carousel.component';
import { PageSlide } from '../../shared/navigation/page-slide';
import { PlanCardComponent } from '../plan-card/plan-card.component';

/**
 * The ready-made weeks offered with nothing planned (PLN-6, PLN-7), on the Plan page: the plans for your goal and equipment (`plansForYou()`),
 * swiped between with their dots above them, so they're seen before the long cards; each used in
 * one tap (`used`, which the page does, with Undo), as it comes: changing its days, or leaving
 * out its active rest, is on All plans, so the card asks only the one thing. Then All plans,
 * which comes back to the Plan page.
 * The setup's last question (NAV-4) offers them too, without those links.
 */
@Component({
    selector: 'app-plans-for-you',
    imports: [CarouselComponent, PlanCardComponent, SlideDirective],
    template: `
        <app-carousel label="Plans for you" itemName="Plan" [dotsFirst]="true">
            @for (plan of plans(); track plan.id) {
                <ng-template appSlide>
                    <app-plan-card
                        [plan]="plan"
                        [main]="true"
                        [flat]="true"
                        [editable]="false"
                        [headingLevel]="headingLevel()"
                        (used)="used.emit($event)"
                    />
                </ng-template>
            }
        </app-carousel>
        @if (links()) {
            <div class="plans__actions">
                <a
                    href="/ready-made-plans?from=plan"
                    class="btn-pill"
                    (click)="slide.follow($event, '/ready-made-plans?from=plan', 'in')"
                    >All plans</a
                >
            </div>
        }
    `,
    styleUrl: './plans-for-you.component.scss',
})
export class PlansForYouComponent {
    readonly plans = input.required<readonly BuiltInPlan[]>();
    /** All plans under them; not in the setup, which stays on its way. */
    readonly links = input(true);
    /** The cards' headings' level: 4 inside a card's (the Plan page's), 3 under a page's (the setup's). */
    readonly headingLevel = input<3 | 4>(4);
    /** One used, as its card shows it, with or without its active rest. */
    readonly used = output<BuiltInPlan>();

    protected readonly slide = inject(PageSlide);
}
