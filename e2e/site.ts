import { ChildProcess, execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = join(__dirname, '..');

/**
 * A copy of the production build on a server of its own, for the tests of the service worker,
 * which need the server gone (no signal) and a new version released, without the other tests
 * noticing.
 */
export class Site {
    private readonly folder = mkdtempSync(join(tmpdir(), 'loop-site-'));
    private server: ChildProcess | null = null;

    constructor(readonly port: number) {
        cpSync(join(repo, 'dist/loop-workouts'), this.folder, { recursive: true });
    }

    get url() {
        return `http://127.0.0.1:${this.port}`;
    }

    async start() {
        const server = spawn('node', ['e2e/serve.mts', String(this.port), this.folder], {
            cwd: repo,
        });
        this.server = server;
        await new Promise<void>((resolve, reject) => {
            server.stdout.once('data', () => resolve());
            server.once('exit', () => reject(new Error(`No server on ${this.port}`)));
        });
    }

    /** As with no signal: nothing answers. */
    async stop() {
        const { server } = this;
        this.server = null;
        if (server) {
            const gone = new Promise((resolve) => server.once('exit', resolve));
            server.kill();
            await gone;
        }
    }

    /** A new version, whose pages say so in `<html data-version>`. */
    release(version: string) {
        const page = join(this.folder, 'browser/app.html');
        const html = readFileSync(page, 'utf8').replace(
            /<html lang="en"[^>]*>/,
            `<html lang="en" data-version="${version}">`
        );
        writeFileSync(page, html);
        this.build();
    }

    /** Released with the service worker turned off. */
    turnOff() {
        this.build({ SERVICE_WORKER: 'off' });
    }

    async remove() {
        await this.stop();
        rmSync(this.folder, { recursive: true });
    }

    private build(env: Record<string, string> = {}) {
        execFileSync('node', ['tools/build-service-worker.mjs', this.folder], {
            cwd: repo,
            env: { ...process.env, ...env },
        });
    }
}
