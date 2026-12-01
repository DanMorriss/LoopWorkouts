import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { answerParts, HelpTopic } from '../help-topics';
import { toggleSmoothly } from './toggle-smoothly';

/**
 * One of Help's questions, opening to its answer, the app's labels in it in bold, and a link to
 * do what it says. Following the link says so first (`following`), so Help can keep its place.
 * The answer slides open and shut on the app's spring (`toggleSmoothly`).
 */
@Component({
    selector: 'app-help-topic',
    imports: [RouterLink],
    template: `
        <details class="help-topic" [id]="'help-' + topic().id" [open]="open()" #details>
            <summary class="help-topic__question" (click)="toggleSmoothly($event, details, answer)">
                {{ topic().question }}
            </summary>
            <!-- Its height slides; the space under it is the inner part's, so it slides too -->
            <div class="help-topic__answer" #answer>
                <div class="help-topic__body">
                    @for (paragraph of paragraphs(); track $index) {
                        <p>
                            @for (part of paragraph; track $index) {
                                @if (part.label) {
                                    <strong class="help-topic__label">{{ part.text }}</strong>
                                } @else {
                                    {{ part.text }}
                                }
                            }
                        </p>
                    }
                    @if (topic().link; as link) {
                        <a
                            class="help-topic__link"
                            [routerLink]="link.url"
                            (click)="following.emit()"
                            >{{ link.label }}</a
                        >
                    }
                </div>
            </div>
        </details>
    `,
    styleUrl: './help-topic.component.scss',
})
export class HelpTopicComponent {
    readonly topic = input.required<HelpTopic>();
    /** Open to begin with: asked for by a ? link, or the best match for a search. */
    readonly open = input(false);
    /** Its link is being followed, away from Help. */
    readonly following = output<void>();

    protected readonly paragraphs = computed(() => this.topic().answer.map(answerParts));
    protected readonly toggleSmoothly = toggleSmoothly;
}
