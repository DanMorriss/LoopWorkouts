import { Component, computed, DOCUMENT, inject } from '@angular/core';
import { injectCurrentUrl } from '../../shared/navigation/current-url';
import { tabBarShown } from './tabs';

/**
 * "Skip to tabs", first on every page with the tab bar, seen only once it's focused: the tabs
 * come after the page, so without it a keyboard tabs through the whole page to change page
 * (149 stops on Exercises). It focuses the chosen tab, or the first.
 */
@Component({
    selector: 'app-skip-to-tabs',
    template: `
        @if (shown()) {
            <a class="btn-pill skip-to-tabs" href="#tabs" (click)="skip($event)">Skip to tabs</a>
        }
    `,
    styles: `
        // Out of sight until focused, then over the top of the page at the left, in the
        // bars' solid surface so it reads over whatever's under it
        .skip-to-tabs {
            position: fixed;
            z-index: 40;
            top: calc(0.5rem + env(safe-area-inset-top));
            left: max(0.75rem, env(safe-area-inset-left));
            background: var(--raised);
            translate: 0 calc(-100% - 2rem);

            &:focus-visible {
                translate: none;
                outline: 2px solid var(--accent);
                outline-offset: 2px;
            }
        }
    `,
})
export class SkipToTabsComponent {
    private readonly url = injectCurrentUrl();
    private readonly document = inject(DOCUMENT);

    protected readonly shown = computed(() => tabBarShown(this.url()));

    protected skip(event: MouseEvent) {
        event.preventDefault();
        const tabs = this.document.querySelector('app-tab-bar');
        (
            tabs?.querySelector<HTMLElement>('[aria-current]') ??
            tabs?.querySelector<HTMLElement>('a')
        )?.focus();
    }
}
