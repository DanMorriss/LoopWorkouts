import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { form, FormField } from '@angular/forms/signals';
import { userEvent } from 'vitest/browser';
import { CodeInputComponent } from './code-input.component';

@Component({
    imports: [CodeInputComponent, FormField],
    template: `
        <span id="code-label">Code</span>
        <app-code-input
            inputId="code"
            labelledBy="code-label"
            [formField]="codeForm.code"
            (complete)="completed = completed + 1"
        />
        <button type="button">After</button>
    `,
})
class HostComponent {
    readonly model = signal({ code: '' });
    readonly codeForm = form(this.model);
    completed = 0;
}

describe('CodeInputComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let element: HTMLElement;

    beforeEach(async () => {
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        element = fixture.nativeElement;
        document.body.appendChild(element);
        await fixture.whenStable();
        return () => {
            fixture.destroy();
            element.remove();
        };
    });

    const field = () => element.querySelector('input')!;
    const boxes = () => [...element.querySelectorAll<HTMLElement>('.code-input__box')];
    const shown = () =>
        boxes()
            .map((box) => box.textContent!.trim() || '·')
            .join('');
    const activeBox = () =>
        boxes().findIndex((box) => box.classList.contains('code-input__box--active'));
    const code = () => host.model().code;
    const settle = () => fixture.whenStable();
    /** Presses a box, the first being 0, and waits for it to be the active one. */
    async function press(box: number) {
        const { left, top, width, height } = boxes()[box].getBoundingClientRect();
        const within = field().getBoundingClientRect();
        await userEvent.click(field(), {
            position: { x: left + width / 2 - within.left, y: top + height / 2 - within.top },
        });
        await settle();
    }
    async function type(keys: string) {
        await userEvent.keyboard(keys);
        await settle();
    }

    it('is one field a phone can fill in, named by its label, drawn as six boxes', () => {
        expect(element.querySelectorAll('input')).toHaveLength(1);
        expect(field().id).toBe('code');
        expect(field().autocomplete).toBe('one-time-code');
        expect(field().inputMode).toBe('numeric');
        expect(field().getAttribute('aria-labelledby')).toBe('code-label');
        expect(boxes()).toHaveLength(6);
        expect(boxes().every((box) => box.getAttribute('aria-hidden') === 'true')).toBe(true);
    });

    it('is the same field whichever box is pressed, starting at the first empty one', async () => {
        for (const box of [0, 3, 5]) {
            await press(box);
            expect(document.activeElement).toBe(field());
            expect(activeBox()).toBe(0);
        }
        await type('12');
        await press(5);
        expect(activeBox()).toBe(2);
    });

    it('moves on to the next box as each digit is typed, taking no letters', async () => {
        await press(0);
        await type('12');
        expect(activeBox()).toBe(2);
        await type('a3456');

        expect(code()).toBe('123456');
        expect(shown()).toBe('123456');
        expect(field().value).toBe('123456');
        expect(activeBox()).toBe(5);
    });

    it('says when the last box is filled, by typing or pasting, but not before', async () => {
        await press(0);
        await type('12345');
        expect(host.completed).toBe(0);
        await type('6');
        expect(host.completed).toBe(1);

        // A seventh digit changes nothing, so doesn't send it again
        await type('7');
        expect(code()).toBe('123456');
        expect(host.completed).toBe(1);

        // Fixing a digit of a whole code does
        await press(2);
        await type('9');
        expect(code()).toBe('129456');
        expect(host.completed).toBe(2);

        await type('{Backspace}');
        expect(host.completed).toBe(2);
        paste('654321');
        expect(host.completed).toBe(3);
        // The same code again, to try it again
        paste('654321');
        expect(host.completed).toBe(4);
    });

    it('says nothing when a whole code is set from outside', async () => {
        host.model.set({ code: '123456' });
        await settle();
        expect(host.completed).toBe(0);
        expect(shown()).toBe('123456');
        expect(field().value).toBe('123456');
    });

    it('takes a whole pasted code over what was there, whatever is around it', async () => {
        await press(0);
        await type('9');
        paste('Your code: 123 456');
        await settle();

        expect(code()).toBe('123456');
        expect(shown()).toBe('123456');
        expect(activeBox()).toBe(5);
    });

    it('fills every box when the phone fills in the code, with a space in it or not', async () => {
        for (const [filled, expected] of [
            ['654321', '654321'],
            ['123 456', '123456'],
        ]) {
            field().focus();
            field().value = filled;
            field().dispatchEvent(new Event('input'));
            await settle();

            expect(code()).toBe(expected);
            expect(shown()).toBe(expected);
        }
        expect(host.completed).toBe(2);
    });

    it('takes the last digit away with Backspace', async () => {
        await press(0);
        await type('123{Backspace}');

        expect(code()).toBe('12');
        expect(shown()).toBe('12····');
        expect(activeBox()).toBe(2);
    });

    it('replaces the digit in the box pressed, or moved to with the arrow keys', async () => {
        await press(0);
        await type('123');
        await press(1);
        expect(activeBox()).toBe(1);
        await type('9');
        expect(code()).toBe('193');
        expect(activeBox()).toBe(2);

        await type('{ArrowLeft}{ArrowLeft}');
        expect(activeBox()).toBe(0);
        await type('8');
        expect(code()).toBe('893');
        await type('{ArrowRight}{ArrowRight}{ArrowRight}4');
        expect(code()).toBe('8934');
    });

    it('empties when it is reset', async () => {
        await press(0);
        await type('42');
        host.model.set({ code: '' });
        await settle();
        expect(shown()).toBe('······');
        expect(field().value).toBe('');
        expect(activeBox()).toBe(0);
    });

    it('is touched, with no box active, once focus leaves it', async () => {
        await press(0);
        await type('1');
        expect(host.codeForm.code().touched()).toBe(false);

        await userEvent.click(element.querySelector('button')!);
        await settle();
        expect(host.codeForm.code().touched()).toBe(true);
        expect(activeBox()).toBe(-1);
    });

    function paste(text: string) {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text', text);
        field().dispatchEvent(
            new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
        );
    }
});
