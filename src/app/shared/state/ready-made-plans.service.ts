import { computed, inject, Service } from '@angular/core';
import { BuiltInPlan, plansForYou } from '../../models/built-in-plans';
import { plansForDays } from '../../models/fit-plan';
import { copyPlan } from '../../models/plan';
import { PlanStore } from './plan-store.service';
import { SettingsStore } from './settings-store.service';

/** What the Undo bar says once a ready-made plan is used. */
export function weekPlannedText(plan: BuiltInPlan): string {
    return `Your week is planned: ${plan.title}`;
}

/**
 * Using a ready-made plan (PLN-6): your plan is replaced by its week of ready-made workouts,
 * planned as they are (since 2026-11-06; until then each was copied into your workouts), and
 * the plans to offer.
 */
@Service()
export class ReadyMadePlans {
    private readonly planStore = inject(PlanStore);
    private readonly settings = inject(SettingsStore);

    /**
     * The plans to offer with nothing planned (PLN-7): for your goal and equipment
     * (`plansForYou`), and for the days a week you asked for, those training that many first,
     * then the others made to (`plansForDays`).
     */
    readonly forYou = computed(() =>
        plansForDays(
            plansForYou(this.settings.trainingGoal(), this.settings.myEquipment()),
            this.settings.daysAWeek()
        )
    );

    /** Uses `plan`, and gives what puts back the plan it replaced. */
    use(plan: BuiltInPlan): () => void {
        const before = copyPlan(this.planStore.plan());
        this.planStore.replace(plan.days);
        return () => this.planStore.restore(before);
    }
}
