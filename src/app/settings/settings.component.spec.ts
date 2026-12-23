import { HapticFeedback } from '../shared/native/haptic-feedback.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlarmService } from '../shared/alarms/alarm.service';
import { KeepAwakeService } from '../shared/run/keep-awake.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import { FakeAudioContext, provideFakeAudioContext } from '../shared/testing/fake-audio-context';
import { fakeReducedMotion } from '../shared/testing/fake-reduced-motion';
import { SettingsComponent } from './settings.component';
import { NATIVE_ALARMS } from '../shared/native/native-alarms';

describe('SettingsComponent', () => {
    let fixture: ComponentFixture<SettingsComponent>;
    let settings: SettingsStore;
    let audio: FakeAudioContext;

    function create() {
        fixture = TestBed.createComponent(SettingsComponent);
        fixture.detectChanges();
    }

    beforeEach(() => {
        localStorage.clear();
        audio = new FakeAudioContext();
        TestBed.configureTestingModule({ providers: [provideFakeAudioContext(audio)] });
        settings = TestBed.inject(SettingsStore);
    });
    afterEach(() => {
        fixture.destroy();
        localStorage.clear();
    });

    const toggle = (name: string) =>
        fixture.nativeElement.querySelector(
            `[role="switch"][aria-labelledby="${name}-label"]`
        ) as HTMLButtonElement;
    const isOn = (name: string) => toggle(name).getAttribute('aria-checked') === 'true';

    describe('theme', () => {
        const radios = () =>
            Array.from(
                fixture.nativeElement.querySelectorAll(
                    'input[name="theme"]'
                ) as NodeListOf<HTMLInputElement>
            );
        const labels = () => radios().map((r) => r.closest('label')!.textContent!.trim());
        const checked = () => radios().find((r) => r.checked)?.value;

        it('offers Dark, Light and System as radio buttons in a group named by its heading', () => {
            create();

            expect(labels()).toEqual(['Dark', 'Light', 'System']);
            const group = fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement;
            const heading = fixture.nativeElement.querySelector(
                '#' + group.getAttribute('aria-labelledby')
            ) as HTMLElement;
            expect(heading.tagName).toBe('H3');
            expect(heading.textContent).toBe('Theme');
        });

        it('has Dark chosen to begin with', () => {
            create();

            expect(checked()).toBe('dark');
        });

        // The change is applied inside a view transition, a frame or so after the click
        it('saves the theme picked', async () => {
            create();

            radios()[1].click();
            await vi.waitFor(() => expect(settings.theme()).toBe('light'));
            fixture.detectChanges();

            expect(checked()).toBe('light');
            expect(JSON.parse(localStorage.getItem('settings')!).theme).toBe('light');
        });

        it('fades between themes with a view transition, and slides the highlight across', async () => {
            const startViewTransition = vi.spyOn(document, 'startViewTransition');
            create();
            const thumb = () =>
                (
                    fixture.nativeElement.querySelector('.segmented__thumb') as HTMLElement
                ).style.getPropertyValue('--slide-at');
            expect(thumb()).toBe('0');

            radios()[2].click();
            await vi.waitFor(() => expect(settings.theme()).toBe('system'));
            fixture.detectChanges();

            expect(startViewTransition).toHaveBeenCalledTimes(1);
            expect(thumb()).toBe('2');
            const chosen = fixture.nativeElement.querySelector('.segmented__option--chosen');
            expect(chosen.textContent.trim()).toBe('System');
        });

        it('copes with a second choice made mid-fade, keeping the last one', async () => {
            create();

            radios()[1].click();
            radios()[2].click();
            await vi.waitFor(() => expect(settings.theme()).toBe('system'));
            await vi.waitFor(() =>
                expect(document.documentElement.classList).not.toContain('theme-switching')
            );
        });

        it('changes the theme at once, with no fade, when reduced motion is on', () => {
            fakeReducedMotion(true);
            const startViewTransition = vi.spyOn(document, 'startViewTransition');
            create();

            radios()[1].click();

            expect(settings.theme()).toBe('light');
            expect(startViewTransition).not.toHaveBeenCalled();
        });

        it('shows the saved theme', () => {
            settings.update({ theme: 'system' });
            create();

            expect(checked()).toBe('system');
        });
    });

    it('shows the saved settings', () => {
        settings.update({ sound: false });
        create();

        expect(isOn('sound')).toBe(false);
    });

    it('turns sound off and on, and saves it', () => {
        create();
        expect(isOn('sound')).toBe(true);

        toggle('sound').click();
        fixture.detectChanges();

        expect(isOn('sound')).toBe(false);
        expect(settings.sound()).toBe(false);
        expect(JSON.parse(localStorage.getItem('settings')!).sound).toBe(false);
    });

    it('explains each switch to screen readers', () => {
        create();
        const hint = fixture.nativeElement.querySelector(
            `#${toggle('sound').getAttribute('aria-describedby')}`
        );

        expect(hint.textContent).toContain('Beeps as each phase starts');
    });

    it('has countdown beeps on to begin with, and turns them off', () => {
        create();
        expect(isOn('countdown')).toBe(true);

        toggle('countdown').click();
        fixture.detectChanges();

        expect(settings.countdownBeeps()).toBe(false);
        expect(isOn('countdown')).toBe(false);
    });

    it('waits for Start after long rests to begin with, and stops waiting', () => {
        create();
        expect(isOn('wait')).toBe(true);

        toggle('wait').click();
        fixture.detectChanges();

        expect(settings.waitToStart()).toBe(false);
        expect(isOn('wait')).toBe(false);
    });

    it('turns vibration off where the device can vibrate', () => {
        Object.defineProperty(TestBed.inject(AlarmService), 'canVibrate', { value: true });
        create();

        toggle('vibration').click();
        fixture.detectChanges();

        expect(settings.vibration()).toBe(false);
    });

    it("disables vibration, and says why, where the device can't vibrate", () => {
        Object.defineProperty(TestBed.inject(AlarmService), 'canVibrate', { value: false });
        create();

        expect(toggle('vibration').disabled).toBe(true);
        expect(isOn('vibration')).toBe(false);
        expect(fixture.nativeElement.textContent).toContain("This device can't vibrate");
    });

    it('has Haptics only in the apps, to turn off (SET-9)', () => {
        create();
        expect(fixture.nativeElement.querySelector('#haptics-label')).toBeNull();
        fixture.destroy();

        Object.defineProperty(TestBed.inject(HapticFeedback), 'supported', { value: true });
        create();
        expect(isOn('haptics')).toBe(true);
        toggle('haptics').click();
        fixture.detectChanges();
        expect(settings.haptics()).toBe(false);
    });

    it('plays each alarm sound from its Play button, saying so while it plays', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        create();
        const play = fixture.nativeElement.querySelector(
            'button[aria-label="Play the rest alarm"]'
        ) as HTMLButtonElement;
        const status = () =>
            (play.parentElement!.querySelector('[role="status"]') as HTMLElement).textContent;

        expect(play.textContent!.trim()).toBe('Play');
        play.click();
        await vi.waitFor(() => expect(audio.scheduledNotes().length).toBe(1));
        fixture.detectChanges();

        // The rest alarm's one low note, Playing while it lasts, and read out
        expect(audio.scheduledNotes()).toEqual([expect.stringMatching(/^440@/)]);
        expect(play.textContent!.trim()).toBe('Playing');
        expect(status()).toBe('Playing the rest alarm');

        vi.advanceTimersByTime(800);
        fixture.detectChanges();
        expect(play.textContent!.trim()).toBe('Play');
        expect(status()).toBe('');
        vi.useRealTimers();
    });

    it("says No sound where the browser won't play it", async () => {
        audio.allowResume = false;
        create();
        const play = fixture.nativeElement.querySelector(
            'button[aria-label="Play the timed alarm"]'
        ) as HTMLButtonElement;

        play.click();
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(play.textContent!.trim()).toBe('No sound');
        });
        expect(play.parentElement!.querySelector('[role="status"]')!.textContent).toBe(
            "This browser couldn't play the sound."
        );
    });

    it('colours Timed and Rest as the ring does, and says Timed starts rep steps too', () => {
        create();
        const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');

        expect(fixture.nativeElement.querySelector('.settings__phase--work')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.settings__phase--rest')).not.toBeNull();
        expect(text).toContain('Two short high beeps, as a timed or rep step starts');
    });

    it('turns Countdown beeps off, saying it needs Sound, while Sound is off', () => {
        create();
        expect(isOn('countdown')).toBe(true);

        toggle('sound').click();
        fixture.detectChanges();

        expect(toggle('countdown').disabled).toBe(true);
        expect(isOn('countdown')).toBe(false);
        expect(fixture.nativeElement.querySelector('#countdown-hint').textContent.trim()).toBe(
            'Needs Sound on'
        );
        // Still kept on, for when Sound is
        expect(settings.countdownBeeps()).toBe(true);
    });

    it('offers a preview of the work, rest, finish and countdown alarms', () => {
        create();
        const labels = Array.from(
            fixture.nativeElement.querySelectorAll('.alarm-preview') as NodeListOf<HTMLElement>
        ).map((b) => b.getAttribute('aria-label'));

        expect(labels).toEqual([
            'Play the timed alarm',
            'Play the rest alarm',
            'Play the finish alarm',
            'Play the countdown alarm',
        ]);
    });

    it('goes back to Account, where it was opened from', () => {
        create();
        const back = fixture.nativeElement.querySelector('.back-link') as HTMLAnchorElement;

        expect(back.getAttribute('href')).toBe('/account');
        expect(back.textContent).toContain('You');
    });

    describe('keep screen on', () => {
        /** As if the browser does, or doesn't, have the Screen Wake Lock API. */
        const supported = (value: boolean) =>
            Object.defineProperty(TestBed.inject(KeepAwakeService), 'supported', { value });

        it('is on to begin with, and saves being turned off', () => {
            supported(true);
            create();
            expect(isOn('screen')).toBe(true);

            toggle('screen').click();
            fixture.detectChanges();

            expect(settings.keepScreenOn()).toBe(false);
            expect(isOn('screen')).toBe(false);
        });

        it('says the beeps keep going locked in the iPhone app', () => {
            const player = {
                schedule: async () => {},
                cancel: async () => {},
                play: async () => {},
            };
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [
                    provideFakeAudioContext(audio),
                    { provide: NATIVE_ALARMS, useValue: player },
                ],
            });
            supported(true);
            create();

            expect(fixture.nativeElement.textContent).toContain(
                'So you can see the timer. The beeps keep going if the phone locks'
            );
        });

        it("says so, and can't be turned on, where the browser can't keep the screen on", () => {
            supported(false);
            create();

            expect(toggle('screen').disabled).toBe(true);
            expect(isOn('screen')).toBe(false);
            expect(fixture.nativeElement.textContent).toContain(
                "This browser can't keep the screen on, so the beeps stop if the phone locks"
            );
        });
    });

    describe('each side (BLD-10)', () => {
        const sides = () =>
            Array.from(
                fixture.nativeElement.querySelectorAll(
                    'input[name="eachSideFirst"]'
                ) as NodeListOf<HTMLInputElement>
            );
        const switchWheel = () =>
            fixture.nativeElement.querySelector(
                '.settings__switch-sides [role="spinbutton"]'
            ) as HTMLElement;

        it('starts with the left side, and picks the right', () => {
            create();

            expect(sides().map((r) => r.closest('label')!.textContent!.trim())).toEqual([
                'Left',
                'Right',
            ]);
            expect(sides().find((r) => r.checked)?.value).toBe('left');
            sides()[1].click();
            fixture.detectChanges();
            expect(TestBed.inject(SettingsStore).eachSideFirst()).toBe('right');
        });

        it('switches sides for 5 seconds to begin with, or for as long as is picked, or not', () => {
            create();

            expect(switchWheel().getAttribute('aria-valuetext')).toBe('5 seconds');
            (
                fixture.nativeElement.querySelector(
                    '.settings__switch-sides [data-value="0"]'
                ) as HTMLElement
            ).click();
            fixture.detectChanges();
            expect(TestBed.inject(SettingsStore).switchSidesSeconds()).toBe(0);
            expect(switchWheel().getAttribute('aria-valuetext')).toBe('Off');
        });
    });
});
