import {
    afterNextRender,
    booleanAttribute,
    Component,
    computed,
    contentChildren,
    DOCUMENT,
    inject,
    input,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { SwipeBackDirective } from '../nav/swipe-back.directive';
import { LegalHeadingDirective } from './legal-heading.directive';
import { JumpToDirective } from './jump-to.directive';
import { goToSection } from '../shared/navigation/go-to-section';
import { LegalFrom } from '../shared/navigation/legal-link.directive';

const BACK_TO_ABOUT = { url: '/account/about', label: 'About' };

/** Where ‹ goes, by where the page was opened from. */
const BACK: Record<LegalFrom, { url: string; label: string }> = {
    terms: { url: '/terms', label: 'Terms' },
    'sign-in': { url: '/account/sync', label: 'Sign in' },
    'sign-in-terms': { url: '/terms?from=sign-in', label: 'Terms' },
    welcome: { url: '/welcome', label: 'Welcome' },
    'welcome-terms': { url: '/terms?from=welcome', label: 'Terms' },
    membership: { url: '/account/membership', label: 'Membership' },
};

/**
 * The frame of the Privacy notice and Terms of use: ‹ About, the title, when it was last
 * changed, and the text, with what's put first (`[legalSummary]`, e.g. In short) above a list
 * of its sections where it has `contents`. It slides in over About and legal, and back off with ‹ or
 * a swipe right, as an exercise's page does over the list; opened from somewhere else
 * (`?from=`, see `LegalFrom`), such as the Terms of use or the welcome screen, it goes back
 * there instead. Opened at a section (/privacy#health-details),
 * it starts there.
 */
@Component({
    selector: 'app-legal-page',
    imports: [TopBarComponent, SwipeBackDirective, JumpToDirective],
    template: `
        <div class="flex justify-center" [appSwipeBack]="back().url">
            <article class="w-full max-w-md p-4" aria-labelledby="legal-title">
                <app-top-bar [url]="back().url" [label]="back().label" />
                <h2 class="legal__title" id="legal-title">{{ heading() }}</h2>
                <p class="legal__updated">Last updated {{ updatedText() }}</p>
                <ng-content select="[legalSummary]" />
                @if (contents()) {
                    <nav class="legal__contents" aria-labelledby="legal-contents">
                        <h3 class="legal__contents-title" id="legal-contents">On this page</h3>
                        <ol class="legal__contents-list">
                            @for (section of sections(); track section.id) {
                                <li>
                                    <a class="legal__contents-link" [appJumpTo]="section.id">{{
                                        section.title
                                    }}</a>
                                </li>
                            }
                        </ol>
                    </nav>
                }
                <ng-content />
            </article>
        </div>
    `,
    styleUrl: './legal-page.component.scss',
})
export class LegalPageComponent {
    /** e.g. "Privacy notice". */
    readonly heading = input.required<string>();
    /** When the text last changed, as a date (ISO), e.g. "2026-10-26". */
    readonly updated = input.required<string>();
    /** Whether it lists its sections, under On this page: for a long one. */
    readonly contents = input(false, { transform: booleanAttribute });

    private readonly headings = contentChildren(LegalHeadingDirective, { descendants: true });

    protected readonly updatedText = computed(() =>
        formatDate(this.updated(), 'd MMMM y', 'en-US')
    );
    protected readonly sections = computed(() =>
        this.headings().map((heading) => ({
            id: heading.appLegalHeading(),
            title: heading.title(),
        }))
    );
    protected readonly back = computed(() => BACK[this.from as LegalFrom] ?? BACK_TO_ABOUT);

    private readonly from = inject(ActivatedRoute).snapshot.queryParamMap.get('from');

    constructor() {
        const route = inject(ActivatedRoute);
        const document = inject(DOCUMENT);
        afterNextRender(() => {
            const fragment = route.snapshot.fragment;
            if (fragment) {
                goToSection(document, fragment, false);
            }
        });
    }
}
