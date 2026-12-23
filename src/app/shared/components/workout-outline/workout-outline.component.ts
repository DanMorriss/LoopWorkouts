import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { Workout } from '../../../models/workout';
import { outline, OutlineStep, repeatsText } from '../../../models/workout-outline';
import { PageSlide } from '../../navigation/page-slide';
import { IconComponent } from '../icon/icon.component';

/** A step whose sets can be changed from the outline: its button's id, and its sets as they read. */
export interface OutlineAmount {
    id: string;
    /** e.g. "3 × 10 @ 60 kg", in place of the outline's own, with its rest after the button. */
    text: string;
}

/** An exercise's swap button pressed: its step's place, and whether it's its pair's second. */
export interface OutlineSwap {
    index: number;
    then: boolean;
}

/** An exercise's key in `swappedFrom`, and its swap button's id. */
export const swapKey = ({ index, then }: OutlineSwap) =>
    `outline-swap-${index}${then ? '-then' : ''}`;

/**
 * A workout written out to read: how many times it goes round, then its headings, each
 * exercise with its sets, and each superset with its rounds and steps. In a ready-made
 * workout's preview (LIB-6) and a workout's details (LIB-4), where `exerciseUrl` makes each
 * exercise a link to its page, sliding in, with a › to show it is on a phone. `amounts`
 * makes the sets of the steps in it a button with a pencil, pressed to change them
 * (`changeAmount`, with the step's place in `allSteps()`): a ready-made workout's on its
 * details. There, each name is a link on its own, with its › after it, rather than its whole
 * line, so the line has two things to press, not a pill on top of a link. `swappedFrom` gives each
 * exercise a swap button (LIB-14), and says what those in it were swapped from.
 */
