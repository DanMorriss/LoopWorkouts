/** Types `value` on the wheel in `within`, as its keys take it, e.g. 72.5. */
export function typeOnWheel(within: Element, value: number | string) {
    const wheel = within.querySelector('[role="spinbutton"]')!;
    for (const key of String(value)) {
        wheel.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }
}
