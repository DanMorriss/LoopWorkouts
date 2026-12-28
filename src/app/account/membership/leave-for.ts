import { InjectionToken } from '@angular/core';

/** Goes to a page on another site, in this tab. Tests provide a fake, as it leaves the app. */
export const LEAVE_FOR = new InjectionToken<(url: string) => void>('LEAVE_FOR', {
    providedIn: 'root',
    factory: () => (url) => location.assign(url),
});
