import { MuscleGroup, muscleList } from './exercise';

/** The most muscles a reason names, so it's read at a glance. */
const MOST_NAMED = 3;

/** A workout suggested, with its main muscles, the least trained first. */
export interface SuggestedMuscles {
    title: string;
    muscles: readonly MuscleGroup[];
}

/**
 * Why each workout suggested is (PRG-9), without its full stop: "It works your Chest, which you
 * haven't trained in the last 7 days". One that would only repeat a reason given before it says
 * how it differs from the last workout given it instead: "Like Push, it works your Chest, with
 * more for your Triceps".
 */
export function suggestionReasons(
    suggested: readonly SuggestedMuscles[],
    /** Whether a muscle's had a set in the last seven days. */
    trained: (muscle: MuscleGroup) => boolean
): string[] {
    const given = new Map<string, SuggestedMuscles>();
    return suggested.map((suggestion) => {
        const named = suggestion.muscles.slice(0, MOST_NAMED);
        const which = named.some(trained)
            ? `which you've trained least in the last 7 days`
            : `which you haven't trained in the last 7 days`;
        const reason = `It works your ${muscleList(named)}, ${which}`;
        const before = given.get(reason);
        given.set(reason, suggestion);
        return before ? comparedWith(before, suggestion, named) : reason;
    });
}

/** "More" and "less", as a muscle one has as main the other may still work, as supporting. */
function comparedWith(
    before: SuggestedMuscles,
    { muscles }: SuggestedMuscles,
    named: readonly MuscleGroup[]
): string {
    const title = before.title.trim() || 'the one before';
    const more = muscles.filter((muscle) => !before.muscles.includes(muscle));
    const less = before.muscles.filter((muscle) => !muscles.includes(muscle));
    if (!more.length && !less.length) {
        return `It works the same main muscles as ${title}`;
    }
    const difference = more.length
        ? `more for your ${muscleList(more.slice(0, MOST_NAMED))}`
        : `less for your ${muscleList(less.slice(0, MOST_NAMED))}`;
    return `Like ${title}, it works your ${muscleList(named)}, with ${difference}`;
}
