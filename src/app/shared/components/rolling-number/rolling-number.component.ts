import { Component, computed, input } from '@angular/core';

/**
 * A number whose digits roll into place, as an odometer's do: from 0, a whole turn and on to
 * their own, once it's `rolled`, and on to the next number when it changes. Anything else in
 * it, such as the comma and unit of "1,680 kg", stays put. With reduced motion it's simply
 * there. The digits are drawn by the styles, so screen readers hear only the number.
 */
@Component({
    selector: 'app-rolling-number',
    template: `
        <span class="sr-only">{{ spoken() || text() }}</span>
        <span class="rolling" aria-hidden="true">
            @for (word of words(); track word.fromEnd) {
                <span class="rolling__word">
                    @for (part of word.parts; track part.fromEnd) {
                        @if (part.digit === null) {
                            <span>{{ part.character }}</span>
                        } @else {
                            <span class="rolling__window">
                                <span
                                    class="rolling__digits"
                                    [style.--at]="rolled() ? 10 + part.digit : 0"
                                    [style.--place]="part.place"
                                ></span>
                            </span>
                        }
                    }
                </span>
                &ngsp;
            }
        </span>
    `,
    styleUrl: './rolling-number.component.scss',
})
export class RollingNumberComponent {
    readonly text = input.required<string>();
    /** What screen readers hear in its place, where that's different: "100 kg for 5 reps". */
    readonly spoken = input('');
    /** Whether it's at its number, rather than waiting at 0 to be seen. */
    readonly rolled = input.required<boolean>();

    /**
     * Its words, which a narrow card can put on two lines, and their characters, each by its
     * place from the end, so the units stay the units as it grows.
     */
    protected readonly words = computed(() => {
        const text = this.text();
        return [...text.matchAll(/\S+/g)].map((word) => ({
            fromEnd: text.length - word.index,
            parts: [...word[0]].map((character, i) => ({
                character,
                digit: /\d/.test(character) ? Number(character) : null,
                place: word.index + i,
                fromEnd: text.length - word.index - i,
            })),
        }));
    });
}
