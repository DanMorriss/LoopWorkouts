import { Directive, ElementRef, inject, input } from '@angular/core';

/**
 * A section's heading on the Privacy notice or Terms of use, with an id: listed under On this
 * page, and linked to as /privacy#its-id. Focusable, so a jump to it moves focus there too.
 */
@Directive({
    selector: 'h3[appLegalHeading]',
    host: { '[id]': 'appLegalHeading()', tabindex: '-1' },
})
export class LegalHeadingDirective {
    /** Its id, e.g. "health-details". */
    readonly appLegalHeading = input.required<string>();

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** What it says, e.g. "Health details". */
    title(): string {
        return this.host.textContent?.trim() ?? '';
    }
}
