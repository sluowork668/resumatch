import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../core/match.ts';
import { demoJobs } from '../core/sample.ts';
import { application, uid } from '../core/model.ts';
import { fit } from '../core/pdf.ts';
test('short skills and punctuation are recognized as distinct terms', () => {
    const j = demoJobs()[0];
    j.jd = 'AI AWS RAG SQL C++ C# API Go';
    j.inventory.skills = j.jd.split(' ');
    assert.equal(analyze(j).required.length, 8);
    assert.equal(analyze(j).coverage, 100);
});
test('repetition cannot inflate coverage; JavaScript is not Java', () => {
    const j = demoJobs()[0];
    j.jd = 'React SQL Java';
    j.inventory.skills = [];
    j.inventory.entries = j.inventory.entries.slice(0, 1);
    j.inventory.entries[0].bullets = [
        { id: uid(), text: 'React React React React React JavaScript' },
    ];
    assert.equal(analyze(j).coverage, 33);
    assert.deepEqual(analyze(j).missing, ['SQL', 'Java']);
    j.inventory.skills = ['DynamoDB', 'dynamodb'];
    j.jd = 'DynamoDB';
    assert.equal(analyze(j).required.length, 1);
});
test('draft and exported data are validated', () => {
    const j = demoJobs()[0];
    assert.ok(application.safeParse(j).success);
    assert.ok(!application.safeParse({ ...j, font: 100 }).success);
    assert.ok(!application.safeParse({ ...j, company: ' ' }).success);
});
test('single bullets survive, real PDF contains page and trailer', async () => {
    const j = demoJobs()[0];
    j.inventory.entries = j.inventory.entries.slice(3, 4);
    const p = await fit(j);
    assert.equal(p.pages, 1);
    assert.deepEqual(p.removed, []);
    assert.ok(p.data.toString().startsWith('%PDF-'));
});
test('pinned bullets stay; manual priorities govern trimming; overflow is explicit', async () => {
    const j = demoJobs()[0];
    const e = j.inventory.entries[0];
    e.bullets = Array.from({ length: 26 }, (_, i) => ({
        id: 'b' + i,
        text: 'Process automation and customer discovery. '.repeat(4),
    }));
    j.pinned = ['b25'];
    j.overrides.b24 = 100;
    const p = await fit(j);
    assert.ok(p.removed.length > 0);
    assert.ok(!p.removed.includes('b25') && !p.removed.includes('b24'));
    assert.equal(p.pages, 1);
    j.pinned = e.bullets.map((b) => b.id);
    assert.equal((await fit(j)).overflow, true);
});
test('unknown criteria do not invent a score', () => {
    const j = demoJobs()[0];
    j.jd = '';
    assert.equal(analyze(j).coverage, null);
});
