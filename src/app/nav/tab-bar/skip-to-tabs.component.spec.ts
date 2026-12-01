import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SkipToTabsComponent } from './skip-to-tabs.component';
import { TabBarComponent } from './tab-bar.component';

@Component({ template: '' })
class BlankPage {}

@Component({
    imports: [SkipToTabsComponent, TabBarComponent],
    template: `<app-skip-to-tabs /><button type="button">On the page</button><app-tab-bar />`,
})
class ShellComponent {}

describe('SkipToTabsComponent', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideRouter([{ path: '**', component: BlankPage }])],
        });
    });

    async function shell(url: string) {
        await TestBed.inject(Router).navigateByUrl(url);
        const fixture = TestBed.createComponent(ShellComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        return fixture.nativeElement as HTMLElement;
    }

    it('comes first, and takes focus to the chosen tab', async () => {
        const page = await shell('/exercises/squat');
        const skip = page.querySelector<HTMLAnchorElement>('.skip-to-tabs')!;

        expect(skip.textContent).toBe('Skip to tabs');
        skip.click();

        expect(document.activeElement?.textContent).toContain('Exercises');
        expect(document.activeElement?.closest('app-tab-bar')).not.toBeNull();
    });

    it('is out of sight until focused', async () => {
        const page = await shell('/home');
        const skip = page.querySelector<HTMLAnchorElement>('.skip-to-tabs')!;

        expect(skip.getBoundingClientRect().bottom).toBeLessThanOrEqual(0);
        skip.focus({ focusVisible: true } as FocusOptions);
        await vi.waitFor(() => expect(skip.getBoundingClientRect().top).toBeGreaterThan(0));
    });

    it("isn't there without the tabs, as on the workout", async () => {
        const page = await shell('/workout');

        expect(page.querySelector('.skip-to-tabs')).toBeNull();
    });
});
