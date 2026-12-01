import { Component, inject, signal } from '@angular/core';
import { DeviceDataService } from '../../state/device-data.service';
import { AskFirstComponent } from '../ask-first/ask-first.component';

/**
 * Clear this device (SYN-9), on You → Your data. It can't be undone, so it asks first
 * (AskFirstComponent), with Clear everything and Cancel.
 */
@Component({
    selector: 'app-clear-device',
    imports: [AskFirstComponent],
    template: `
        <app-ask-first
            label="Clear this device"
            action="Clear everything"
            warningId="clear-device-warning"
            [busy]="clearing()"
            (confirmed)="clear()"
        >
            This removes your workouts, history, exercises and settings from this device. It can't
            be undone, so export a backup first to keep them.
        </app-ask-first>
    `,
    styles: `
        :host {
            display: block;
        }
    `,
})
export class ClearDeviceComponent {
    private readonly device = inject(DeviceDataService);

    protected readonly clearing = signal(false);

    protected async clear() {
        this.clearing.set(true);
        await this.device.clear();
    }
}
