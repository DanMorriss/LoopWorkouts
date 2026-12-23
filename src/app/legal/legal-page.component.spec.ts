import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { PageSlide } from '../shared/navigation/page-slide';

describe('the Privacy notice and Terms of use', () => {
    const navigate = vi.fn();

    beforeEach(() => {
        navigate.mockReset();
        TestBed.configureTestingModule({
            providers: [
                provideRouter(routes),
                {
                    provide: PageSlide,
                    useValue: {
                        // As the real one does, so the link doesn't load the page
                        follow: (event: MouseEvent, ...rest: unknown[]) => {
                            event.preventDefault();
                            navigate(...rest);
                        },
                        navigate,
                    },
                },
            ],
        });
    });

    // A jump to a section glides down this long page, and the test files share the page: a
    // glide still going would scroll the next file's tests. Scrolling at once stops it
    afterEach(() => window.scrollTo({ top: 0, behavior: 'instant' }));

    it('has a privacy notice, saying what stays on the device and what syncs', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/privacy');
        const page: HTMLElement = harness.routeNativeElement!;

        expect(page.querySelector('h2')!.textContent!.trim()).toBe('Privacy notice');
        expect(page.querySelector('[aria-labelledby="legal-title"]')).not.toBeNull();
        expect(page.textContent).toContain('without one, none of it is sent anywhere');
        expect(page.textContent).toContain("Syncing, while you're signed in.");
        expect(page.textContent).toContain('Counting visits.');
        expect(page.textContent).toContain('Your body weight, if you give it');
        expect(page.textContent).toContain('Loop Workouts is run by Dan Morriss');
        expect(page.textContent).toContain('just after you sign in, we ask once');
        expect(page.textContent).toContain('You can withdraw your consent at any time');
        expect(page.textContent).toContain('to have its use limited');
        expect(page.textContent).toContain("You don't have to give your email address");
        expect(page.textContent).toContain('Last updated 21 December 2026');
        expect(page.textContent).toContain('Signing in with Google or Apple, if you choose to.');
        expect(page.textContent).toContain("There are no backups of it, so once it's deleted");
        expect(page.querySelector('a[href="https://ico.org.uk/make-a-complaint/"]')).not.toBeNull();
        expect(page.textContent).toContain('Last updated');
    });

    it('has terms of use, sliding in to the privacy notice, which goes back to them', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/terms');
        const page: HTMLElement = harness.routeNativeElement!;

        expect(page.querySelector('h2')!.textContent!.trim()).toBe('Terms of use');
        expect(page.textContent).toContain('the law of England and Wales');
        expect(page.textContent).toContain('Last updated 13 December 2026');
        page.querySelector<HTMLAnchorElement>('a[href="/privacy?from=terms"]')!.click();

        expect(navigate).toHaveBeenCalledWith('/privacy?from=terms', 'in');

        await harness.navigateByUrl('/privacy?from=terms');
        const back = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.back-link')!;

        expect(back.getAttribute('href')).toBe('/terms');
        expect(back.textContent).toContain('Terms');
    });

    it('opened from the welcome screen, goes back to it, through the terms if from them', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/terms?from=welcome');
        const back = () =>
            harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.back-link')!;

        expect(back().getAttribute('href')).toBe('/welcome');
        expect(back().textContent).toContain('Welcome');
        harness
            .routeNativeElement!.querySelector<HTMLAnchorElement>(
                'a[href="/privacy?from=welcome-terms"]'
            )!
            .click();
        expect(navigate).toHaveBeenCalledWith('/privacy?from=welcome-terms', 'in');

        await harness.navigateByUrl('/privacy?from=welcome-terms');
        expect(back().getAttribute('href')).toBe('/terms?from=welcome');
        expect(back().textContent).toContain('Terms');
    });

    it('says what liability it can never limit, and how changes are told', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/terms');
        const text = harness.routeNativeElement!.textContent;

        expect(text).toContain('death or personal injury caused by our negligence, for fraud');
        expect(text).toContain("Before an important change takes effect, we'll tell you");
    });

    it("lists the privacy notice's sections, each a jump to it", async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/privacy');
        const page: HTMLElement = harness.routeNativeElement!;
        const links = [...page.querySelectorAll<HTMLAnchorElement>('.legal__contents-link')];

        expect(links.length).toBe(12);
        expect(links[0].textContent!.trim()).toBe("Who's responsible");
        const health = links.find((link) => link.textContent!.trim() === 'Health details')!;
        expect(health.getAttribute('href')).toBe('/privacy#health-details');
        health.click();

        expect(document.activeElement).toBe(page.querySelector('#health-details'));
        expect(TestBed.inject(Location).path(true)).toBe('/privacy#health-details');
    });

    it('says a link to another site opens in a new tab', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/privacy');
        const link = harness.routeNativeElement!.querySelector<HTMLAnchorElement>(
            'a[href="https://ico.org.uk/make-a-complaint/"]'
        )!;

        expect(link.target).toBe('_blank');
        expect(link.querySelector('.sr-only')!.textContent).toBe(' (opens in a new tab)');
    });

    it('goes back to signing in, by way of the terms', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/terms?from=sign-in');
        const back = () => harness.routeNativeElement!.querySelector('.back-link')!;
        expect(back().getAttribute('href')).toBe('/account/sync');
        expect(
            harness.routeNativeElement!.querySelector('a[href="/privacy?from=sign-in-terms"]')
        ).not.toBeNull();

        await harness.navigateByUrl('/privacy?from=sign-in-terms');
        expect(back().getAttribute('href')).toBe('/terms?from=sign-in');
    });

    it('goes back to About and legal, sliding out', async () => {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/privacy');
        const back = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.back-link')!;

        expect(back.getAttribute('href')).toBe('/account/about');
        expect(back.textContent).toContain('About');
        back.click();

        expect(navigate).toHaveBeenCalledWith('/account/about', 'out');
    });
});
