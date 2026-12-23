import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BackupService, ImportCounts } from '../../shared/backup/backup.service';
import { planPrompt } from '../../shared/backup/plan-prompt';
import {
    fakeAccountClient,
    provideFakeAccountClient,
} from '../../shared/testing/fake-account-client';
import { UndoService } from '../../shared/undo/undo.service';
import { importLink, importMessage, YourDataComponent } from './your-data.component';

// An import that changed nothing, to build results from
const NOTHING: ImportCounts = {
    workoutsAdded: 0,
    workoutsUpdated: 0,
    entriesAdded: 0,
    entriesUpdated: 0,
    exercisesAdded: 0,
    exercisesUpdated: 0,
    removed: 0,
    skipped: 0,
};

describe('YourDataComponent', () => {
    let fixture: ComponentFixture<YourDataComponent>;

    function create() {
        fixture = TestBed.createComponent(YourDataComponent);
        // In the page, so focus can move
        document.body.appendChild(fixture.nativeElement);
        fixture.detectChanges();
    }

    beforeEach(() => localStorage.clear());
    afterEach(() => {
        fixture.destroy();
        (fixture.nativeElement as HTMLElement).remove();
        localStorage.clear();
    });

    const text = () => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

    it('says where your data is saved, with the account only while signed in', async () => {
        create();
        expect(text()).toContain('saved on this device. A backup is a copy');

        TestBed.resetTestingModule();
        const client = fakeAccountClient('me@example.com');
        TestBed.configureTestingModule({ providers: [provideFakeAccountClient(client)] });
        create();
        await vi.waitFor(() =>
            expect(text()).toContain('saved on this device and with your account. A backup')
        );
    });

    describe('backup', () => {
        const button = (label: string) =>
            Array.from(
                fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>
            ).find(
                // Its words, after any icon's name
                (b) => b.textContent!.replace(/^\s*[a-z_]+\s+(?=[A-Z])/, '').trim() === label
            )!;
        const fileInput = () =>
            fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
        const status = () =>
            (
                fixture.nativeElement.querySelector('.data__status') as HTMLElement
            ).textContent!.trim();

        it('exports a backup and says what it was saved as', async () => {
            create();
            const exportSpy = vi
                .spyOn(TestBed.inject(BackupService), 'export')
                .mockResolvedValue('loop-workouts-2026-10-21.json');

            button('Export backup').click();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(exportSpy).toHaveBeenCalledTimes(1);
            expect(status()).toBe('Backup saved as loop-workouts-2026-10-21.json.');
        });

        it("says the backup wasn't saved when the app's share sheet is closed", async () => {
            create();
            vi.spyOn(TestBed.inject(BackupService), 'export').mockResolvedValue(null);

            button('Export backup').click();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(status()).toBe('Backup not saved.');
        });

        it('opens the file picker from Import backup, keeping the input itself out of reach', () => {
            create();
            const click = vi.spyOn(fileInput(), 'click').mockImplementation(() => {});

            button('Import backup').click();

            expect(click).toHaveBeenCalledTimes(1);
            expect(fileInput().tabIndex).toBe(-1);
            expect(fileInput().getAttribute('aria-hidden')).toBe('true');
        });

        it('imports the chosen file and says what was added', async () => {
            create();
            const importSpy = vi
                .spyOn(TestBed.inject(BackupService), 'import')
                .mockResolvedValue({ ...NOTHING, ok: true, workoutsAdded: 2, entriesAdded: 14 });
            const file = new File(['{}'], 'backup.json');
            Object.defineProperty(fileInput(), 'files', { value: [file], configurable: true });

            fileInput().dispatchEvent(new Event('change'));
            await fixture.whenStable();
            fixture.detectChanges();

            expect(importSpy).toHaveBeenCalledWith(file);
            expect(status()).toBe('Added 2 workouts and 14 history entries.');
        });

        it('shows what an import did in the bar at the bottom too, without reading it out twice', async () => {
            create();
            vi.spyOn(TestBed.inject(BackupService), 'import').mockResolvedValue({
                ...NOTHING,
                ok: true,
                workoutsAdded: 2,
            });
            const file = new File(['{}'], 'backup.json');
            Object.defineProperty(fileInput(), 'files', { value: [file], configurable: true });

            fileInput().dispatchEvent(new Event('change'));
            await fixture.whenStable();

            expect(TestBed.inject(UndoService).offer()).toMatchObject({
                message: 'Added 2 workouts.',
                quiet: true,
                link: { label: 'View workouts', url: '/library' },
            });
        });

        /** What Bring in a plan's dialog has said, e.g. that the prompt was copied. */
        const dialogStatus = () =>
            (
                fixture.nativeElement.querySelector(
                    'app-paste-plan-dialog [role="status"]'
                ) as HTMLElement
            ).textContent!.trim();

        it('copies the prompt for bringing in a plan with AI, as its first step', async () => {
            create();
            const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();

            button('Bring in a plan').click();
            fixture.detectChanges();
            button('Copy AI prompt').click();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(writeText).toHaveBeenCalledWith(planPrompt());
            expect(dialogStatus()).toBe('Copied. Paste it into an AI chat, then add your plan.');
        });

        it('imports a pasted plan, closes the dialog and puts focus back on its button', async () => {
            create();
            const importSpy = vi
                .spyOn(TestBed.inject(BackupService), 'import')
                .mockResolvedValue({ ...NOTHING, ok: true, workoutsAdded: 3 });

            button('Bring in a plan').click();
            fixture.detectChanges();
            const box = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
            box.value = 'Here it is:\n```json\n{"app":"Loop Workouts"}\n```\nNotes: none';
            box.dispatchEvent(new Event('input'));
            button('Import').click();
            await fixture.whenStable();
            fixture.detectChanges();
            await new Promise((done) => requestAnimationFrame(done));

            expect(await (importSpy.mock.calls[0][0] as Blob).text()).toBe(
                '{"app":"Loop Workouts"}'
            );
            expect(status()).toBe('Added 3 workouts.');
            expect(TestBed.inject(UndoService).offer()).toMatchObject({
                link: { label: 'View workouts', url: '/library' },
            });
            await vi.waitFor(() =>
                expect(fixture.nativeElement.querySelector('app-paste-plan-dialog')).toBeNull()
            );
            expect(document.activeElement).toBe(button('Bring in a plan'));
        });

        it('keeps a pasted plan that was turned down, and says why', async () => {
            create();
            vi.spyOn(TestBed.inject(BackupService), 'import').mockResolvedValue({
                ok: false,
                problem: 'unreadable',
            });

            button('Bring in a plan').click();
            fixture.detectChanges();
            const box = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
            box.value = 'not json';
            box.dispatchEvent(new Event('input'));
            button('Import').click();
            await fixture.whenStable();
            fixture.detectChanges();

            const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
            expect(alert.textContent!.trim()).toBe(
                "That doesn't look like what the AI wrote. Copy its whole reply, and paste it here."
            );
            expect(box.value).toBe('not json');
            // Never disabled while it worked, so focus stays in the dialog, back on the box
            expect(button('Import').disabled).toBe(false);
            expect(document.activeElement).toBe(box);
            expect(status()).toBe('');
        });

        it('asks for a reply before importing an empty box', async () => {
            create();
            const importSpy = vi.spyOn(TestBed.inject(BackupService), 'import');

            button('Bring in a plan').click();
            fixture.detectChanges();
            button('Import').click();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(importSpy).not.toHaveBeenCalled();
            expect(text()).toContain("Paste the AI's reply first.");
        });

        it("says when the prompt couldn't be copied", async () => {
            create();
            vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));

            button('Bring in a plan').click();
            fixture.detectChanges();
            button('Copy AI prompt').click();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(dialogStatus()).toBe(
                "The prompt couldn't be copied. Try again, or another browser."
            );
        });
    });

    describe('importLink', () => {
        it('goes to where the import brought things in, workouts first', () => {
            expect(
                importLink({ ...NOTHING, ok: true, workoutsUpdated: 1, entriesAdded: 3 })
            ).toEqual({
                label: 'View workouts',
                url: '/library',
            });
            expect(
                importLink({ ...NOTHING, ok: true, exercisesAdded: 1, entriesAdded: 3 })
            ).toEqual({
                label: 'View exercises',
                url: '/exercises',
            });
            expect(importLink({ ...NOTHING, ok: true, entriesUpdated: 2 })).toEqual({
                label: 'View history',
                url: '/history',
            });
        });

        it('has nowhere to go when nothing came in, or the file was no good', () => {
            expect(importLink({ ...NOTHING, ok: true, removed: 2 })).toBeUndefined();
            expect(importLink({ ok: false, problem: 'not-a-backup' })).toBeUndefined();
        });
    });

    describe('importMessage', () => {
        const added = (workoutsAdded: number, entriesAdded: number, skipped = 0) =>
            importMessage({ ...NOTHING, ok: true, workoutsAdded, entriesAdded, skipped });

        it('says what was added', () => {
            expect(added(1, 0)).toBe('Added 1 workout.');
            expect(added(0, 1)).toBe('Added 1 history entry.');
            expect(added(3, 2)).toBe('Added 3 workouts and 2 history entries.');
        });

        it('says what was updated and removed', () => {
            expect(
                importMessage({ ...NOTHING, ok: true, workoutsUpdated: 1, entriesUpdated: 2 })
            ).toBe('Updated 1 workout and 2 history entries.');
            expect(importMessage({ ...NOTHING, ok: true, entriesAdded: 1, removed: 2 })).toBe(
                'Added 1 history entry. Removed 2 items deleted since on the other device.'
            );
        });

        it('says when there was nothing new', () => {
            expect(added(0, 0)).toBe('Nothing new: everything in that backup is already here.');
        });

        it('says how many items were left out', () => {
            expect(added(1, 0, 1)).toBe(
                "Added 1 workout. 1 item in it couldn't be read, so it was left out."
            );
            expect(added(0, 0, 2)).toBe(
                "Nothing new: everything in that backup is already here. 2 items in it couldn't be read, so they were left out."
            );
        });

        it('says why a file was turned down', () => {
            expect(importMessage({ ok: false, problem: 'not-a-backup' })).toBe(
                "That file isn't a Loop Workouts backup."
            );
            expect(importMessage({ ok: false, problem: 'too-big' })).toBe(
                "That file isn't a Loop Workouts backup."
            );
            expect(importMessage({ ok: false, problem: 'unreadable' })).toBe(
                "That file couldn't be read. Is it a Loop Workouts backup?"
            );
            expect(importMessage({ ok: false, problem: 'too-new' })).toBe(
                'That backup is from a newer version of Loop Workouts. Update the app and try again.'
            );
        });
    });
});
