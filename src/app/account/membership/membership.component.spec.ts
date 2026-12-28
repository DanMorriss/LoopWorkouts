import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
    FakeAccountClient,
    fakeAccountClient,
    provideFakeAccountClient,
    sessionFor,
} from '../../shared/testing/fake-account-client';
import { fakeSyncStarter, provideFakeSyncStarter } from '../../shared/testing/fake-sync';
import { AccountComponent } from '../account.component';
import { AccountService } from '../account.service';
import { MembershipComponent } from './membership.component';

const UNTIL = Date.UTC(2027, 11, 28, 12);

describe('MembershipComponent (MEM-1, MEM-2)', () => {
    let fixture: ComponentFixture<unknown>;
    let element: HTMLElement;
    let client: FakeAccountClient;

    async function create(
        email: string | null,
        membership: { until: number | null } | null = null,
        page: Type<unknown> = MembershipComponent
    ) {
        client = fakeAccountClient(email, { membership });
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                provideFakeAccountClient(client),
                provideFakeSyncStarter(fakeSyncStarter()),
            ],
        });
        fixture = TestBed.createComponent(page);
        element = fixture.nativeElement;
        document.body.appendChild(element);
        await settle();
    }
    async function settle() {
        for (let i = 0; i < 5; i++) {
            await fixture.whenStable();
            await new Promise((resolve) => setTimeout(resolve));
        }
    }
    /** What the server answers to a code; everything else goes on as it was. */
    function answerCode(answer: unknown) {
        const others = client.rpc.getMockImplementation()!;
        client.rpc.mockImplementation(async (fn, args) =>
            fn === 'redeem_membership_code' ? { data: answer, error: null } : others(fn, args)
        );
    }
    async function useCode(code: string) {
        const input = codeInput()!;
        input.value = code;
        input.dispatchEvent(new Event('input'));
        element.querySelector<HTMLButtonElement>('app-redeem-code button')!.click();
        await settle();
    }
    const codeInput = () => element.querySelector<HTMLInputElement>('#membership-code');
    const error = () => element.querySelector('#membership-code-error')?.textContent?.trim();
    const status = () => element.querySelector('#membership-status')?.textContent?.trim();

    afterEach(() => {
        fixture.destroy();
        element.remove();
        delete (globalThis as { Capacitor?: unknown }).Capacitor;
        localStorage.clear();
        sessionStorage.clear();
    });

    it('takes a code, says until when, and puts focus there', async () => {
        await create('me@example.com');
        answerCode({ status: 'redeemed', membership: { until: UNTIL } });

        await useCode('k7qm 2xvd-9rta');

        expect(client.rpc).toHaveBeenCalledWith('redeem_membership_code', {
            typed_code: 'k7qm 2xvd-9rta',
        });
        expect(status()).toBe('Your membership is free until 28 December 2027.');
        expect(document.activeElement?.id).toBe('membership-status');
        // Another can follow it
        expect(codeInput()!.value).toBe('');
        expect(error()).toBeUndefined();
    });

    it('asks for no more codes once free for good', async () => {
        await create('me@example.com', { until: null });

        expect(status()).toBe('Your membership is free for good.');
        expect(codeInput()).toBeNull();
    });

    it('checks what was typed before sending it', async () => {
        await create('me@example.com');

        await useCode('');
        expect(error()).toBe('Enter the code you were sent.');
        await useCode('K7QM-2XVD');
        expect(error()).toBe('The code is 12 letters and digits, like K7QM-2XVD-9RTA.');

        expect(document.activeElement).toBe(codeInput());
        expect(client.rpc).not.toHaveBeenCalledWith('redeem_membership_code', expect.anything());
    });

    it('says why a code was turned down, until it changes', async () => {
        await create('me@example.com');
        answerCode({ status: 'used', membership: null });

        await useCode('K7QM-2XVD-9RTA');

        expect(error()).toBe('That code has been used already. Each one works once.');
        expect(document.activeElement).toBe(codeInput());

        codeInput()!.value = 'K7QM-2XVD-9RTB';
        codeInput()!.dispatchEvent(new Event('input'));
        await settle();
        expect(error()).toBeUndefined();
    });

    it('signs in first, coming back here from Google or Apple', async () => {
        await create(null);
        expect(element.querySelector('app-sign-in')).not.toBeNull();
        expect(codeInput()).toBeNull();
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

        await TestBed.inject(AccountService).goHomeSignedIn(TestBed.inject(Router));

        expect(navigate).toHaveBeenCalledWith('/account/membership', { replaceUrl: true });
    });

    it('goes Home after signing in anywhere else, once left', async () => {
        await create(null);
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
        fixture.destroy();

        await TestBed.inject(AccountService).goHomeSignedIn(TestBed.inject(Router));

        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
    });

    it('takes no codes in the iPhone and Android apps, but shows the membership', async () => {
        (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true };
        await create('me@example.com', { until: UNTIL });

        expect(status()).toBe('Your membership is free until 28 December 2027.');
        expect(codeInput()).toBeNull();
    });

    it('has a row on You only with a membership', async () => {
        const row = () => element.querySelector('a[href="/account/membership"]');
        await create('me@example.com', { until: null }, AccountComponent);
        expect(row()).not.toBeNull();

        client.change(null);
        await settle();
        expect(row()).toBeNull();

        // Another account, without one
        client.rpc.mockResolvedValue({ data: null, error: null });
        client.change(sessionFor('sam@example.com'));
        await settle();
        expect(row()).toBeNull();
    });
});
