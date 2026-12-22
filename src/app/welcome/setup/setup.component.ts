import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    Injector,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { AUTH_STORAGE_KEY } from '../../shared/state/auth-storage-key';
import { ConsentService } from '../../account/consent.service';
import { bodyWeightHint } from '../../models/calories';
import { likelyWeightUnit, MAX_NAME_LENGTH } from '../../models/profile';
import { BodyMapComponent } from '../../shared/components/body-map/body-map.component';
import { WeightFieldComponent } from '../../shared/components/weight-field/weight-field.component';
import { injectStartWorkout } from '../../shared/run/start-workout';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { SyncStarter } from '../../sync/sync-starter.service';
import { NAME_ASKED_KEY, SETUP_KEY } from '../welcome-first';
import { UndoService } from '../../shared/undo/undo.service';
import { TourService } from '../../tour/tour.service';
import { EquipmentChipsComponent } from '../../shared/components/equipment-chips/equipment-chips.component';
import { WorkoutWatchComponent } from '../../shared/components/workout-watch/workout-watch.component';
import {
    injectSuggestedWorkouts,
    WorkoutSuggestion,
} from '../../history/suggested-workout/suggested-workouts';
import { choiceQuestions, keepSuggested, QUESTIONS, Step } from './setup-questions';
import { allSet, allSetText } from './all-set';

/** The question being asked when the setup was left, kept in SETUP_KEY, or null for none. */
function savedStep(): Step | null {
    const saved = localStorage.getItem(SETUP_KEY);
    return QUESTIONS.find((question) => question === saved) ?? null;
}

/** How long to wait for the account's profile before asking anyway (offline, say). */
export const PROFILE_WAIT_MS = 8000;

/**
 * The setup (NAV-4), once, after the welcome screen: your name, what you train for, where, the
 * equipment you have, the body the muscle maps show, the units you lift in, your kettlebell's
 * weight (with one), and your body weight for calories (CAL-2) if you like. One question at a
 * time; then, answered to the end, a first workout for your goal and kit, the one Today
 * suggests first (PRG-9), to start now or later (since 2026-12-21; from 2026-12-03 it planned
 * a week). Each answer is saved as it's picked, and so is the question it's on, so leaving part
 * way keeps them and coming back picks up there. Signed in, it first waits for the account's
 * profile: one set up on another device is taken, and nothing's asked.
 */
@Component({
    selector: 'app-setup',
    imports: [
        BodyMapComponent,
        EquipmentChipsComponent,
        WeightFieldComponent,
        WorkoutWatchComponent,
    ],
    templateUrl: './setup.component.html',
    styleUrl: './setup.component.scss',
})
export class SetupComponent {
    protected readonly settings = inject(SettingsStore);
    private readonly undo = inject(UndoService);
    private readonly tour = inject(TourService);
    private readonly starter = inject(SyncStarter);
    private readonly router = inject(Router);
    private readonly document = inject(DOCUMENT);
    private readonly injector = inject(Injector);
    private readonly consent = inject(ConsentService);
    /** Starts the first workout, from the setup's last screen. */
    protected readonly startNow = injectStartWorkout();

    private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

    /** Waiting for the account's profile, or asking (already, if it's come back part way). */
    protected readonly checking = signal(
        localStorage.getItem(AUTH_STORAGE_KEY) !== null && savedStep() === null
    );
    protected readonly step = signal<Step>(savedStep() ?? 'name');

    /** The questions to ask: your kettlebell's weight only with a kettlebell. */
    private readonly questions = computed(() =>
        QUESTIONS.filter(
            (question) =>
                question !== 'kettlebell' || this.settings.myEquipment().includes('kettlebell')
        )
    );
    protected readonly questionCount = computed(() => this.questions().length);
    /** Which question it is, from 1. */
    protected readonly number = computed(() => this.questions().indexOf(this.step()) + 1);
    protected readonly isLast = computed(() => this.number() === this.questionCount());

    /** The question of options being asked, if it's one. */
    protected readonly choice = computed(() => this.choices[this.step()] ?? null);
    private readonly choices = choiceQuestions(this.settings);

    protected readonly maxNameLength = MAX_NAME_LENGTH;
    /** The name as it's typed, saved on Next. */
    protected readonly name = signal(this.settings.name());

