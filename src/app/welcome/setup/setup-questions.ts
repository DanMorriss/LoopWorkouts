import { equipmentAt, TRAIN_AT_CHOICES, TrainAt } from '../../models/exercise';
import { DEFAULT_WEEKLY_SETS, TrainingGoal } from '../../models/muscle-balance';
import { SettingsStore } from '../../shared/state/settings-store.service';

/**
 * The setup's questions (NAV-4), in the order they're asked. The sets a week each muscle aims
 * at isn't one (until 2026-11-24 it was, third): the goal starts it at its usual number, and
 * it's on You, under Profile, for anyone who wants another. From 2026-12-03 to 2026-12-21, four
 * more planned the week (days a week, which days, stretch days and the plan); now the setup
 * ends on a first workout, and a plan is for those who go looking for one.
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
] as const;
export type Step = (typeof QUESTIONS)[number];

/** Where the setup starts you training, until another's picked. */
const DEFAULT_TRAIN_AT: TrainAt = 'home';

/**
 * Every question starts on an answer, suggested where nothing's been picked (since
 * 2026-12-03), so the setup can be gone through with Next. Most are settings with a default;
 * this is kept as Next is pressed on `step`: At home, if where you train isn't picked.
 */
export function keepSuggested(step: Step, settings: SettingsStore) {
    if (step === 'where' && settings.trainAt() === null) {
        const mine = settings.myEquipment();
        settings.update({
            trainAt: DEFAULT_TRAIN_AT,
            myEquipment: equipmentAt(DEFAULT_TRAIN_AT, null, mine),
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
    };
}
