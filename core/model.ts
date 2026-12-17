import { z } from 'zod';
const text = z.string().max(350);
const key = z.string().regex(/^[a-zA-Z0-9-]{1,80}$/);
const bullet = z.object({ id: key, text: z.string().trim().min(1).max(1000) });
export const entry = z.object({
    id: key,
    kind: z.enum(['Experience', 'Projects', 'Education']),
    title: text.trim().min(1),
    subtitle: text,
    dates: text,
    bullets: z.array(bullet).max(40),
});
export const inventory = z
    .object({
        name: text.trim().min(1),
        contact: text,
        links: text,
        skills: text.array().max(120),
        entries: z.array(entry).max(80),
    })
    .refine((x) => {
        const ids = x.entries.flatMap((e) => [e.id, ...e.bullets.map((b) => b.id)]);
        return new Set(ids).size === ids.length;
    }, 'Every entry needs a unique identifier');
export const stages = ['Draft', 'Applied', 'Interview', 'Offer', 'Closed'] as const;
export const application = z.object({
    id: key,
    company: text.trim().min(1),
    role: text.trim().min(1),
    jd: z.string().max(30000),
    stage: z.enum(stages),
    inventory,
    hidden: key.array(),
    pinned: key.array(),
    overrides: z.record(key, z.number().int().min(0).max(100)),
    pages: z.number().int().min(1).max(3),
    font: z.number().int().min(9).max(12),
});
export type Inventory = z.infer<typeof inventory>;
export type Entry = z.infer<typeof entry>;
export type Job = z.infer<typeof application>;
export type Saved = Job & { updated: string };
export type Revision = {
    id: string;
    jobId: string;
    date: string;
    job: Job;
    pages: number;
    removed: string[];
};
export const uid = () => crypto.randomUUID();
export function newJob(inventory: Inventory): Job {
    return {
        id: uid(),
        company: '',
        role: '',
        jd: '',
        stage: 'Draft',
        inventory: structuredClone(inventory),
        hidden: [],
        pinned: [],
        overrides: {},
        pages: 1,
        font: 11,
    };
}
