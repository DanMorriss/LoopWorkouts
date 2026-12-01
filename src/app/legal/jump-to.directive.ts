import { Directive, DOCUMENT, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { pathOf } from '../shared/navigation/current-url';
import { goToSection, isPlainClick } from '../shared/navigation/go-to-section';

/**
 * A link to a section of the page it's on (`<a appJumpTo="health-details">`): scrolls to the
 * section's heading and focuses it, and puts its id in the address, so it can be shared.
 * Without a router navigation, which would ignore a fragment it's already at. A click that
 * opens a new tab instead (a modifier key, or a middle click) is left to the browser.
 */
@Directive({
    selector: 'a[appJumpTo]',
    host: { '[href]': 'href()', '(click)': 'follow($event)' },
})
export class JumpToDirective {
    /** The heading's id. */
    readonly appJumpTo = input.required<string>();

    private readonly router = inject(Router);
    private readonly location = inject(Location);
    private readonly document = inject(DOCUMENT);

    protected href() {
        return `${pathOf(this.router.url)}#${this.appJumpTo()}`;
    }

    protected follow(event: MouseEvent) {
        if (!isPlainClick(event)) {
            return;
        }
        event.preventDefault();
        if (goToSection(this.document, this.appJumpTo())) {
            this.location.replaceState(`${this.router.url.split('#')[0]}#${this.appJumpTo()}`);
        }
    }
}
