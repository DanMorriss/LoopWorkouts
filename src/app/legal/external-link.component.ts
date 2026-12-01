import { Component, input } from '@angular/core';
import { IconComponent } from '../shared/components/icon/icon.component';

/**
 * A link to another site, from the Privacy notice or Terms of use, opening in a new tab so
 * the app stays where it was, and saying so: with an icon, and in words to a screen reader.
 */
@Component({
    selector: 'app-external-link',
    imports: [IconComponent],
    template: `<a class="external-link" [href]="href()" target="_blank" rel="noopener"
        ><ng-content /><span class="sr-only"> (opens in a new tab)</span
        ><app-icon class="external-link__icon">open_in_new</app-icon></a
    >`,
    styles: `
        @use 'interaction' as *;

        .external-link {
            @include text-link;
        }

        // Sized and set on the line as the text is
        .external-link__icon {
            width: 0.9em;
            height: 0.9em;
            margin-left: 0.15em;
            font-size: 0.9em;
            vertical-align: -0.1em;
        }
    `,
})
export class ExternalLinkComponent {
    readonly href = input.required<string>();
}
