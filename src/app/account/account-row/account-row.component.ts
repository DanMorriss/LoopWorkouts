import { Component, inject, input } from '@angular/core';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PageSlide } from '../../shared/navigation/page-slide';

/**
 * A row of You's menu, as on a phone: its name, what it's set to now where there's something
 * to say (`detail`), and a ›. Its page slides in over You.
 */
@Component({
    selector: 'app-account-row',
    imports: [IconComponent],
    template: `
        <a class="row" [href]="url()" (click)="slide.follow($event, url(), 'in')">
            <span class="row__text">
                <span class="row__name">{{ name() }}</span>
                @if (detail(); as text) {
                    <!-- The space (kept by &ngsp;) keeps it apart from the name when read out -->
                    <span class="row__detail">&ngsp;{{ text }}</span>
                }
            </span>
            <app-icon class="row__chevron">chevron_right</app-icon>
        </a>
    `,
    styleUrl: './account-row.component.scss',
})
export class AccountRowComponent {
    /** Its page, e.g. "/account/profile". */
    readonly url = input.required<string>();
    readonly name = input.required<string>();
    readonly detail = input('');

    protected readonly slide = inject(PageSlide);
}
