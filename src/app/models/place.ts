import { canDoWith, Equipment, EQUIPMENT_CHOICES, EquipmentNeed, GYM_EQUIPMENT } from './exercise';

/**
 * Where a workout or an exercise can be done: with what people have at home, or only with a
 * gym's kit (LIB-12, EXR-6).
 */
export type Place = 'home' | 'gym';

export const PLACE_CHOICES: readonly { value: Place; label: string }[] = [
    { value: 'home', label: 'At home' },
    { value: 'gym', label: 'Gym' },
];

/** What people can have at home: everything but a gym's kit. */
const HOME_KIT = EQUIPMENT_CHOICES.filter((piece) => !GYM_EQUIPMENT.includes(piece));

/** What's at home: with training only there, anything in `myEquipment` too, a rack included. */
export function homeKit(
    trainsAtHome: boolean,
    myEquipment: readonly Equipment[]
): readonly Equipment[] {
    return trainsAtHome ? [...HOME_KIT, ...myEquipment] : HOME_KIT;
}

/** Whether something is done at `place`: at home if `atHome` (`homeKit()`) is all it needs. */
export function isAtPlace(
    needs: { equipment: readonly EquipmentNeed[] },
    place: Place,
    atHome: readonly Equipment[]
): boolean {
    return canDoWith(needs, atHome) === (place === 'home');
}
