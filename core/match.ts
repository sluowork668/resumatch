import type { Job } from './model.ts';
const skills: Record<string, string[]> = {
    AI: ['artificial intelligence'],
    ML: ['machine learning'],
    RAG: ['retrieval augmented generation'],
    LLM: ['large language models', 'large language model', 'llms'],
    NLP: ['natural language processing'],
    API: ['apis', 'rest', 'restful', 'rest api', 'rest apis'],
    SQL: [],
    AWS: ['amazon web services'],
    Azure: [],
    GCP: ['google cloud'],
    Go: ['golang'],
    'C++': [],
    'C#': [],
    '.NET': [],
    Python: [],
    Java: [],
    JavaScript: ['js'],
    TypeScript: ['ts'],
    'Node.js': ['nodejs', 'node js'],
    React: ['reactjs', 'react.js'],
    'Next.js': ['nextjs'],
    Express: ['express.js'],
    HTML: [],
    CSS: [],
    Tailwind: ['tailwindcss'],
    MongoDB: [],
    PostgreSQL: ['postgres'],
    MySQL: [],
    Redis: [],
    Docker: [],
    Kubernetes: ['k8s'],
    'CI/CD': ['continuous integration'],
    Git: [],
    Linux: [],
    Swift: [],
    Kotlin: [],
    LangChain: [],
    GraphQL: [],
    Terraform: [],
    Figma: [],
    Tableau: [],
    'Power BI': [],
    Salesforce: [],
    CRM: [],
    SaaS: [],
    ETL: [],
    Excel: [],
    Analytics: [],
    Security: [],
    Testing: ['test automation', 'automated tests'],
    Automation: ['automated', 'automate'],
    Integration: ['integrations', 'integrated', 'integrate'],
    Discovery: ['requirements gathering'],
    Demos: ['demo', 'demonstrations', 'demonstration'],
    PoC: ['proof of concept', 'proofs of concept'],
    Customer: ['customers', 'client', 'clients'],
    Stakeholders: ['stakeholder'],
    Onboarding: [],
    Sales: [],
    Prototyping: ['prototype', 'prototypes'],
    Deployment: ['deploy', 'deployed', 'deployments'],
    Documentation: ['documented'],
    'Data analysis': [],
    'Product management': [],
    'Project management': [],
    Leadership: ['led', 'managed'],
};
const normalize = (s: string) =>
    s
        .toLowerCase()
        .replace(/[‐‑–—-]/g, ' ')
        .replace(/\s+/g, ' ');
function pattern(word: string) {
    const escaped = normalize(word).replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
    return new RegExp('(?<![a-z0-9+#])' + escaped + '(?![a-z0-9+#])');
}
export function analyze(job: Job) {
    const jd = normalize(job.jd);
    const terms = [
        ...new Set([
            ...Object.keys(skills),
            ...job.inventory.skills
                .map((s) => s.trim())
                .filter((s, i, list) => list.findIndex((t) => normalize(t) === normalize(s)) === i)
                .filter(
                    (s) =>
                        s &&
                        s.length < 60 &&
                        !Object.keys(skills).some((k) =>
                            [k, ...skills[k]].some((a) => normalize(a) === normalize(s))
                        )
                ),
        ]),
    ];
    const rules = terms
        .map((name) => ({
            name,
            patterns: [name, ...(Object.hasOwn(skills, name) ? skills[name] : [])].map(pattern),
        }))
        .filter((r) => r.patterns.some((p) => p.test(jd)));
    const match = (text: string) =>
        rules.filter((r) => r.patterns.some((p) => p.test(normalize(text)))).map((r) => r.name);
    const required = rules.map((r) => r.name);
    const lines = job.inventory.entries.flatMap((e) =>
        e.bullets.map((b) => {
            const hits = match(b.text);
            const relevance = Math.round((100 * hits.length) / Math.max(required.length, 1));
            return {
                ...b,
                hits,
                rank: job.overrides[b.id] ?? relevance,
                pinned: job.pinned.includes(b.id),
                hidden: job.hidden.includes(b.id) && !job.pinned.includes(b.id),
            };
        })
    );
    const found = new Set([
        ...match(job.inventory.skills.join(', ')),
        ...lines.filter((b) => !b.hidden).flatMap((b) => b.hits),
    ]);
    const missing = required.filter((t) => !found.has(t));
    return {
        required,
        missing,
        lines,
        coverage: required.length ? Math.round((1 - missing.length / required.length) * 100) : null,
    };
}
