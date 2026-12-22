import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { cleanName, MAX_NAME_LENGTH } from '../../models/profile';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { TourService } from '../../tour/tour.service';
import { NAME_ASKED_KEY } from '../../welcome/welcome-first';
import { OfferCardComponent } from '../offer-card/offer-card.component';

/**
 * Today's ask for your name, to greet you by (NAV-4), on a device in use before the setup came
 * in, which asks it: until it's given, here or on You, or turned down with Not now. Not beside
 * the tour's offer, nor in its place as that goes, but from the next time Today's opened. Either
 * way it goes, focus moves to the greeting, which says the name just given.
 */
@Component({
    selector: 'app-name-offer',
    imports: [OfferCardComponent],
    template: `
        @if (offered()) {
            <app-offer-card heading="What should we call you?" text="Today greets you by it.">
                <form id="name-offer" (submit)="save($event)">
                    <!-- The card's title says what it's for, to those who see it -->
                    <input
                        #box
                        class="picker-field__input"
                        type="text"
                        name="name"
                        aria-label="Your name"
                        autocomplete="given-name"
                        [maxLength]="maxNameLength"
                    />
                </form>
                <button type="button" offerActions class="btn-pill" (click)="close()">
                    Not now
                </button>
                <button type="submit" offerActions form="name-offer" class="btn-pill">Save</button>
            </app-offer-card>
        }
    `,
    styles: `
        :host {
            display: block;
        }

        form {
            margin-top: 0.25rem;
        }
    `,
})
export class NameOfferComponent {
    private readonly settings = inject(SettingsStore);
    private readonly focusAfterRender = injectFocusAfterRender();
    private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

    protected readonly maxNameLength = MAX_NAME_LENGTH;
    /**
     * Whether it's still to be asked, as Today opened. A setup answered before NAME_ASKED_KEY
     * came in left where you train; one skipped then left nothing, so it's asked here once.
     */
    private readonly due = signal(
        localStorage.getItem(NAME_ASKED_KEY) === null &&
            this.settings.trainAt() === null &&
            !inject(TourService).offered()
    );
    protected readonly offered = computed(() => this.due() && this.settings.name() === '');

    /** Keeps the name; with none typed, it's back to the box to type one. */
    protected save(event: Event) {
        event.preventDefault();
        const box = this.box()!.nativeElement;
        const name = cleanName(box.value);
        if (!name) {
            box.focus();
            return;
        }
        this.settings.update({ name });
        this.close();
    }

    protected close() {
        localStorage.setItem(NAME_ASKED_KEY, 'asked');
        this.due.set(false);
        this.focusAfterRender('home-title');
    }
}
