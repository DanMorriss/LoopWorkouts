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
import { BuiltInPlan, trainingDays } from '../../models/built-in-plans';
import { bodyWeightHint } from '../../models/calories';
import { likelyWeightUnit, MAX_NAME_LENGTH } from '../../models/profile';
import { Workout } from '../../models/workout';
import { BodyMapComponent } from '../../shared/components/body-map/body-map.component';
import { CanTrainOnComponent } from '../../shared/components/can-train-on/can-train-on.component';
import { WeightFieldComponent } from '../../shared/components/weight-field/weight-field.component';
import { injectStartWorkout } from '../../shared/run/start-workout';
import { PlanStore } from '../../shared/state/plan-store.service';
import { ReadyMadePlans } from '../../shared/state/ready-made-plans.service';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { SyncStarter } from '../../sync/sync-starter.service';
import { SETUP_KEY } from '../welcome-first';
import { UndoService } from '../../shared/undo/undo.service';
import { TourService } from '../../tour/tour.service';
import { EquipmentChipsComponent } from '../../shared/components/equipment-chips/equipment-chips.component';
import { PlansForYouComponent } from '../../plan/plans-for-you/plans-for-you.component';
import {
    choiceQuestions,
    DEFAULT_DAYS_A_WEEK,
    PLAN_QUESTIONS,
    QUESTIONS,
    Step,
} from './setup-questions';
import { allSet, allSetText, plannedWeek } from './setup-week';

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
 * weight (with one), your body weight for calories (CAL-2) if you like, and then your week:
 * how many days, which, whether to stretch on rest days, and the ready-made plan that fits,
 * used in one tap (since 2026-12-03). One question at a time; then Today, or, with training
 * today, the offer to start it now. Each answer is saved as it's picked, and so is the question
 * it's on, so leaving part way keeps them and coming back picks up there. Signed in, it first
 * waits for the account's profile: one set up on another device is taken, and nothing's
 * asked; an account with a plan already isn't asked for a week.
 */
@Component({
    selector: 'app-setup',
    imports: [
        BodyMapComponent,
        CanTrainOnComponent,
        EquipmentChipsComponent,
        PlansForYouComponent,
        WeightFieldComponent,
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
    private readonly planStore = inject(PlanStore);
    private readonly readyMade = inject(ReadyMadePlans);
    private readonly workouts = inject(WorkoutStore);
    /** Starts today's workout, from the setup's last screen. */
    protected readonly startNow = injectStartWorkout();

    private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

    /** Waiting for the account's profile, or asking (already, if it's come back part way). */
    protected readonly checking = signal(
        localStorage.getItem(AUTH_STORAGE_KEY) !== null && savedStep() === null
    );
    protected readonly step = signal<Step>(savedStep() ?? 'name');

    /** Whether to plan the week: not for an account with a plan already. Decided as it asks. */
    private readonly planning = signal(true);
    /**
     * The questions to ask: your kettlebell's weight only with a kettlebell, and the week only
     * with nothing planned.
     */
    private readonly questions = computed(() =>
        QUESTIONS.filter(
            (question) =>
                (question !== 'kettlebell' || this.settings.myEquipment().includes('kettlebell')) &&
                (this.planning() || !PLAN_QUESTIONS.includes(question))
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

    /** The days a week asked for, or those it starts on. */
    protected readonly daysAWeek = computed(() => this.settings.daysAWeek() ?? DEFAULT_DAYS_A_WEEK);
    /** Fewer days picked than that, but some: pressing Next then says so. */
    private readonly tooFewDays = computed(() => {
        const picked = this.settings.canTrainOn().length;
        return picked > 0 && picked < this.daysAWeek();
    });
    private readonly triedNext = signal(false);
    protected readonly daysProblem = computed(() =>
        this.triedNext() && this.tooFewDays()
            ? `Pick at least ${this.daysAWeek()} days, or none.`
            : ''
    );

    /** The plans for your answers, best first. */
    protected readonly plans = this.readyMade.forYou;
    /** When the best plan trains other than the days a week asked for: there's none that does. */
    protected readonly plansNote = computed(() => {
        const best = this.plans()[0];
        const days = best ? trainingDays(best).length : this.daysAWeek();
        return days === this.daysAWeek()
            ? ''
            : `There's no ${this.daysAWeek()}-day plan for your equipment yet, so here are ${days}-day ones.`;
    });

    /** Today's workout, once the week's planned with training today: offered to start now. */
    protected readonly today = signal<Workout | null>(null);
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
        } else if (step === 'days') {
            // As it's shown, so the plans go by it
            this.settings.update({ daysAWeek: this.daysAWeek() });
        } else if (step === 'which-days' && this.tooFewDays()) {
            this.triedNext.set(true);
            return;
        }
        const questions = this.questions();
        const after = questions[questions.indexOf(step) + 1];
        if (after) {
            this.go(after);
        } else {
            void this.finish({ allSet: true });
        }
    }

    protected back() {
        const questions = this.questions();
        const at = questions.indexOf(this.step());
        this.go(at > 0 ? questions[at - 1] : 'name');
    }

    /**
     * A plan picked on the last question: the week's planned with it, and the setup's done.
     * With training today, it's offered to start now; else on to Today, saying what's first.
     */
    protected usePlan(plan: BuiltInPlan) {
        this.readyMade.use(plan);
        this.done();
        const { today, message } = plannedWeek(
            plan,
            this.settings.name(),
            (id) => this.workouts.findAnyWorkout(id),
            Date.now()
        );
        if (today) {
            this.today.set(today);
            this.focusHeading();
        } else {
            void this.toToday(message);
        }
    }

    protected later() {
        void this.toToday(allSetText(this.settings.name()));
    }

    /**
     * Done (or skipped): not asked again, by this device or, signed in, any other, and on to
     * Today. Answered to the end, Today says so in the bar at the bottom, by name. Today
     * doesn't offer the tour as well this time (NAV-8): its first ask is a week to start with.
     */
    protected async finish({ allSet = false } = {}) {
        this.checking.set(false);
        this.done();
        await this.toToday(allSet ? allSetText(this.settings.name()) : '');
    }

    private done() {
        this.settings.keepProfile();
        this.tour.holdOffer();
        localStorage.removeItem(SETUP_KEY);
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
        // An account with a plan already keeps it, unasked
        this.planning.set(!this.planStore.hasPlan());
        const step = this.step();
        this.go(this.questions().includes(step) ? step : this.questions()[0]);
    }

    /** On to a question, kept so that coming back part way (after a call, say) opens it again. */
    private go(step: Step) {
        this.step.set(step);
        this.triedNext.set(false);
        localStorage.setItem(SETUP_KEY, step);
        this.focusHeading();
    }

    /** Each question's heading takes focus, so it's read out, as a new page's would be. */
    private focusHeading() {
        afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
    }
}
