import { Location, NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    Injector,
    signal,
    untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { SwipeBackDirective } from '../nav/swipe-back.directive';
import { HELP_SECTIONS, HelpTopic, MOST_ASKED, searchTopics } from './help-topics';
import { counted } from '../shared/format-count';
import { SearchFieldComponent } from '../shared/components/search-field/search-field.component';
import { HelpTopicComponent } from './help-topic/help-topic.component';
import { HelpToursComponent } from './help-tours/help-tours.component';

const MOST_ASKED_TOPICS: HelpTopic[] = MOST_ASKED.map(
    (id) => HELP_SECTIONS.flatMap((section) => section.topics).find((topic) => topic.id === id)!
);

/**
 * Help (NAV-7): the questions asked most, then the rest in sections, each opening to its answer,
 * with a search over them all, best first, and the tours under them. From You, which it slides
 * in over, or a ? link beside a harder part of the app, which opens it on that question
 * (`?q=<id>`), brought into view. What's searched for is kept in the address (`?s=`), and so is
 * the question whose link was followed, so coming back finds Help as it was left.
 */
@Component({
    selector: 'app-help',
    imports: [
        HelpTopicComponent,
        HelpToursComponent,
        NgTemplateOutlet,
        SearchFieldComponent,
        SwipeBackDirective,
        TopBarComponent,
    ],
    templateUrl: './help.component.html',
    styleUrl: './help.component.scss',
})
export class HelpComponent {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    private readonly router = inject(Router);
    private readonly location = inject(Location);
    private readonly route = inject(ActivatedRoute);

    /** The question asked for by a ? link, or whose link was followed, as the address says. */
    protected readonly opened = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.get('q'))),
        { initialValue: null }
    );
    protected readonly query = signal(this.route.snapshot.queryParamMap.get('s') ?? '');
    protected readonly searching = computed(() => !!this.query().trim());

    protected readonly mostAsked = MOST_ASKED_TOPICS;
    /** The sections, without the questions shown under Most asked. */
    protected readonly sections = HELP_SECTIONS.map((section) => ({
        ...section,
        topics: section.topics.filter((topic) => !MOST_ASKED.includes(topic.id)),
    })).filter((section) => section.topics.length > 0);

    /** What the search finds, best first. */
    protected readonly results = computed(() =>
        this.searching() ? searchTopics(this.query()).map(({ topic }) => topic) : []
    );
    protected readonly resultsHeading = computed(() => counted(this.results().length, 'answer'));

    /** What the search found, said to screen readers as it changes. */
    protected readonly resultText = computed(() => {
        if (!this.searching()) {
            return '';
        }
        const count = this.results().length;
        return count === 0
            ? `No answers for "${this.query().trim()}". The questions asked most are below.`
            : counted(count, 'answer');
    });

    constructor() {
        effect(() => {
            const id = this.opened();
            untracked(() =>
                afterNextRender(
                    () => {
                        // Brought into view, its question focused, so it's read out; with none
                        // asked for, the title is focused, so a screen reader starts at the top
                        const topic =
                            id &&
                            this.host.nativeElement.querySelector<HTMLDetailsElement>(
                                `#help-${CSS.escape(id)}`
                            );
                        if (topic) {
                            topic.open = true;
                            const summary = topic.querySelector<HTMLElement>('summary')!;
                            summary.scrollIntoView({ block: 'start' });
                            summary.focus();
                        } else if (!this.host.nativeElement.contains(document.activeElement)) {
                            // Unless something here has it, e.g. the tour just come back from
                            this.host.nativeElement
                                .querySelector<HTMLElement>('#help-title')
                                ?.focus({ preventScroll: true });
                        }
                    },
                    { injector: this.injector }
                )
            );
        });
    }

    /** Searches, keeping what's searched for in the address, for coming back to. */
    protected search(query: string) {
        this.query.set(query);
        this.keepInAddress({ s: query.trim() || null, q: null });
    }

    /** Its link is being followed: kept in the address, so Back opens it again. */
    protected remember(id: string) {
        this.keepInAddress({ q: id });
    }

    /** Changes the address in place, without a navigation, as the page already shows it. */
    private keepInAddress(params: Record<string, string | null>) {
        const tree = this.router.parseUrl(this.location.path());
        for (const [key, value] of Object.entries(params)) {
            if (value === null) {
                delete tree.queryParams[key];
            } else {
                tree.queryParams[key] = value;
            }
        }
        this.location.replaceState(this.router.serializeUrl(tree));
    }
}
