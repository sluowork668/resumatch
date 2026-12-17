import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { demoJobs } from '../core/sample.ts';
test(
    'local workspace, immutable export, isolation and deletion',
    { timeout: 180000 },
    async (t) => {
        const dir = await mkdtemp(join(tmpdir(), 'resumatch-test-'));
        const app = spawn(process.execPath, ['server.ts'], {
            env: { ...process.env, PORT: '0', MONGO_URI: '', CONTAINER: '', RESUMATCH_DATA: dir },
            stdio: ['ignore', 'pipe', 'inherit'],
        });
        const closed = once(app, 'exit');
        t.after(async () => {
            app.kill();
            await closed;
            await rm(dir, { recursive: true, force: true });
        });
        const url = await Promise.race([
            once(app.stdout, 'data').then(([buf]) => String(buf).trim().split(' ').pop()),
            closed.then(() => {
                throw Error('Startup failed');
            }),
        ]);
        const call = (path: string, method = 'GET', body?: unknown) =>
            fetch(url + '/api/' + path, {
                method,
                body: JSON.stringify(body),
                headers: { 'Content-Type': 'application/json' },
            });
        const job = demoJobs()[0];
        assert.equal((await (await call('personal/state')).json()).jobs.length, 0);
        assert.equal((await call('personal/jobs', 'PUT', {})).status, 400);
        assert.equal((await call('personal/jobs', 'PUT', job)).status, 200);
        const v = await (await call('personal/versions', 'POST', job)).json();
        const path = 'personal/versions/' + v.id;
        assert.equal((await call('sample/versions/' + v.id)).status, 404);
        assert.equal((await call('personal/jobs', 'PUT', { ...job, role: 'Updated' })).status, 200);
        assert.equal((await (await call(path)).json()).role, job.role);
        assert.equal((await (await call('personal/state')).json()).versions[0].job.role, job.role);
        assert.equal((await (await call(path + '?download=1')).text()).slice(0, 5), '%PDF-');
        assert.equal((await call('personal/jobs/' + job.id, 'DELETE')).status, 200);
        assert.equal((await call(path)).status, 404);
        assert.equal((await (await call('sample/state')).json()).jobs.length, 6);
    }
);
