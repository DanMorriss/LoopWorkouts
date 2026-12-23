import { ParamMap } from '@angular/router';

/** Progress's tabs, in order, as its address has them: `/history?tab=time`. */
export const PROGRESS_TABS = ['bests', 'time', 'muscles', 'exercises', 'log'] as const;

/**
 * The tab an address opens Progress on: the one it names, the log for a run to show there
 * (`?run=`, `?note=`), the exercises for one of theirs (`?exercise=`), or else the bests.
 */
export function tabFrom(params: ParamMap): number {
    if (params.has('run') || params.has('note')) {
        return PROGRESS_TABS.indexOf('log');
    }
    if (params.has('exercise')) {
        return PROGRESS_TABS.indexOf('exercises');
    }
    return Math.max(0, (PROGRESS_TABS as readonly (string | null)[]).indexOf(params.get('tab')));
}
