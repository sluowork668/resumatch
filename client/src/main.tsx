import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
    LayoutDashboard,
    Layers,
    FileText,
    ArrowUpRight,
    Search,
    Plus,
    ChevronDown,
    Check,
    Clock3,
    PanelLeft,
    Menu,
    Trash2,
    SlidersHorizontal,
    BriefcaseBusiness,
    MessageCircle,
    PenLine,
    ShieldCheck,
    FolderOpen,
    ArrowRight,
    BookOpen,
} from 'lucide-react';
import '@fontsource-variable/inter';
import './style.css';
import {
    newJob,
    stages,
    uid,
    type Job,
    type Inventory,
    type Saved,
    type Revision,
    type Entry,
} from '../../core/model.ts';
import { analyze } from '../../core/match.ts';
import Editor from './Editor';
type Space = 'sample' | 'personal';
export type Version = Omit<Revision, 'job'> & { job: Pick<Job, 'role' | 'company'> };
type Data = { inventory: Inventory; jobs: Saved[]; versions: Version[] };
const today = (d: string) =>
    new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const date = (d: string) =>
    today(d) +
    ' · ' +
    new Date(d).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    });
export async function request<T>(
    base: string,
    path: string,
    method = 'GET',
    body?: unknown,
    signal?: AbortSignal
): Promise<T> {
    const res = await fetch(base + path, {
        method,
        body: body ? JSON.stringify(body) : undefined,
        headers: { 'Content-Type': 'application/json' },
        signal,
    });
    if (!res.ok)
        throw Error((await res.json().catch(() => null))?.error || 'Local server unavailable.');
    return res.json();
}
const sections = ['Applications', 'Career inventory', 'Resume history'];
const colors = ['#624bc1', '#197767', '#c25c3e', '#2d629d', '#485737', '#8f4476'];
function App() {
    const [space, setSpace] = useState<Space>('sample'),
        [data, setData] = useState<Data>(),
        [page, setPage] = useState(0);
    const [job, setJob] = useState<Job>(),
        [query, setQuery] = useState(''),
        [filter, setFilter] = useState('All'),
        [sidebar, setSidebar] = useState(false);
    const [notice, setNotice] = useState(''),
        [error, setError] = useState(''),
        [busy, setBusy] = useState(false),
        [library, setLibrary] = useState<Inventory>();
    const dirty = useRef(false);
    const base = '/api/' + space;
    async function refresh() {
        setData(await request<Data>(base, '/state'));
    }
    useEffect(() => {
        const c = new AbortController();
        request<Data>(base, '/state', 'GET', undefined, c.signal)
            .then(setData)
            .catch((e) => {
                if (!c.signal.aborted) setError(e.message);
            });
        return () => c.abort();
    }, [base]);
    useEffect(() => {
        const protect = (e: BeforeUnloadEvent) => {
            if (dirty.current) e.preventDefault();
        };
        window.addEventListener('beforeunload', protect);
        return () => window.removeEventListener('beforeunload', protect);
    }, []);
    useEffect(() => {
        if (notice) {
            const t = setTimeout(() => setNotice(''), 3000);
            return () => clearTimeout(t);
        }
    }, [notice]);
    const leave = () => !busy && (!dirty.current || window.confirm('Discard unsaved changes?'));
    function nav(n: number, j?: Job) {
        if (!leave()) return false;
        dirty.current = false;
        setPage(n);
        setJob(j);
        setLibrary(undefined);
        setSidebar(false);
        setError('');
        setQuery('');
        setFilter('All');
        window.scrollTo(0, 0);
        return true;
    }
    async function task(fn: () => Promise<void>) {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await fn();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    if (!data) return <div className="loading">{error || 'Opening workspace…'}</div>;
    const { jobs, versions, inventory } = data;
    function save(exportPdf = false) {
        if (!job) return;
        task(async () => {
            await request(base, '/jobs', 'PUT', job);
            dirty.current = false;
            await refresh();
            if (exportPdf) {
                const v = await request<Revision>(base, '/versions', 'POST', job);
                const link = document.createElement('a');
                link.href = base + '/versions/' + v.id + '?download=1';
                link.download = 'resume.pdf';
                link.click();
                await refresh();
            }
            setNotice(exportPdf ? 'PDF saved to resume history' : 'Application saved');
        });
    }
    function openJob() {
        if (!inventory.name || !inventory.entries.length) {
            if (nav(1)) setNotice('Add your name and first entry to get started.');
            return;
        }
        nav(3, newJob(inventory));
    }
    function edit(j: Job) {
        dirty.current = true;
        setJob(j);
    }
    const status = (
        <>
            {' '}
            {notice && (
                <div className="toast" role="status">
                    <Check size={17} />
                    {notice}
                </div>
            )}
            {error && (
                <div role="alert" onClick={() => setError('')}>
                    {error} ×
                </div>
            )}
        </>
    );
    if (job)
        return (
            <>
                {status}
                <Editor
                    key={job.id}
                    job={job}
                    edit={edit}
                    saved={jobs.some((j) => j.id === job.id)}
                    base={base}
                    inventory={inventory}
                    busy={busy}
                    back={() => nav(0)}
                    save={save}
                    versions={versions.filter((v) => v.jobId === job.id)}
                    restore={(id) => {
                        if (leave())
                            task(async () => {
                                edit(await request<Job>(base, '/versions/' + id));
                                setNotice('Restored as draft. Save to keep changes.');
                            });
                    }}
                    remove={() => {
                        if (confirm('Delete application and all its saved PDFs?')) {
                            dirty.current = false;
                            task(async () => {
                                await request(base, '/jobs/' + job.id, 'DELETE');
                                await refresh();
                                setJob(undefined);
                                setPage(0);
                            });
                        }
                    }}
                />
            </>
        );
    const shown = jobs.filter(
        (j) =>
            (filter === 'All' || j.stage === filter) &&
            (j.company + ' ' + j.role).toLowerCase().includes(query.toLowerCase())
    );
    const metrics = [
        ['Total applications', jobs.length, BriefcaseBusiness],
        ['In draft', jobs.filter((j) => j.stage === 'Draft').length, PenLine],
        ['Interviews', jobs.filter((j) => j.stage === 'Interview').length, MessageCircle],
        ['Saved resumes', versions.length, FileText],
    ] as const;
    return (
        <div className="shell">
            {status}
            {sidebar && (
                <button
                    className="shade"
                    aria-label="Close navigation"
                    onClick={() => setSidebar(false)}
                />
            )}
            <aside className={sidebar ? 'open' : ''}>
                <div className="brand">
                    <div className="mark">
                        <Layers />
                    </div>
                    ResuMatch
                </div>
                <div className="micro">WORKSPACE</div>
                <nav>
                    {[LayoutDashboard, FolderOpen, Clock3].map((Icon, i) => (
                        <button
                            key={i}
                            className={i === page ? 'active' : ''}
                            onClick={() => nav(i)}
                        >
                            <Icon />
                            {sections[i]}
                        </button>
                    ))}
                </nav>
                <div className="spacer" />
                <div className="local">
                    <ShieldCheck /> <b>Local workspace</b>
                    <p>Saved on this device. Your sample and personal data stay separate.</p>
                </div>
                <button className="identity" onClick={() => nav(1)}>
                    <span className="avatar">
                        {inventory.name
                            .split(' ')
                            .map((x) => x[0])
                            .join('')
                            .slice(0, 2) || 'ME'}
                    </span>
                    <span>
                        {inventory.name || 'My profile'}
                        <small>{space === 'sample' ? 'Sample profile' : 'Personal profile'}</small>
                    </span>
                    <ArrowUpRight />
                </button>
            </aside>
            <main>
                <header>
                    <button
                        aria-label="Navigation"
                        className="mobile"
                        onClick={() => setSidebar(true)}
                    >
                        <Menu />
                    </button>
                    <PanelLeft className="desktop" />
                    <span className="desktop">Workspace &nbsp; / &nbsp;</span>
                    <strong>{sections[page]}</strong>
                    <div className="spacer" />
                    <label className="select space">
                        <i />
                        {space === 'sample' ? 'Sample data' : 'My data'}
                        <ChevronDown />
                        <select
                            aria-label="Workspace"
                            disabled={busy}
                            value={space}
                            onChange={(e) => {
                                if (nav(0)) {
                                    setData(undefined);
                                    setSpace(e.target.value as Space);
                                }
                            }}
                        >
                            <option value="sample">Sample data</option>
                            <option value="personal">My data</option>
                        </select>
                    </label>
                </header>
                <div className="content">
                    {page === 0 && (
                        <>
                            <div className="title">
                                <div>
                                    <h1>Applications</h1>
                                    <p>Tailor a resume for each role and track your progress.</p>
                                </div>
                                <button className="primary" onClick={openJob}>
                                    <Plus />
                                    New application
                                </button>
                            </div>
                            <div className="metrics">
                                {metrics.map(([name, n, Icon], i) => (
                                    <button
                                        key={name}
                                        onClick={() =>
                                            i === 3
                                                ? nav(2)
                                                : setFilter(['All', 'Draft', 'Interview'][i])
                                        }
                                    >
                                        <div>
                                            <small>{name}</small>
                                            <b>{n}</b>
                                        </div>
                                        <span>
                                            <Icon />
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <section className="table">
                                <div className="toolbar">
                                    <label className="search">
                                        <Search />
                                        <input
                                            aria-label="Search applications"
                                            placeholder="Search roles or companies"
                                            value={query}
                                            onChange={(e) => setQuery(e.target.value)}
                                        />
                                    </label>
                                    <label className="select">
                                        <SlidersHorizontal />
                                        {filter === 'All' ? 'All stages' : filter}
                                        <ChevronDown />
                                        <select
                                            aria-label="Filter stage"
                                            value={filter}
                                            onChange={(e) => setFilter(e.target.value)}
                                        >
                                            {['All', ...stages].map((s) => (
                                                <option key={s}>{s}</option>
                                            ))}
                                        </select>
                                    </label>
                                </div>
                                <div className="row labels">
                                    <span>Position / Company</span>
                                    <span>Skill coverage</span>
                                    <span>Stage</span>
                                    <span>Last updated</span>
                                    <span />
                                </div>
                                {shown.map((j) => {
                                    const score = analyze(j).coverage;
                                    return (
                                        <button
                                            key={j.id}
                                            className="row"
                                            onClick={() => nav(3, j)}
                                        >
                                            <span className="job">
                                                <span
                                                    className="avatar"
                                                    style={{
                                                        background:
                                                            colors[jobs.indexOf(j) % colors.length],
                                                    }}
                                                >
                                                    {j.company[0]}
                                                </span>
                                                <span>
                                                    {j.role}
                                                    <small>{j.company}</small>
                                                </span>
                                            </span>
                                            <span className="meter">
                                                {score === null ? '—' : score + '%'}
                                                <i>
                                                    <em style={{ width: (score ?? 0) + '%' }} />
                                                </i>
                                            </span>
                                            <span>
                                                <span className={'pill ' + j.stage}>{j.stage}</span>
                                            </span>
                                            <small>{today(j.updated)}</small>
                                            <ArrowUpRight />
                                        </button>
                                    );
                                })}
                                {!shown.length && (
                                    <div className="empty">
                                        {jobs.length
                                            ? 'No matching applications.'
                                            : 'Start with your career inventory, then add your first role.'}
                                    </div>
                                )}
                                <div className="bottom">
                                    {shown.length} of {jobs.length} applications{' '}
                                    <span>Coverage uses recognized terms in your draft.</span>
                                </div>
                            </section>
                        </>
                    )}
                    {page === 1 && (
                        <Library
                            inv={library ?? inventory}
                            update={(x) => {
                                dirty.current = true;
                                setLibrary(x);
                            }}
                            save={() =>
                                task(async () => {
                                    await request(base, '/inventory', 'PUT', library ?? inventory);
                                    await refresh();
                                    dirty.current = false;
                                    setLibrary(undefined);
                                    setNotice('Inventory saved');
                                })
                            }
                            busy={busy}
                        />
                    )}
                    {page === 2 && (
                        <>
                            <div className="title">
                                <div>
                                    <h1>Resume history</h1>
                                    <p>Every export keeps its own PDF and application details.</p>
                                </div>
                            </div>
                            {versions.length === 0 && (
                                <div className="empty">
                                    <BookOpen />
                                    <p>Export your first resume to see it here.</p>
                                    <button className="secondary" onClick={() => nav(0)}>
                                        Applications <ArrowRight />
                                    </button>
                                </div>
                            )}
                            {versions.map((v) => {
                                const j = jobs.find((x) => x.id === v.jobId);
                                return (
                                    <div key={v.id} className="revision">
                                        <FileText />
                                        <div>
                                            <b>
                                                {v.job.role} · {v.job.company}
                                            </b>
                                            <small>
                                                {date(v.date)} · {v.pages} page(s)
                                            </small>
                                        </div>
                                        <div className="spacer" />
                                        <button onClick={() => j && nav(3, j)}>History</button>
                                        <a href={base + '/versions/' + v.id + '?download=1'}>
                                            Download
                                        </a>
                                    </div>
                                );
                            })}
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}
function Library({
    inv,
    update,
    save,
    busy,
}: {
    inv: Inventory;
    update: (i: Inventory) => void;
    save: () => void;
    busy: boolean;
}) {
    const [tab, setTab] = useState('Profile'),
        [open, setOpen] = useState('');
    const fields = [
        ['name', 'Full name'],
        ['contact', 'Email, phone and location'],
        ['links', 'Portfolio and profile links'],
    ] as const;
    const change = (entry: Entry) =>
        update({ ...inv, entries: inv.entries.map((e) => (e.id === entry.id ? entry : e)) });
    return (
        <fieldset disabled={busy}>
            <div className="title">
                <div>
                    <h1>Career inventory</h1>
                    <p>New applications start with a copy of your saved entries.</p>
                </div>
                <button className="primary" onClick={save}>
                    Save inventory
                </button>
            </div>
            <div className="tabs">
                {['Profile', 'Experience', 'Projects', 'Education', 'Skills'].map((t) => (
                    <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={t === tab ? 'current' : ''}
                    >
                        {t}
                    </button>
                ))}
            </div>
            <div className="panel">
                {tab === 'Profile' ? (
                    fields.map(([key, title]) => (
                        <label key={key}>
                            {title}
                            <input
                                maxLength={350}
                                value={inv[key]}
                                onChange={(e) => update({ ...inv, [key]: e.target.value })}
                            />
                        </label>
                    ))
                ) : tab === 'Skills' ? (
                    <label>
                        Skills · separate with commas
                        <textarea
                            rows={6}
                            defaultValue={inv.skills.join(', ')}
                            onChange={(e) =>
                                update({
                                    ...inv,
                                    skills: [
                                        ...new Set(
                                            e.target.value
                                                .split(',')
                                                .map((s) => s.trim())
                                                .filter(Boolean)
                                        ),
                                    ],
                                })
                            }
                        />
                    </label>
                ) : (
                    <>
                        {inv.entries
                            .filter((e) => e.kind === tab)
                            .map((e) => (
                                <details
                                    key={e.id}
                                    open={open === e.id}
                                    onToggle={(ev) => {
                                        if (ev.currentTarget.open) setOpen(e.id);
                                        else if (open === e.id) setOpen('');
                                    }}
                                >
                                    <summary>
                                        {e.title || 'New entry'} · {e.subtitle}
                                    </summary>
                                    {(['title', 'subtitle', 'dates'] as const).map((k, i) => (
                                        <label key={k}>
                                            {
                                                [
                                                    tab === 'Experience'
                                                        ? 'Company'
                                                        : tab === 'Education'
                                                          ? 'School'
                                                          : 'Project name',
                                                    tab === 'Education'
                                                        ? 'Degree'
                                                        : 'Role / technologies',
                                                    'Dates',
                                                ][i]
                                            }
                                            <input
                                                value={e[k]}
                                                onChange={(ev) =>
                                                    change({ ...e, [k]: ev.target.value })
                                                }
                                            />
                                        </label>
                                    ))}
                                    {e.bullets.map((b) => (
                                        <div className="flex" key={b.id}>
                                            <textarea
                                                aria-label="Bullet text"
                                                value={b.text}
                                                onChange={(ev) =>
                                                    change({
                                                        ...e,
                                                        bullets: e.bullets.map((x) =>
                                                            x.id === b.id
                                                                ? { ...b, text: ev.target.value }
                                                                : x
                                                        ),
                                                    })
                                                }
                                            />
                                            <button
                                                aria-label="Remove bullet"
                                                onClick={() =>
                                                    change({
                                                        ...e,
                                                        bullets: e.bullets.filter(
                                                            (x) => x.id !== b.id
                                                        ),
                                                    })
                                                }
                                            >
                                                <Trash2 />
                                            </button>
                                        </div>
                                    ))}
                                    <div className="flex">
                                        <button
                                            className="secondary"
                                            onClick={() =>
                                                change({
                                                    ...e,
                                                    bullets: [
                                                        ...e.bullets,
                                                        { id: uid(), text: '' },
                                                    ],
                                                })
                                            }
                                        >
                                            <Plus /> Add bullet
                                        </button>
                                        <div className="spacer" />
                                        <button
                                            onClick={() => {
                                                if (confirm('Remove this entry?'))
                                                    update({
                                                        ...inv,
                                                        entries: inv.entries.filter(
                                                            (x) => x.id !== e.id
                                                        ),
                                                    });
                                            }}
                                        >
                                            Remove entry
                                        </button>
                                    </div>
                                </details>
                            ))}
                        <button
                            className="secondary"
                            onClick={() => {
                                const id = uid();
                                update({
                                    ...inv,
                                    entries: [
                                        ...inv.entries,
                                        {
                                            id,
                                            title: '',
                                            kind: tab as Entry['kind'],
                                            subtitle: '',
                                            dates: '',
                                            bullets: [],
                                        },
                                    ],
                                });
                                setOpen(id);
                            }}
                        >
                            <Plus />
                            Add entry
                        </button>
                    </>
                )}
            </div>
        </fieldset>
    );
}
createRoot(document.getElementById('root')!).render(<App />);
