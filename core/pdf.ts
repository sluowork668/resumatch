import PDFDocument from 'pdfkit';
import type { Job } from './model.ts';
import { analyze } from './match.ts';

function render(job: Job, skip: Set<string>) {
    const doc = new PDFDocument({
        size: 'LETTER',
        margin: 43,
        bufferPages: true,
        info: { Title: 'Resume', Author: job.inventory.name },
    });
    const body = job.font;
    const out: Buffer[] = [];
    doc.on('data', (b) => out.push(b));
    const done = new Promise<Buffer>((resolve, reject) => {
        doc.on('end', () => resolve(Buffer.concat(out)));
        doc.on('error', reject);
    });
    const text = (value: string, size = body, bold = false, color = '#1b2435') => {
        if (value)
            doc.font(bold ? 'Helvetica-Bold' : 'Helvetica')
                .fontSize(size)
                .fillColor(color)
                .text(value, 43, doc.y, { width: 526, lineGap: 1.7 });
    };
    const room = (n: number) => {
        if (doc.y + n > 749) doc.addPage();
    };
    const section = (s: string) => {
        room(75);
        doc.y += 12;
        text(s.toUpperCase(), body - 0.5, true, '#314b83');
        doc.y += 1;
        doc.moveTo(43, doc.y).lineTo(569, doc.y).strokeColor('#acb8cd').stroke();
        doc.y += 7;
    };
    const inv = job.inventory;
    text(inv.name, 22, true);
    doc.y += 2;
    text(inv.contact, body - 1);
    text(inv.links, body - 1);
    const groups = ['Experience', 'Projects', 'Education'];
    for (const kind of groups) {
        const entries = inv.entries
            .filter((e) => e.kind === kind)
            .filter(
                (e) =>
                    e.kind === 'Education' ||
                    !e.bullets.length ||
                    e.bullets.some((b) => !skip.has(b.id))
            )
            .map((e) => ({ ...e, bullets: e.bullets.filter((b) => !skip.has(b.id)) }));
        if (!entries.length) continue;
        section(kind);
        for (const e of entries) {
            room(60);
            text(e.title + (e.dates ? '   /   ' + e.dates : ''), body, true);
            text(e.subtitle, body - 0.5, false, '#455066');
            for (const line of e.bullets) {
                doc.y += 2;
                doc.font('Helvetica')
                    .fontSize(body)
                    .fillColor('#1b2435')
                    .text('•  ' + line.text, 43, doc.y, { width: 526, lineGap: 1.6 });
            }
            doc.y += 6;
        }
    }
    if (inv.skills.length) {
        section('Technical skills');
        text(inv.skills.join('   •   '));
    }
    const count = doc.bufferedPageRange().count;
    doc.end();
    return { count, done };
}
export async function fit(job: Job) {
    const { lines } = analyze(job);
    const skip = new Set(lines.filter((x) => x.hidden).map((x) => x.id));
    const choices = lines
        .filter((b) => !b.hidden && !b.pinned)
        .reverse()
        .sort((a, b) => a.rank - b.rank);
    const removed: string[] = [];
    let pdf = render(job, skip);
    // Dropping a prefix of the lowest priorities preserves order and never adds content.
    if (pdf.count > job.pages) {
        let lo = 1,
            hi = choices.length;
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            const trial = render(
                job,
                new Set([...skip, ...choices.slice(0, mid).map((x) => x.id)])
            );
            await trial.done;
            if (trial.count <= job.pages) hi = mid;
            else lo = mid + 1;
        }
        for (const b of choices.slice(0, lo)) {
            skip.add(b.id);
            removed.push(b.id);
        }
        await pdf.done;
        pdf = render(job, skip);
    }
    const data = await pdf.done;
    if (
        !data.toString('ascii', 0, 5).startsWith('%PDF-') ||
        !data.subarray(-32).toString().includes('%%EOF')
    )
        throw Error('Invalid PDF');
    return { data, pages: pdf.count, removed, overflow: pdf.count > job.pages };
}