@Component({
    selector: 'app-workout-outline',
    imports: [IconComponent, NgTemplateOutlet],
    template: `
        <ng-template #name let-step>
            @if (step.then; as then) {
                <!-- A pair (BLD-19): "Plank pull-through + push-up", each its own link -->
                <span class="outline__pair">
                    <ng-container
                        [ngTemplateOutlet]="exercise"
                        [ngTemplateOutletContext]="{ $implicit: step, pair: true }"
                    />
                    +
                    <ng-container
                        [ngTemplateOutlet]="exercise"
                        [ngTemplateOutletContext]="{ $implicit: then, pair: true }"
                    />
                </span>
            } @else {
                <ng-container
                    [ngTemplateOutlet]="exercise"
                    [ngTemplateOutletContext]="{ $implicit: step, pair: false }"
                />
            }
        </ng-template>

        <ng-template #exercise let-named let-pair="pair">
            @if (urlOf(named.exerciseId); as url) {
                <a
                    class="outline__name outline__link"
                    [class.outline__link--own]="pair || amounts() || swappedFrom()"
                    [href]="url"
                    (click)="slide.follow($event, url, 'in')"
                >
                    <!-- In an element of its own, so no space follows it in a pair -->
                    <span>{{ named.name }}</span>
                    @if (!pair) {
                        {{ ' ' }}<app-icon class="outline__chevron">chevron_right</app-icon>
                    }
                </a>
            } @else {
                <span class="outline__name">{{ named.name }}</span>
            }
        </ng-template>

        <ng-template #amount let-step>
            @if (amounts()?.get(step.index); as change) {
                <span class="outline__sets">
                    <button
                        type="button"
                        class="btn-pill outline__change"
                        [id]="change.id"
                        aria-haspopup="dialog"
                        [attr.aria-label]="'Change ' + step.name + ', ' + change.text"
                        (click)="changeAmount.emit(step.index)"
                    >
                        {{ change.text }}
                        <app-icon class="outline__pencil">edit</app-icon>
                    </button>
                    @if (step.rest) {
                        <span class="outline__rest">{{ step.rest }}</span>
                    }
                </span>
            } @else {
                <span class="outline__amount">{{ step.amount }}</span>
            }
        </ng-template>

        <ng-template #swaps let-step>
            @if (swappedFrom(); as from) {
                @if (step.exerciseId || step.then?.exerciseId) {
                    <span class="outline__swaps">
                        @for (slot of slotsOf(step); track slot.key) {
                            <button
                                type="button"
                                class="btn-icon"
                                [id]="slot.key"
                                aria-haspopup="dialog"
                                [attr.aria-label]="'Swap ' + slot.name"
                                [title]="'Swap ' + slot.name"
                                (click)="swapStep.emit(slot)"
                            >
                                <app-icon>swap_horiz</app-icon>
                            </button>
                        }
                    </span>
                    @for (slot of slotsOf(step); track slot.key) {
                        @if (from.get(slot.key); as was) {
                            <span class="outline__from">Swapped from {{ was }}</span>
                        }
                    }
                }
            }
        </ng-template>

        <p class="outline__repeats">{{ repeats() }}</p>
        <ul
            class="outline__lines"
            [class.outline__lines--links]="exerciseUrl() && !amounts() && !swappedFrom()"
            [class.outline__lines--swaps]="swappedFrom()"
        >
            @for (line of lines(); track $index) {
                @switch (line.kind) {
                    @case ('heading') {
                        <li class="outline__part">{{ line.text }}</li>
                    }
                    @case ('step') {
                        <li class="outline__line">
                            <ng-container
                                [ngTemplateOutlet]="name"
                                [ngTemplateOutletContext]="{ $implicit: line }"
                            />
                            {{ ' ' }}
                            <ng-container
                                [ngTemplateOutlet]="amount"
                                [ngTemplateOutletContext]="{ $implicit: line }"
                            />
                            <ng-container
                                [ngTemplateOutlet]="swaps"
                                [ngTemplateOutletContext]="{ $implicit: line }"
                            />
                        </li>
                    }
                    @case ('superset') {
                        <li class="outline__line outline__line--superset">
                            <span class="outline__name">{{ line.name }}</span>
                            {{ ' ' }}
                            <span class="outline__amount">{{ line.amount }}</span>
                            <ul class="outline__lines outline__lines--inner">
                                @for (step of line.steps; track $index) {
                                    <li class="outline__line">
                                        <ng-container
                                            [ngTemplateOutlet]="name"
                                            [ngTemplateOutletContext]="{ $implicit: step }"
                                        />
                                        {{ ' ' }}
                                        <ng-container
                                            [ngTemplateOutlet]="amount"
                                            [ngTemplateOutletContext]="{ $implicit: step }"
                                        />
                                        <ng-container
                                            [ngTemplateOutlet]="swaps"
                                            [ngTemplateOutletContext]="{ $implicit: step }"
                                        />
                                    </li>
                                }
                            </ul>
                        </li>
                    }
                }
            }
        </ul>
    `,
    styleUrl: './workout-outline.component.scss',
})
export class WorkoutOutlineComponent {
    readonly workout = input.required<Pick<Workout, 'blocks' | 'repeats' | 'timeLimitSeconds'>>();
    /** Where a linked exercise's link goes, or null if it has no page; none means no links. */
    readonly exerciseUrl = input<(exerciseId: string) => string | null>();
    /** The steps whose sets can be changed here, by their place in `allSteps()`. */
    readonly amounts = input<ReadonlyMap<number, OutlineAmount>>();
    /** What each exercise swapped for good was, by `swapKey()`; given, even empty, each can be. */
    readonly swappedFrom = input<ReadonlyMap<string, string>>();
    /** An exercise's swap button pressed. */
    readonly swapStep = output<OutlineSwap>();
    /** A step's sets pressed, to change them: its place in `allSteps()`. */
    readonly changeAmount = output<number>();

    protected readonly slide = inject(PageSlide);

    protected readonly lines = computed(() => outline(this.workout()));
    protected readonly repeats = computed(() => repeatsText(this.workout()));

    /** A step's exercises that can be swapped: its own, and its pair's (BLD-19). */
    protected slotsOf(step: OutlineStep) {
        return [
            { exercise: step, then: false },
            { exercise: step.then, then: true },
        ].flatMap(({ exercise, then }) =>
            exercise?.exerciseId
                ? [
                      {
                          index: step.index,
                          then,
                          name: exercise.name,
                          key: swapKey({ index: step.index, then }),
                      },
                  ]
                : []
        );
    }

    protected urlOf(exerciseId: string | undefined): string | null {
        return (exerciseId && this.exerciseUrl()?.(exerciseId)) || null;
    }
}
