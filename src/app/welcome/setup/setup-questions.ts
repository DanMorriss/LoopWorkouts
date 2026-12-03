import { equipmentAt, TRAIN_AT_CHOICES, TrainAt } from '../../models/exercise';
import { DEFAULT_WEEKLY_SETS, TrainingGoal } from '../../models/muscle-balance';
import { PLAN_DAYS_A_WEEK } from '../../models/plan';
import { SettingsStore } from '../../shared/state/settings-store.service';

/**
 * The setup's questions (NAV-4), in the order they're asked. The sets a week each muscle aims
 * at isn't one (until 2026-11-24 it was, third): the goal starts it at its usual number, and
 * it's on You, under Profile, for anyone who wants another. The last four (since 2026-12-03)
 * plan the week, so Today has one ready.
 */
export const QUESTIONS = [
    'name',
    'goal',
    'where',
    'equipment',
    'body',
    'units',
    'kettlebell',
    'weight',
    'days',
    'which-days',
    'stretch',
    'week',
] as const;
export type Step = (typeof QUESTIONS)[number];

/** The questions that plan the week: not asked when there's a plan already (from the account). */
export const PLAN_QUESTIONS: readonly Step[] = ['days', 'which-days', 'stretch', 'week'];

/** The days a week the setup starts on, until another's picked. */
export const DEFAULT_DAYS_A_WEEK = PLAN_DAYS_A_WEEK[0];

/** Where the setup starts you training, until another's picked. */
const DEFAULT_TRAIN_AT: TrainAt = 'home';

/** The days suggested for a number of days a week, from 0 for Monday, with rest between. */
function suggestedDays(daysAWeek: number): number[] {
    return daysAWeek === 4 ? [0, 1, 3, 4] : [0, 2, 4];
}

/**
 * Every question starts on an answer, suggested where nothing's been picked (since
 * 2026-12-03), so the setup can be gone through with Next. Most are settings with a default;
 * these are kept as Next is pressed on `step`: At home, if where you train isn't picked, and,
 * on the days a week, those days, and the days suggested for them unless others are picked.
 */
export function keepSuggested(step: Step, settings: SettingsStore) {
    if (step === 'where' && settings.trainAt() === null) {
        const mine = settings.myEquipment();
        settings.update({
            trainAt: DEFAULT_TRAIN_AT,
            myEquipment: equipmentAt(DEFAULT_TRAIN_AT, null, mine),
        });
    } else if (step === 'days') {
        const days = settings.daysAWeek() ?? DEFAULT_DAYS_A_WEEK;
        const picked = settings.canTrainOn().join();
        const suggested =
            !picked || PLAN_DAYS_A_WEEK.some((count) => suggestedDays(count).join() === picked);
        settings.update({
            daysAWeek: days,
            ...(suggested ? { canTrainOn: suggestedDays(days) } : {}),
        });
    }
}

/** One answer to a question of choices: shown as a card, picked as it's pressed. */
export interface SetupOption {
    id: string;
    label: string;
    hint?: string;
    picked: () => boolean;
    pick: () => void;
}

/** A question answered by picking one of its options (a radio group). */
export interface ChoiceQuestion {
    heading: string;
    hint: string;
    options: SetupOption[];
    /** Short options, side by side. */
    row?: boolean;
}

/** The questions answered by picking one option, each saved as it's picked. */
export function choiceQuestions(settings: SettingsStore): Partial<Record<Step, ChoiceQuestion>> {
    const goal = (value: TrainingGoal, label: string, hint: string): SetupOption => ({
        id: value,
        label,
        hint: `${hint}: at least ${DEFAULT_WEEKLY_SETS[value]} sets a week on each muscle.`,
        picked: () => settings.trainingGoal() === value,
        pick: () => settings.update({ trainingGoal: value }),
    });
    const where: Record<TrainAt, { label: string; hint: string }> = {
        home: { label: 'At home', hint: 'With what you have, or nothing at all.' },
        gym: { label: 'At a gym', hint: "With the gym's equipment." },
        both: { label: 'Both', hint: 'At home some days, the gym on others.' },
    };
    return {
        goal: {
            heading: 'What do you train for?',
            hint: 'It sets how many sets a week each muscle aims at. Change it any time on You, under Profile.',
            options: [
                goal('muscle', 'Muscle', 'Get stronger and build muscle'),
                goal('fitness', 'Fitness', 'Stay fit and active'),
            ],
        },
        where: {
            heading: 'Where do you train?',
            hint: 'At a gym, its equipment is picked for you next.',
            options: TRAIN_AT_CHOICES.map((at) => ({
                id: at,
                ...where[at],
                picked: () => (settings.trainAt() ?? DEFAULT_TRAIN_AT) === at,
                pick: () =>
                    settings.update({
                        trainAt: at,
                        myEquipment: equipmentAt(at, settings.trainAt(), settings.myEquipment()),
                    }),
            })),
        },
        body: {
            heading: 'Which body should the muscle maps show?',
            hint: "The figure that shows which muscles you've worked.",
            row: true,
            options: (['male', 'female'] as const).map((figure) => ({
                id: figure,
                label: figure === 'male' ? 'Male' : 'Female',
                picked: () => settings.bodyFigure() === figure,
                pick: () => settings.update({ bodyFigure: figure }),
            })),
        },
        units: {
            heading: 'Do you lift in kilograms or pounds?',
            hint: 'Switching later loses nothing.',
            options: (['kg', 'lb'] as const).map((unit) => ({
                id: unit,
                label: unit === 'kg' ? 'Kilograms (kg)' : 'Pounds (lb)',
                picked: () => settings.weightUnit() === unit,
                pick: () => settings.update({ weightUnit: unit }),
            })),
        },
        days: {
            heading: 'How many days a week would you like to train?',
            hint: 'Your plan has this many days of training, and rest days between.',
            row: true,
            options: PLAN_DAYS_A_WEEK.map((days) => ({
                id: String(days),
                label: `${days} days`,
                hint:
                    days === 3
                        ? 'A good start, with a rest day after each.'
                        : 'More training, still with rest days.',
                picked: () => (settings.daysAWeek() ?? DEFAULT_DAYS_A_WEEK) === days,
                pick: () => settings.update({ daysAWeek: days }),
            })),
        },
        stretch: {
            heading: 'Add stretch days?',
            hint: 'We suggest it: stretching helps you move better and recover between workouts.',
            options: [
                {
                    id: 'yes',
                    label: 'Yes, add stretch days',
                    hint: 'A short stretch on 2 of your rest days. Optional: a stretch you skip is never missed.',
                    picked: () => settings.includeActiveRest(),
                    pick: () => settings.update({ includeActiveRest: true }),
                },
                {
                    id: 'no',
                    label: 'No, just rest',
                    hint: 'Your rest days stay free. You can add a stretch to any day on Plan.',
                    picked: () => !settings.includeActiveRest(),
                    pick: () => settings.update({ includeActiveRest: false }),
                },
            ],
        },
    };
}
