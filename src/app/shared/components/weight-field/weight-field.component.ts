import {
    Component,
    computed,
    ElementRef,
    inject,
    input,
    linkedSignal,
    untracked,
} from '@angular/core';
import {
    bodyWeightIn,
    bodyWeightOptions,
    bodyWeightToKg,
    kettlebellToKg,
    withNoneAt,
    weightIn,
    weightOptions,
    WeightUnit,
} from '../../../models/weight';
import { SettingsStore } from '../../state/settings-store.service';
import { WheelPickerComponent, WheelPickerOption } from '../wheel-picker/wheel-picker.component';

/** What a weight field is for: your body weight (CAL-2), or your kettlebell's (PRG-14). */
export type WeightFieldKind = 'body' | 'kettlebell';

/** How each kind is offered, read, shown and kept, and where an unset one's wheel starts. */
const KINDS = {
    body: {
        options: bodyWeightOptions,
        shown: bodyWeightIn,
        toKg: bodyWeightToKg,
        setting: 'bodyWeight',
        startsAt: { kg: 70, lb: 155 },
    },
    kettlebell: {
        options: weightOptions,
        shown: weightIn,
        toKg: kettlebellToKg,
        setting: 'kettlebellWeight',
        startsAt: { kg: 16, lb: 35 },
    },
} as const satisfies Record<
    WeightFieldKind,
    {
        options: (unit: WeightUnit) => WheelPickerOption[];
        shown: (kg: number, unit: WeightUnit) => number;
        toKg: (value: number, unit: WeightUnit) => number | null;
        setting: 'bodyWeight' | 'kettlebellWeight';
        startsAt: Record<WeightUnit, number>;
    }
>;

/**
 * A weight on a wheel, on Profile, in the setup and on the workout summary, in the unit you lift
 * in: your body weight (CAL-2) or your kettlebell's (PRG-14). Saved as it's turned, and none at
 * "–". With none yet, "–" is in among the weights by a usual one, so it's a short turn to yours;
 * next time it's at the top. The label is what's put inside it.
 */
@Component({
    selector: 'app-weight-field',
    imports: [WheelPickerComponent],
    template: `
        <span class="weight-field__name" [id]="kind() + '-weight-label'">
            <ng-content />
            <span class="sr-only"> in {{ unitWord() }}</span>
        </span>
        <app-wheel-picker
            class="weight-field__wheel"
            [value]="shown()"
            (valueChange)="save($event)"
            [options]="options()"
            [labelledBy]="kind() + '-weight-label'"
            [describedBy]="describedBy()"
            (keydown.enter)="submit()"
        />
    `,
    styles: `
        @use 'switch-row' as *;

        // A row, as Settings' wheels are: the name at the left, the wheel at the right
        :host {
            @include switch-row;
        }

        .weight-field__name {
            @include switch-row-text;
            @include switch-row-name;
        }

        .weight-field__wheel {
            flex: none;
            width: 7.5rem;
        }
    `,
})
export class WeightFieldComponent {
    private readonly settings = inject(SettingsStore);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    readonly kind = input.required<WeightFieldKind>();
    /** The id of the hint under it, if any. */
    readonly describedBy = input<string>();

    private readonly unit = this.settings.weightUnit;
    protected readonly unitWord = computed(() => (this.unit() === 'kg' ? 'kilograms' : 'pounds'));
    /** As shown in the unit, or 0 for none. */
    protected readonly shown = computed(() => {
        const { setting, shown } = KINDS[this.kind()];
        const kg = this.settings[setting]();
        return kg === null ? 0 : shown(kg, this.unit());
    });

    /** Whether there was none to begin with; its place on the wheel stays as it's turned. */
    private readonly beganUnset = computed(() => {
        const { setting } = KINDS[this.kind()];
        return untracked(this.settings[setting]) === null;
    });

    /**
     * Weights between the wheel's steps that it's had to show, e.g. 72.3 kg typed before it was
     * a wheel, or 159.8 lb from kilograms. Kept once turned off, so the rows don't shift.
     */
    private readonly between = linkedSignal<{ unit: WeightUnit; shown: number }, number[]>({
        source: () => ({ unit: this.unit(), shown: this.shown() }),
        computation: ({ unit, shown }, previous) => {
            const kept = previous?.source.unit === unit ? previous.value : [];
            const offered = KINDS[this.kind()].options(unit).some((o) => o.value === shown);
            return offered || kept.includes(shown) ? kept : [...kept, shown];
        },
    });

    protected readonly options = computed((): WheelPickerOption[] => {
        const unit = this.unit();
        const { options, startsAt } = KINDS[this.kind()];
        const extra = this.between().map((value) => ({ value, label: String(value) }));
        const all = [...options(unit), ...extra].sort((a, b) => a.value - b.value);
        return (this.beganUnset() ? withNoneAt(startsAt[unit], all) : all).map((option) =>
            option.value === 0 ? option : { ...option, label: `${option.label} ${unit}` }
        );
    });

    /** Focuses its wheel, e.g. as the summary's Add your weight to see calories shows it. */
    focus() {
        this.host.querySelector<HTMLElement>('[role="spinbutton"]')?.focus();
    }

    protected save(value: number) {
        const { toKg, setting } = KINDS[this.kind()];
        this.settings.update({ [setting]: value === 0 ? null : toKg(value, this.unit()) });
    }

    /** Enter goes on to the next question in the setup, as in a box. */
    protected submit() {
        this.host.closest('form')?.requestSubmit();
    }
}