    /** Where the body weight's kept: on this device, unless the account has the consent. */
    protected readonly weightHint = computed(() => bodyWeightHint(!!this.consent.weightGiven()));

    /**
     * The first workout to suggest, for the answers given: Today's first suggestion, so the
     * two agree. Null if there's none, as with nothing your kit allows.
     */
    private readonly suggested = injectSuggestedWorkouts({
        restDay: signal(false),
        most: signal(1),
        now: Date.now(),
    });
    /** Shown once every question's answered: the first workout, to start now or later. */
    protected readonly first = signal<WorkoutSuggestion | null>(null);
    protected readonly allSet = computed(() => allSet(this.settings.name()));

    constructor() {
        if (!this.checking()) {
            this.ask();
            return;
        }
        // Signed in: the account may have a profile from another device, which its first
        // sync brings. Taken, nothing's asked; synced without one, or not soon, it's asked
        this.starter.start();
        effect(() => {
            if (!this.checking()) {
                return;
            }
            if (this.settings.hasProfile()) {
                untracked(() => this.finish());
                return;
            }
            const status = this.starter.status();
            if (status.lastSyncedAt !== null || status.problem !== null) {
                untracked(() => this.ask());
            }
        });
        const timer = setTimeout(() => this.checking() && this.ask(), PROFILE_WAIT_MS);
        inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    }

    protected typed(event: Event) {
        this.name.set((event.target as HTMLInputElement).value);
    }

    protected next(event?: Event) {
        event?.preventDefault();
        const step = this.step();
        if (step === 'name') {
            this.settings.update({ name: this.name() });
        } else if (step === 'equipment') {
            // Picked, the lists show what you can do with it; none, they show everything
            this.settings.update({ onlyMyEquipment: this.settings.myEquipment().length > 0 });
        }
        // The answer it shows to start with, as it's shown
        keepSuggested(step, this.settings);
        const questions = this.questions();
        const after = questions[questions.indexOf(step) + 1];
        if (after) {
            this.go(after);
        } else {
            this.offerFirst();
        }
    }

    protected back() {
        const questions = this.questions();
        const at = questions.indexOf(this.step());
        this.go(at > 0 ? questions[at - 1] : 'name');
    }

    /**
     * Answered to the end: done, and a first workout offered to start now or later, with its
     * heading focused. With none to offer, on to Today, saying all's set.
     */
    private offerFirst() {
        const suggestion = this.suggested()[0];
        if (!suggestion) {
            void this.finish({ allSet: true });
            return;
        }
        this.done();
        this.first.set(suggestion);
        this.focusHeading();
    }

    protected later() {
        void this.toToday(allSetText(this.settings.name()));
    }

    /** Skipped: on to Today, which the tour of the app opens on, if this device hasn't had it. */
    protected async skip() {
        await this.finish();
        this.tour.startOnce('app');
    }

    /**
     * Done (or skipped): not asked again, by this device or, signed in, any other, and on to
     * Today. Answered to the end, Today says so in the bar at the bottom, by name, and doesn't
     * offer the tour as well this time (NAV-8): its first ask is a workout to start.
     */
    private async finish({ allSet = false } = {}) {
        this.checking.set(false);
        this.done();
        await this.toToday(allSet ? allSetText(this.settings.name()) : '');
    }

    private done() {
        this.settings.keepProfile();
        this.tour.holdOffer();
        localStorage.removeItem(SETUP_KEY);
        localStorage.setItem(NAME_ASKED_KEY, 'asked');
    }

    private async toToday(message: string) {
        await this.router.navigateByUrl('/home', { replaceUrl: true });
        if (message) {
            this.undo.notify(message);
        }
    }

    private ask() {
        this.checking.set(false);
        // Never set: start from the units most people lift in where the device is set to
        if (!this.settings.hasProfile()) {
            const languages = this.document.defaultView?.navigator.languages ?? [];
            this.settings.update({ weightUnit: likelyWeightUnit(languages) });
        }
        const step = this.step();
        this.go(this.questions().includes(step) ? step : this.questions()[0]);
    }

    /** On to a question, kept so that coming back part way (after a call, say) opens it again. */
    private go(step: Step) {
        this.step.set(step);
        localStorage.setItem(SETUP_KEY, step);
        this.focusHeading();
    }

    /** Each question's heading takes focus, so it's read out, as a new page's would be. */
    private focusHeading() {
        afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
    }
}
