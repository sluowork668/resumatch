import { newJob, type Inventory, type Entry, type Job } from './model.ts';
function item(
    id: string,
    kind: Entry['kind'],
    title: string,
    subtitle: string,
    dates: string,
    ...bullets: string[]
): Entry {
    return {
        id,
        kind,
        title,
        subtitle,
        dates,
        bullets: bullets.map((text, i) => ({ text, id: id + '-' + i })),
    };
}
export const sample: Inventory = {
    name: 'Alex Morgan',
    contact: 'Boston, MA   •   alex@example.com   •   (617) 555-0142',
    links: 'alex.example.com   /   github.com/example',
    skills: ['TypeScript', 'React', 'Node.js', 'Python', 'SQL', 'MongoDB', 'Docker', 'AWS', 'Git'],
    entries: [
        item(
            'atlas',
            'Experience',
            'Atlas Works',
            'Solutions Engineer',
            '2024 – Present',
            'Led discovery workshops with customer teams and translated onboarding requirements into API integration plans.',
            'Built Python automation for SQL data validation, cutting review time from two days to three hours.',
            'Delivered product demos and proof of concept deployments on AWS for sales teams.'
        ),
        item(
            'shore',
            'Experience',
            'Shoreline Labs',
            'Software Developer',
            '2022 – 2024',
            'Developed a React and TypeScript dashboard for support teams to monitor service health.',
            'Integrated Node.js services with MongoDB and added automated tests for core workflows.',
            'Packaged internal tools with Docker and maintained deployment documentation.'
        ),
        item(
            'search',
            'Projects',
            'Field Notes',
            'Document search assistant',
            '2025',
            'Built a RAG workflow in Python to search onboarding guides and surface cited passages.',
            'Created a React interface for support teams to verify answers against source documents.'
        ),
        item(
            'metrics',
            'Projects',
            'Signal Desk',
            'Operations dashboard',
            '2024',
            'Combined SQL queries and API data to track customer onboarding milestones.'
        ),
        item('school', 'Education', 'North Coast University', 'B.S. in Computer Science', '2022'),
    ],
};
export const examples: [string, string, Job['stage'], string][] = [
    [
        'Orbit Labs',
        'Solutions Engineer',
        'Draft',
        'Run customer discovery, deliver demos and develop proof of concept integrations with Python, SQL and REST APIs. Experience with AWS, Docker and Kubernetes is a plus.',
    ],
    [
        'Juniper',
        'Full-Stack Developer',
        'Interview',
        'Build React and TypeScript interfaces with Node.js, MongoDB and GraphQL. Own testing and deployment.',
    ],
    [
        'Forma',
        'Applied AI Engineer',
        'Applied',
        'Prototype AI applications in Python. Use RAG, LangChain, LLM and SQL to build customer integrations.',
    ],
    [
        'Meridian',
        'Forward Deployed Engineer',
        'Applied',
        'Lead customer discovery and onboarding. Deploy Python, Docker and Kubernetes services on AWS. Write documentation.',
    ],
    [
        'Cedar Systems',
        'Frontend Engineer',
        'Draft',
        'Build accessible React interfaces with TypeScript, CSS and HTML. Collaborate in Figma.',
    ],
    [
        'Pulseworks',
        'Technical Consultant',
        'Interview',
        'Support sales and customer onboarding with API demos, SQL, Salesforce and documentation.',
    ],
];
export function demoJobs() {
    return examples.map(([company, role, stage, jd]) => ({
        ...newJob(sample),
        company,
        role,
        stage,
        jd,
    }));
}
