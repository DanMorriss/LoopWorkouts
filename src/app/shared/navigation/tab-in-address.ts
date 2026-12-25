import { inject, linkedSignal, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';

/** The tab a page is on, by its place among its tabs, and showing another. */
export interface TabInAddress {
    readonly tab: Signal<number>;
    show(tab: number): void;
}

/** The place in `names` of the tab an address names (`?tab=time`), or the first. */
export function namedTab(names: readonly string[], params: ParamMap): number {
    return Math.max(0, names.indexOf(params.get('tab') ?? ''));
}

/**
 * Keeps the tab chosen on a page in its address (`?tab=<name>`, nothing for the first), in
 * place of the last, so coming back to the page comes back to the tab. The rest of the address
 * is dropped as a tab's chosen, or kept with `keepRest`; `tabFrom` is the tab an address opens
 * on, if it's more than the one it names. Call it where `inject()` works.
 */
export function injectTabInAddress(
    names: readonly string[],
    {
        keepRest = false,
        tabFrom = (params: ParamMap) => namedTab(names, params),
    }: { keepRest?: boolean; tabFrom?: (params: ParamMap) => number } = {}
): TabInAddress {
    const router = inject(Router);
    const route = inject(ActivatedRoute);
    const params = toSignal(route.queryParamMap, { initialValue: route.snapshot.queryParamMap });
    const tab = linkedSignal(() => tabFrom(params()));
    return {
        tab: tab.asReadonly(),
        show: (index) => {
            tab.set(index);
            void router.navigate([], {
                relativeTo: route,
                queryParams: { tab: index === 0 ? null : names[index] },
                queryParamsHandling: keepRest ? 'merge' : 'replace',
                replaceUrl: true,
            });
        },
    };
}
