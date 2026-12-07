import { Component } from '@angular/core';

/**
 * A Material Symbols glyph, named by its ligature (e.g. `<app-icon>close</app-icon>`), drawn
 * with the app's own icon font (styles/_fonts.scss), which has only the icons the app uses
 * (made by `npm run icons`, checked by `tools/check-icons.mjs`). Every icon in the app is one:
 * Angular Material's `mat-icon` was used off the first pages until 2026-12-07, but brought
 * Material's HTTP client into the first download all the same. Filled, as Material Icons
 * were; the `icon-outline` class draws it as an outline. It's always decorative: hidden from
 * screen readers, so the button or link it's in needs its own name. Styles reach it by its
 * class, `icon`.
 */
@Component({
    selector: 'app-icon',
    template: '<ng-content />',
    host: {
        class: 'icon material-symbols-outlined notranslate',
        'aria-hidden': 'true',
    },
    styles: `
        :host {
            display: inline-block;
            width: 24px;
            height: 24px;
            overflow: hidden;
            user-select: none;
        }
    `,
})
export class IconComponent {}
