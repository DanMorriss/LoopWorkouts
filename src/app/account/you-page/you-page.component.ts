import { Component, input } from '@angular/core';
import { SwipeBackDirective } from '../../nav/swipe-back.directive';
import { TopBarComponent } from '../../nav/top-bar/top-bar.component';

/**
 * The frame of a page opened from a row on You (Profile, Backup and import, ...): ‹ You, the
 * title, then what's put in it. It slides in over You, and back off with ‹ or a swipe right.
 */
@Component({
    selector: 'app-you-page',
    imports: [SwipeBackDirective, TopBarComponent],
    template: `
        <div class="flex justify-center" [appSwipeBack]="'/account'">
            <div class="w-full max-w-md p-4">
                <app-top-bar url="/account" label="You" />
                <h2 class="you-page__title">{{ heading() }}</h2>
                <ng-content />
            </div>
        </div>
    `,
    styles: `
        @use 'type' as *;

        :host {
            display: block;
        }

        .you-page__title {
            @include page-title;
            margin-bottom: 1rem;
        }
    `,
})
export class YouPageComponent {
    /** The page's title, e.g. "Profile". */
    readonly heading = input.required<string>();
}
