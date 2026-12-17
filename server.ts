import express from 'express';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import {
    application,
    inventory,
    uid,
    type Saved,
    type Inventory,
    type Revision,
} from './core/model.ts';
import { demoJobs, sample } from './core/sample.ts';
import { fit } from './core/pdf.ts';
const port = Number(process.env.PORT || 3200);
const path = resolve(process.env.RESUMATCH_DATA || '.data');
let mongo: MongoMemoryServer | undefined;
if (!process.env.MONGO_URI) {
    await mkdir(path, { recursive: true, mode: 0o700 });
    mongo = await MongoMemoryServer.create({
        binary: { version: '8.0.12' },
        instance: { dbPath: path, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
    });
}
const client = new MongoClient(process.env.MONGO_URI || mongo!.getUri(), {
    serverSelectionTimeoutMS: 8000,
});
await client.connect();
const db = client.db('resumatch_v2');
const api = express();
api.disable('x-powered-by');
api.use((req, res, next) => {
    if (!['localhost', '127.0.0.1'].includes(req.hostname)) return res.sendStatus(403);
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
        return res.sendStatus(403);
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
});
api.use(express.json({ limit: '1mb' }));
api.use('/api/:space', (req, res, next) => {
    const space = req.params.space;
    if (space !== 'sample' && space !== 'personal') return res.sendStatus(404);
    res.locals.space = space;
    next();
});
function tables(space: string) {
    return {
        profiles: db.collection<{ _id: string; inventory: Inventory }>(space + '_profiles'),
        jobs: db.collection<Saved>(space + '_jobs'),
        versions: db.collection<Revision & { pdf: string }>(space + '_versions'),
    };
}
for (const space of ['sample', 'personal']) {
    const { jobs, profiles, versions } = tables(space);
    await jobs.createIndex({ id: 1 }, { unique: true });
    await versions.createIndex({ id: 1 }, { unique: true });
    await versions.createIndex({ jobId: 1, date: -1 });
    if (!(await profiles.findOne({ _id: 'master' }))) {
        const demo = space === 'sample';
        if (demo && !(await jobs.countDocuments()))
            await jobs.insertMany(
                demoJobs().map((j, i) => ({
                    ...j,
                    updated: new Date(Date.now() - i * 86400000).toISOString(),
                }))
            );
        await profiles.insertOne({
            _id: 'master',
            inventory: demo
                ? sample
                : { name: '', contact: '', links: '', skills: [], entries: [] },
        });
    }
}
api.get('/api/:space/state', async (req, res) => {
    const { profiles, jobs, versions } = tables(res.locals.space);
    res.json({
        inventory: (await profiles.findOne({ _id: 'master' }))?.inventory,
        jobs: await jobs.find({}).sort({ updated: -1 }).toArray(),
        versions: await versions
            .find(
                {},
                {
                    projection: {
                        id: 1,
                        jobId: 1,
                        date: 1,
                        pages: 1,
                        removed: 1,
                        'job.role': 1,
                        'job.company': 1,
                    },
                }
            )
            .sort({ date: -1 })
            .toArray(),
    });
});
api.put('/api/:space/inventory', async (req, res) => {
    const data = inventory.parse(req.body);
    await tables(res.locals.space).profiles.updateOne(
        { _id: 'master' },
        { $set: { inventory: data } }
    );
    res.json(data);
});
api.put('/api/:space/jobs', async (req, res) => {
    const job = application.parse(req.body);
    const saved = { ...job, updated: new Date().toISOString() };
    await tables(res.locals.space).jobs.replaceOne({ id: job.id }, saved, { upsert: true });
    res.json(saved);
});
api.delete('/api/:space/jobs/:id', async (req, res) => {
    const { jobs, versions } = tables(res.locals.space);
    await versions.deleteMany({ jobId: req.params.id });
    await jobs.deleteOne({ id: req.params.id });
    res.json({ deleted: true });
});
api.post('/api/:space/preview', async (req, res) => {
    const job = application.parse(req.body);
    const { data, ...info } = await fit(job);
    res.json({ ...info, pdf: data.toString('base64') });
});
api.post('/api/:space/versions', async (req, res) => {
    const job = application.parse(req.body);
    const { jobs, versions } = tables(res.locals.space);
    if (!(await jobs.findOne({ id: job.id })))
        return res.status(409).json({ error: 'Save this application before exporting.' });
    const { data, pages, overflow, removed } = await fit(job);
    if (overflow)
        return res.status(422).json({
            error: 'Pinned content exceeds your limit. Allow more pages or unpin a bullet.',
        });
    const version = {
        id: uid(),
        jobId: job.id,
        job,
        date: new Date().toISOString(),
        pages,
        removed,
    };
    await versions.insertOne({ ...version, pdf: data.toString('base64') });
    res.status(201).json(version);
});
api.get('/api/:space/versions/:id', async (req, res) => {
    const v = await tables(res.locals.space).versions.findOne({ id: req.params.id });
    if (!v) return res.sendStatus(404);
    if (req.query.download) {
        const name = v.job.company.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60);
        return res
            .attachment(name + '-' + v.id.slice(0, 8) + '.pdf')
            .send(Buffer.from(v.pdf, 'base64'));
    }
    res.json(v.job);
});
api.use(express.static('dist'));
api.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return _next(err);
    if (err instanceof ZodError)
        return res
            .status(400)
            .json({ error: err.issues[0].path.join('.') + ' — ' + err.issues[0].message });
    res.status(500).json({
        error: 'Could not complete this request. Check your input or the local service.',
    });
});
const server = api.listen(port, process.env.CONTAINER ? '0.0.0.0' : '127.0.0.1', () =>
    console.log(
        'ResuMatch V2 http://127.0.0.1:' + (server.address() as import('node:net').AddressInfo).port
    )
);
async function close() {
    server.close();
    await client.close();
    await mongo?.stop({ doCleanup: false });
}
process.once('SIGTERM', close);
process.once('SIGINT', close);
