import { fakeReducedMotion } from '../../shared/testing/fake-reduced-motion';
import { toggleSmoothly } from './toggle-smoothly';

describe('toggleSmoothly', () => {
    let details: HTMLDetailsElement;
    let content: HTMLElement;
    let summary: HTMLElement;

    beforeEach(() => {
        details = document.createElement('details');
        summary = document.createElement('summary');
        summary.textContent = 'Why is there no sound?';
        content = document.createElement('div');
        content.innerHTML = '<p style="margin: 0; height: 120px">An answer</p>';
        details.append(summary, content);
        document.body.append(details);
        summary.addEventListener('click', (event) => toggleSmoothly(event, details, content));
    });
    afterEach(() => {
        details.remove();
        vi.restoreAllMocks();
    });

    const slide = () => content.getAnimations()[0];
    const frames = () => (slide().effect as KeyframeEffect).getKeyframes();

    it('opens at once, its answer growing from nothing on the spring', () => {
        fakeReducedMotion(false);
        summary.click();

        expect(details.open).toBe(true);
        expect(frames()[0]['height']).toBe('0px');
        expect(frames().at(-1)!['height']).toBe('120px');
    });

    it('closes only once its answer has shrunk away', async () => {
        fakeReducedMotion(false);
        details.open = true;
        summary.click();

        expect(details.open).toBe(true);
        expect(frames().at(-1)!['height']).toBe('0px');
        slide().finish();
        await vi.waitFor(() => expect(details.open).toBe(false));
    });

    it('turns round when pressed again mid-slide, and stays open', async () => {
        fakeReducedMotion(false);
        details.open = true;
        summary.click();
        summary.click();
        slide().finish();
        await new Promise((resolve) => setTimeout(resolve));

        expect(details.open).toBe(true);
    });

    it('opens and closes at once with reduced motion', () => {
        fakeReducedMotion(true);
        summary.click();

        expect(details.open).toBe(true);
        expect(content.getAnimations()).toEqual([]);
    });
});
