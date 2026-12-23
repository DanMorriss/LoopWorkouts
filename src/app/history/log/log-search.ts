import { HistoryEntry } from '../../models/history';
import { entryName } from '../history-format';

/**
 * The workouts in the log that match what's typed: every word of it in the workout's title or
 * an exercise done in it, by the name it ran with or (`nameOf`) the one it has now, any case.
 * All of them for nothing typed.
 */
export function searchLog(
    entries: readonly HistoryEntry[],
    query: string,
    nameOf: (exerciseId: string) => string | undefined
): readonly HistoryEntry[] {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
        return entries;
    }
    return entries.filter((entry) => {
        const names = [
            entryName(entry),
            ...(entry.sets ?? []).flatMap((set) => [
                set.name,
                ...(set.exerciseId ? [nameOf(set.exerciseId) ?? ''] : []),
            ]),
        ]
            .join('\n')
            .toLocaleLowerCase();
        return words.every((word) => names.includes(word));
    });
}
