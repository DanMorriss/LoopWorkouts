import { Service, signal } from '@angular/core';

/**
 * Whether starting a workout needs a membership (MEM-7). Off while the beta's free for
 * everyone: turning it on is part of launch day (docs/charging.md).
 */
const MEMBERS_ONLY = false;

/** In localStorage, `on` turns the lock on for this device alone, to try it before launch. */
const TRY_KEY = 'members-only';

/** Starts the workout that was asked for. */
type Begin = () => void | Promise<void>;

/**
 * What every Start goes through. With the lock off it starts at once. With it on, StartGate
 * (`account/start-gate/`, loaded only then) finds out whether they're a member, and starts it
 * or says what's needed.
 */
@Service()
export class StartLock {
    readonly on = MEMBERS_ONLY || triedHere();

    private readonly _asked = signal<Begin | null>(null);
    /** What's waiting on finding out. */
    readonly asked = this._asked.asReadonly();

    start(begin: Begin): void | Promise<void> {
        if (!this.on) {
            return begin();
        }
        this._asked.set(begin);
    }

    /** Starts what's waiting. */
    letThrough() {
        const begin = this._asked();
        this._asked.set(null);
        void begin?.();
    }

    /** Lets what's waiting go, without starting it. */
    drop() {
        this._asked.set(null);
    }
}

function triedHere(): boolean {
    try {
        return localStorage.getItem(TRY_KEY) === 'on';
    } catch {
        // Storage blocked
        return false;
    }
}
