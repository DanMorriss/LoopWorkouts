import { workoutLength } from './workout-length';

describe('workoutLength', () => {
    it.each([
        [0, 'to-15'],
        [15, 'to-15'],
        [16, 'to-30'],
        [30, 'to-30'],
        [31, 'to-45'],
        [45, 'to-45'],
        [46, 'over-45'],
        [120, 'over-45'],
    ])('has %i minutes in %s', (minutes, length) => {
        expect(workoutLength(minutes)).toBe(length);
    });
});
