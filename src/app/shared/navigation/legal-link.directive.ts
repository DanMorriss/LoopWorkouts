import { computed, Directive, inject, input } from '@angular/core';
import { PageSlide } from './page-slide';

/**
 * Where a legal page was opened from, so its ‹ goes back there (LegalPageComponent): the
 * Terms of use, signing in, the welcome screen, Membership, or the Terms opened from either. Without one,
 * it's About and legal.
 */
export type LegalFrom =
    | 'terms'
    | 'sign-in'
    | 'sign-in-terms'
    | 'welcome'
    | 'welcome-terms'
    | 'membership';

/**
 * A link to the Privacy notice or the Terms of use, which slides the page in over this one,
 * e.g. `<a appLegalLink="terms" legalFrom="welcome">Terms of use</a>`.
 */
@Directive({
    selector: 'a[appLegalLink]',
    host: {
        '[attr.href]': 'url()',
        '(click)': 'slide.follow($event, url(), "in")',
    },
})
export class LegalLinkDirective {
    readonly appLegalLink = input.required<'privacy' | 'terms'>();
    readonly legalFrom = input<LegalFrom | null>(null);

    protected readonly slide = inject(PageSlide);
    protected readonly url = computed(() => {
        const from = this.legalFrom();
        return `/${this.appLegalLink()}${from ? `?from=${from}` : ''}`;
    });
}
