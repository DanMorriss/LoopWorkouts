import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RollingNumberComponent } from '../../../../shared/components/rolling-number/rolling-number.component';
import { injectSeen } from '../../../../shared/seen';
import { BestLine, dateFormatFor } from '../../../progress-format';

/**
 * An exercise's personal bests (PRG-4), two to a row, each with when it was set. Their numbers
 * roll into place the first time they're seen.
 */
@Component({
    selector: 'app-progress-bests',
    imports: [DatePipe, RollingNumberComponent],
    templateUrl: './progress-bests.component.html',
    styleUrl: './progress-bests.component.scss',
})
export class ProgressBestsComponent {
    readonly bests = input.required<readonly BestLine[]>();

    protected readonly seen = injectSeen(0.4);
    protected readonly dateFormat = dateFormatFor;
}
