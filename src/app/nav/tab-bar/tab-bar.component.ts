import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { injectCurrentUrl, isOnPage, pathOf } from '../../shared/navigation/current-url';
import { isPlainClick } from '../../shared/navigation/go-to-section';
import { prefersReducedMotion } from '../../shared/reduced-motion';
import { HapticFeedback } from '../../shared/native/haptic-feedback.service';
import { StretchSlideDirective } from '../../shared/stretch-slide.directive';
import { TABS, tabBarShown } from './tabs';
import { IconComponent } from '../../shared/components/icon/icon.component';

/**
 * The tabs along the bottom: Today, Workouts, Exercises, Progress and You, as on an iPhone. A
 * highlight sits behind the chosen one and slides to the next, stretching as it goes. Not on the workout page,
 * which has the whole screen; the workout shows in the bar above the tabs everywhere else.
 * Tapping the tab you're on takes its page back to the top, as a phone's tab bar does.
 */
@Component({
    selector: 'app-tab-bar',
    imports: [IconComponent, StretchSlideDirective],
    templateUrl: './tab-bar.component.html',
    styleUrl: './tab-bar.component.scss',
})
export class TabBarComponent {
    protected readonly tabs = TABS;
    private readonly url = injectCurrentUrl();

    private readonly router = inject(Router);
    private readonly haptics = inject(HapticFeedback);

    protected readonly shown = computed(() => tabBarShown(this.url()));
    /** The chosen tab's index, or -1 when the page isn't one of theirs. */
    protected readonly chosen = computed(() =>
        TABS.findIndex(
            (tab) =>
                isOnPage(this.url(), tab.path) ||
                tab.holds.some((path) => isOnPage(this.url(), path))
        )
    );
    /**
     * "page" on a tab's own page; "true" on a page it holds (setup, under Library) or one
     * under it (an exercise's page), so it's marked as where you are without claiming to be it.
     */
    protected currentFor(index: number): 'page' | 'true' | null {
        if (index !== this.chosen()) {
            return null;
        }
        return pathOf(this.url()) === TABS[index].path ? 'page' : 'true';
    }

    /** Goes to a tab's page, or on it already, back to its top (keeping its filters). */
    protected open(event: MouseEvent, index: number) {
        if (!isPlainClick(event)) {
            return;
        }
        event.preventDefault();
        const path = TABS[index].path;
        if (pathOf(this.url()) === path) {
            scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
        } else {
            this.haptics.tap();
            void this.router.navigateByUrl(path);
        }
    }
}
