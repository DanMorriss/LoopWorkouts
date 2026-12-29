import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HELP_SECTIONS, MOST_ASKED } from './help-topics';
import { HelpComponent } from './help.component';
import { CREATE_TOUR_KEY, PLAN_TOUR_KEY } from '../models/tours-seen';
import { TourService } from '../tour/tour.service';
import { ActiveRunService } from '../shared/run/active-run.service';
import { makeWorkout } from '../shared/testing/make-workout';

describe('HelpComponent (NAV-7)', () => {
    let harness: RouterTestingHarness;

    beforeEach(async () => {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    { path: 'account', children: [] },
                    { path: 'settings', children: [] },
                    { path: 'setup', children: [] },
                    { path: 'plan', children: [] },
                    { path: 'exercises/:id', children: [] },
                    { path: 'workout', children: [] },
                    { path: 'help', component: HelpComponent },
                ]),
            ],
        });
        harness = await RouterTestingHarness.create();
    });

    async function open(url = '/help') {
        await harness.navigateByUrl(url);
        harness.fixture.detectChanges();
        await harness.fixture.whenStable();
    }

    const el = (): HTMLElement => harness.routeNativeElement!;
    const headings = () => [...el().querySelectorAll('h3')].map((h) => h.textContent!.trim());
    const questions = () => [...el().querySelectorAll('summary')].map((s) => s.textContent!.trim());
    const opened = () =>
        [...el().querySelectorAll<HTMLDetailsElement>('details')]
            .filter((d) => d.open)
            .map((d) => d.querySelector('summary')!.textContent!.trim());

    async function search(text: string) {
        const box = el().querySelector<HTMLInputElement>('input[type="search"]')!;
        box.value = text;
        box.dispatchEvent(new Event('input'));
        harness.fixture.detectChanges();
        await harness.fixture.whenStable();
    }

    it('lists the questions asked most, then every section, then Tours, closed, under You', async () => {
        await open();

        expect(el().querySelector('h2')!.textContent!.trim()).toBe('Help');
        expect(el().querySelector('.back-link')!.getAttribute('href')).toBe('/account');
        expect(headings()).toEqual([
            'Most asked',
            ...HELP_SECTIONS.map((section) => section.title),
            'Tours',
        ]);
        // Each question once: those asked most aren't in their sections as well
        expect(questions()).toHaveLength(
            HELP_SECTIONS.reduce((sum, section) => sum + section.topics.length, 0)
        );
        expect(questions().slice(0, MOST_ASKED.length)).toEqual([
            'Why is there no sound?',
            'Will the alarms play with my phone locked?',
            'Will I lose my workouts?',
            'How do I end a workout early?',
        ]);
        expect(opened()).toEqual([]);
    });

    it('focuses its title on arriving, so a screen reader starts at the top', async () => {
        document.body.appendChild(harness.fixture.nativeElement);
        await open();
        await new Promise((resolve) => setTimeout(resolve));

        expect(document.activeElement).toBe(el().querySelector('#help-title'));
        harness.fixture.nativeElement.remove();
    });

    const tourButton = (name: string) =>
        [...el().querySelectorAll<HTMLButtonElement>('.help-tours__tour')].find((button) =>
            button.textContent!.trim().endsWith(name)
        )!;

    it('takes the tour of the app from Tours, under the questions (NAV-8)', async () => {
        await open();

        tourButton('Tour of the app').click();

        const tour = TestBed.inject(TourService);
        expect(tour.tour()).toBe('app');
        expect(tour.stop()).toBe(0);
    });

    it('opens Create on a new workout for its tour, again or for the first time (BLD-17)', async () => {
        localStorage.setItem(CREATE_TOUR_KEY, 'seen');
        await open();

        tourButton('Making a workout').click();
        await harness.fixture.whenStable();

        const tour = TestBed.inject(TourService);
        expect(TestBed.inject(Router).url).toBe('/setup');
        expect(tour.tour()).toBe('create');
        expect(tour.stop()).toBe(0);
        localStorage.clear();
    });

    it('opens the Plan page for its tour, again or for the first time (PLN-8)', async () => {
        localStorage.setItem(PLAN_TOUR_KEY, 'seen');
        await open();

        tourButton('Planning your week').click();
        await harness.fixture.whenStable();

        const tour = TestBed.inject(TourService);
        expect(TestBed.inject(Router).url).toBe('/plan');
        expect(tour.tour()).toBe('plan');
        expect(tour.stop()).toBe(0);
        localStorage.clear();
    });

    it("opens Back squat's page for the tour of an exercise's page", async () => {
        await open();

        tourButton("An exercise's page").click();
        await harness.fixture.whenStable();

        const tour = TestBed.inject(TourService);
        expect(TestBed.inject(Router).url).toBe('/exercises/back-squat');
        expect(tour.tour()).toBe('exercise');
        expect(tour.stop()).toBe(0);
        localStorage.clear();
    });

    describe('Running a workout (RUN-13)', () => {
        afterEach(() => {
            TestBed.inject(ActiveRunService).stop();
            sessionStorage.clear();
        });

        it('starts a practice run of Bodyweight basics with nothing going', async () => {
            await open();

            tourButton('Running a workout').click();
            // The ready-made workouts load first, a big download that can take a while in a
            // full test run, so it's given longer than vi.waitFor's 1 second
            await vi.waitFor(() => expect(TestBed.inject(Router).url).not.toBe('/help'), {
                timeout: 10_000,
            });

            expect(TestBed.inject(ActiveRunService).workout()?.id).toBe(
                'builtin:bodyweight-basics'
            );
            expect(TestBed.inject(Router).url).toBe('/workout?tour=practice');
        });

        it('tours the run going, leaving it as it is', async () => {
            const run = TestBed.inject(ActiveRunService);
            run.start(makeWorkout());
            await open();

            tourButton('Running a workout').click();
            await harness.fixture.whenStable();

            expect(run.workout()?.id).toBe('workout-1');
            expect(TestBed.inject(Router).url).toBe('/workout?tour=run');
        });
    });

    it("leaves Tours out while searching, as they aren't answers", async () => {
        await open();
        await search('iphone');

        expect(el().querySelector('#help-section-tours')).toBeNull();
    });

    it('opens a question to its answer, with a link to do it', async () => {
        await open();
        const topic = el().querySelector<HTMLDetailsElement>('#help-backup')!;
        topic.querySelector('summary')!.click();
        harness.fixture.detectChanges();

        expect(topic.open).toBe(true);
        expect(topic.textContent!.replace(/\s+/g, ' ')).toContain(
            'Export backup saves everything to one file.'
        );
        // The app's labels in bold
        expect([...topic.querySelectorAll('strong')].map((b) => b.textContent)).toEqual([
            'Backup and import',
            'Export backup',
            'Import backup',
        ]);
        expect(topic.querySelector('a')!.getAttribute('href')).toBe('/account/backup');
    });

    it('searches every question and answer, best first, opening the best', async () => {
        await open();
        await search('iphone');

        expect(questions()).toEqual([
            "Why doesn't my iPhone vibrate?",
            'Will the alarms play with my phone locked?',
        ]);
        expect(opened()).toEqual(["Why doesn't my iPhone vibrate?"]);
        expect(el().querySelector('[role="status"]')!.textContent!.trim()).toBe('2 answers');
    });

    it('finds the answer to a question asked in its own words', async () => {
        await open();
        await search("why didn't the beeps sound");

        expect(questions()[0]).toBe('Why is there no sound?');
    });

    it('says when nothing matches, offering the questions asked most and a way to ask', async () => {
        await open();
        await search('zzqx');

        expect(questions()).toHaveLength(MOST_ASKED.length);
        expect(el().querySelector('.help__none')!.textContent).toContain(
            'Nothing matches "zzqx". Try other words, or one of these.'
        );
        expect(el().querySelector('[role="status"]')!.textContent!.trim()).toBe(
            'No answers for "zzqx". The questions asked most are below.'
        );
        expect(el().querySelector('.help__more a')!.getAttribute('href')).toContain(
            'mailto:dan@loopworkouts.com'
        );
    });

    it('clears the search with the × in the box, showing every question again', async () => {
        await open();
        const all = questions();
        await search('iphone');

        el().querySelector<HTMLButtonElement>('button[aria-label="Clear search"]')!.click();
        await harness.fixture.whenStable();

        expect(questions()).toEqual(all);
        expect(document.activeElement).toBe(el().querySelector('#help-search'));
    });

    it('opens on the question a ? link asked for, with focus on it', async () => {
        document.body.appendChild(harness.fixture.nativeElement);
        await open('/help?q=no-sound');
        await new Promise((resolve) => setTimeout(resolve));

        expect(opened()).toEqual(['Why is there no sound?']);
        expect(document.activeElement).toBe(el().querySelector('#help-no-sound summary'));
        harness.fixture.nativeElement.remove();
    });

    it('keeps the search, and the answer whose link was followed, in the address', async () => {
        await open();
        await search('sound');
        const location = TestBed.inject(Location);
        expect(location.path()).toBe('/help?s=sound');

        el().querySelector<HTMLAnchorElement>('#help-no-sound a')!.click();
        await harness.fixture.whenStable();
        location.back();
        await harness.fixture.whenStable();

        expect(location.path()).toBe('/help?s=sound&q=no-sound');
    });

    it('comes back to a search, and the answer it left by', async () => {
        await open('/help?s=sound&q=sounds');

        expect(el().querySelector<HTMLInputElement>('#help-search')!.value).toBe('sound');
        expect(opened()).toContain('What do the sounds mean?');
    });
});
