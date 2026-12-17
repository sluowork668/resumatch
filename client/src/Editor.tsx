import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    Check,
    ChevronDown,
    Download,
    Pin,
    RefreshCw,
    Trash2,
    Eye,
    SlidersHorizontal,
    History,
} from 'lucide-react';
import type { Job, Inventory } from '../../core/model.ts';
import { stages } from '../../core/model.ts';
import { analyze } from '../../core/match.ts';
import { date, request, type Version } from './main';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
type Preview = { pages: number; removed: string[]; overflow: boolean; pdf: string };
type Props = {
    base: string;
    inventory: Inventory;
    job: Job;
    edit: (j: Job) => void;
    remove: () => void;
    restore: (id: string) => void;
    save: (download?: boolean) => void;
    busy: boolean;
    saved: boolean;
    back: () => void;
    versions: Version[];
};
function Page({ pdf, page }: { pdf: string; page: number }) {
    const ref = useRef<HTMLCanvasElement>(null),
        [error, setError] = useState(false);
    useEffect(() => {
        let alive = true,
            release = () => {};
        async function draw() {
            const lib = await import('pdfjs-dist');
            if (!alive) return;
            lib.GlobalWorkerOptions.workerSrc = worker;
            const task = lib.getDocument({
                data: Uint8Array.from(atob(pdf), (x) => x.charCodeAt(0)),
                useSystemFonts: true,
            });
            release = () => {
                void task.destroy();
            };
            const document = await task.promise;
            const sheet = await document.getPage(page);
            const viewport = sheet.getViewport({ scale: 2 });
            const canvas = window.document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await sheet.render({ canvas, viewport }).promise;
            if (!alive || !ref.current) return;
            ref.current.width = canvas.width;
            ref.current.height = canvas.height;
            ref.current.getContext('2d')?.drawImage(canvas, 0, 0);
            setError(false);
        }
        draw().catch(() => {
            if (alive) setError(true);
        });
        return () => {
            alive = false;
            release();
        };
    }, [pdf, page]);
    return error ? (
        <p>Preview unavailable. Check your browser PDF support.</p>
    ) : (
        <canvas aria-label={'Resume page ' + page} ref={ref} />
    );
}
export default function Editor({
    job: j,
    inventory,
    edit,
    back,
    save,
    busy,
    remove,
    restore,
    versions,
    saved,
    base,
}: Props) {
    const [preview, setPreview] = useState<Preview>(),
        [err, setErr] = useState(''),
        [panel, setPanel] = useState('Match'),
        [mobile, setMobile] = useState(false);
    const set = (partial: Partial<Job>) => edit({ ...j, ...partial });
    const match = useMemo(() => analyze(j), [j]);
    const toggle = (a: string[], id: string) =>
        a.includes(id) ? a.filter((x) => x !== id) : [...a, id];
    useEffect(() => {
        const c = new AbortController();
        setPreview(undefined);
        setErr('');
        const timer = setTimeout(
            () =>
                request<Preview>(
                    base,
                    '/preview',
                    'POST',
                    { ...j, company: j.company.trim() || 'Draft', role: j.role.trim() || 'Draft' },
                    c.signal
                )
                    .then((x) => {
                        if (!c.signal.aborted) setPreview(x);
                    })
                    .catch((e) => {
                        if (!c.signal.aborted) setErr(e.message);
                    }),
            300
        );
        return () => {
            clearTimeout(timer);
            c.abort();
        };
    }, [j, base]);
    const dropped = preview?.removed ?? [];
    const selected = match.lines.filter((x) => !x.hidden && !dropped.includes(x.id));
    const ready = !!j.company.trim() && !!j.role.trim();
    return (
        <div className={'editor ' + (mobile ? 'showPreview' : '')}>
            <header>
                <button onClick={back} aria-label="Back to applications">
                    <ArrowLeft />
                </button>
                <strong>{j.company || 'New application'}</strong>
                <div className="spacer" />
                <button
                    className="mobile"
                    aria-label="Toggle PDF preview"
                    onClick={() => setMobile(!mobile)}
                >
                    {mobile ? <SlidersHorizontal /> : <Eye />}
                </button>
                <button className="secondary" disabled={busy || !ready} onClick={() => save()}>
                    Save
                </button>
                <button
                    className="primary"
                    disabled={busy || !ready || !preview || preview.overflow}
                    onClick={() => save(true)}
                >
                    <Download />
                    Export PDF
                </button>
            </header>
            <div className="split">
                <fieldset className="controls" disabled={busy}>
                    <div className="grid2">
                        <label>
                            Position
                            <input
                                placeholder="Solutions Engineer"
                                value={j.role}
                                onChange={(e) => set({ role: e.target.value })}
                            />
                        </label>
                        <label>
                            Company
                            <input
                                placeholder="Company name"
                                value={j.company}
                                onChange={(e) => set({ company: e.target.value })}
                            />
                        </label>
                    </div>
                    {!ready && <p>Enter a position and company to save or export.</p>}
                    <div className="tabs">
                        {['Match', 'Content', 'Settings', 'History'].map((t) => (
                            <button
                                key={t}
                                className={t === panel ? 'current' : ''}
                                onClick={() => setPanel(t)}
                            >
                                {t}
                            </button>
                        ))}
                    </div>
                    {panel === 'Match' && (
                        <>
                            <label>
                                Job description
                                <textarea
                                    rows={5}
                                    value={j.jd}
                                    placeholder="Paste the job requirements here…"
                                    onChange={(e) => set({ jd: e.target.value })}
                                />
                            </label>
                            <div className="report">
                                <div className="flex">
                                    <h3>Skill coverage</h3>
                                    <div className="spacer" />
                                    <strong>
                                        {match.coverage === null ? '—' : match.coverage + '%'}
                                    </strong>
                                </div>
                                <div className="progress">
                                    <div style={{ width: (match.coverage ?? 0) + '%' }} />
                                </div>
                                <p>
                                    {match.required.length
                                        ? `${match.required.length - match.missing.length} of ${match.required.length} recognized terms found in skills or enabled bullets, before page fitting.`
                                        : 'No recognized terms yet. Add relevant skills in your inventory.'}{' '}
                                    This is not an ATS prediction.
                                </p>
                                <div className="chips">
                                    {match.required
                                        .filter((t) => !match.missing.includes(t))
                                        .map((t) => (
                                            <span key={t}>
                                                <Check />
                                                {t}
                                            </span>
                                        ))}
                                </div>
                                {!!match.missing.length && (
                                    <>
                                        <small>Missing from this draft</small>
                                        <div className="chips missing">
                                            {match.missing.map((t) => (
                                                <span key={t}>{t}</span>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                            <div className="flex">
                                <h3>Strongest evidence</h3>
                                <div className="spacer" />
                                <button className="link" onClick={() => setPanel('Content')}>
                                    Edit bullets →
                                </button>
                            </div>
                            {selected
                                .filter((l) => l.hits.length)
                                .sort((a, b) => b.hits.length - a.hits.length)
                                .slice(0, 3)
                                .map((l) => (
                                    <div key={l.id} className="evidence">
                                        {l.text}
                                        <small>{l.hits.join(' · ')}</small>
                                    </div>
                                ))}
                        </>
                    )}
                    {panel === 'Content' && (
                        <>
                            <p>
                                Pin a bullet to protect it. Priority defaults to its share of
                                matched job terms. Lower values are trimmed first.
                            </p>
                            {j.inventory.entries.map((e) => (
                                <section key={e.id}>
                                    <h3>{e.title}</h3>
                                    {e.bullets.map((b) => {
                                        const l = match.lines.find((x) => x.id === b.id)!;
                                        return (
                                            <div
                                                className={
                                                    'bullet ' +
                                                    (dropped.includes(b.id) ? 'trimmed' : '')
                                                }
                                                key={b.id}
                                            >
                                                <textarea
                                                    aria-label="Edit bullet"
                                                    value={b.text}
                                                    onChange={(ev) =>
                                                        set({
                                                            inventory: {
                                                                ...j.inventory,
                                                                entries: j.inventory.entries.map(
                                                                    (x) =>
                                                                        x.id === e.id
                                                                            ? {
                                                                                  ...x,
                                                                                  bullets:
                                                                                      x.bullets.map(
                                                                                          (y) =>
                                                                                              y.id ===
                                                                                              b.id
                                                                                                  ? {
                                                                                                        ...y,
                                                                                                        text: ev
                                                                                                            .target
                                                                                                            .value,
                                                                                                    }
                                                                                                  : y
                                                                                      ),
                                                                              }
                                                                            : x
                                                                ),
                                                            },
                                                        })
                                                    }
                                                />
                                                <small>
                                                    {l.hits.join(' · ') || 'No matching terms'}
                                                </small>
                                                <div className="flex">
                                                    <label>
                                                        <input
                                                            type="checkbox"
                                                            checked={!l.hidden}
                                                            disabled={l.pinned}
                                                            onChange={() =>
                                                                set({
                                                                    hidden: toggle(j.hidden, b.id),
                                                                })
                                                            }
                                                        />
                                                        Include
                                                    </label>
                                                    <button
                                                        aria-pressed={l.pinned}
                                                        onClick={() =>
                                                            set({
                                                                pinned: toggle(j.pinned, b.id),
                                                                hidden: j.hidden.filter(
                                                                    (x) => x !== b.id
                                                                ),
                                                            })
                                                        }
                                                    >
                                                        <Pin />
                                                        {l.pinned ? 'Pinned' : 'Pin'}
                                                    </button>
                                                    <div className="spacer" />
                                                    <label>
                                                        Priority{' '}
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="100"
                                                            value={l.rank}
                                                            onChange={(ev) =>
                                                                set({
                                                                    overrides: {
                                                                        ...j.overrides,
                                                                        [b.id]: Math.max(
                                                                            0,
                                                                            Math.min(
                                                                                100,
                                                                                Math.round(
                                                                                    +ev.target.value
                                                                                )
                                                                            )
                                                                        ),
                                                                    },
                                                                })
                                                            }
                                                        />
                                                    </label>
                                                </div>
                                                {dropped.includes(b.id) && (
                                                    <small>
                                                        Removed for page limit · Pin to restore
                                                    </small>
                                                )}
                                            </div>
                                        );
                                    })}
                                    {!e.bullets.length && e.kind !== 'Education' && (
                                        <small>
                                            Add a bullet in your inventory to include this entry.
                                        </small>
                                    )}
                                </section>
                            ))}
                            <button className="secondary" onClick={() => set({ overrides: {} })}>
                                Reset priorities
                            </button>
                        </>
                    )}
                    {panel === 'Settings' && (
                        <>
                            <label>
                                Application stage
                                <select
                                    value={j.stage}
                                    onChange={(e) => set({ stage: e.target.value as Job['stage'] })}
                                >
                                    {stages.map((x) => (
                                        <option key={x}>{x}</option>
                                    ))}
                                </select>
                            </label>
                            <div className="grid2">
                                {(['pages', 'font'] as const).map((field, i) => (
                                    <label key={field}>
                                        {i ? 'Font size (pt)' : 'Page limit'}
                                        <select
                                            value={j[field]}
                                            onChange={(e) => set({ [field]: +e.target.value })}
                                        >
                                            {(i ? [9, 10, 11, 12] : [1, 2, 3]).map((n) => (
                                                <option key={n}>{n}</option>
                                            ))}
                                        </select>
                                    </label>
                                ))}
                            </div>
                            <p>
                                Each draft stores an independent copy. Refreshing replaces this
                                draft’s content with your latest inventory.
                            </p>
                            <button
                                className="secondary"
                                onClick={() => {
                                    if (
                                        confirm(
                                            'Replace draft content and priorities with your saved inventory?'
                                        )
                                    )
                                        set({ inventory, hidden: [], pinned: [], overrides: {} });
                                }}
                            >
                                <RefreshCw />
                                Refresh inventory
                            </button>
                            {saved && (
                                <button className="danger" onClick={remove}>
                                    <Trash2 />
                                    Delete application
                                </button>
                            )}
                        </>
                    )}
                    {panel === 'History' && (
                        <>
                            <h3>
                                <History /> Saved PDFs
                            </h3>
                            <p>
                                Exporting creates a new version. Restore loads a copy for editing.
                            </p>
                            {versions.map((v, i) => (
                                <div className="evidence" key={v.id}>
                                    Version {versions.length - i} · {date(v.date)}
                                    <div className="flex">
                                        <a href={base + '/versions/' + v.id + '?download=1'}>
                                            Download
                                        </a>
                                        <button className="link" onClick={() => restore(v.id)}>
                                            Restore
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </>
                    )}
                </fieldset>
                <section className="preview">
                    <div className="previewhead">
                        <span>Live preview</span>
                        <div className="spacer" />
                        {preview && (
                            <span>
                                {preview.pages} / {j.pages} {j.pages === 1 ? 'page' : 'pages'}
                            </span>
                        )}
                        <ChevronDown />
                    </div>
                    {err && <p className="alert">{err}</p>}
                    {preview?.overflow && (
                        <p className="alert">
                            Page limit exceeded. Increase the limit or unpin content.
                        </p>
                    )}
                    {!!dropped.length && (
                        <details className="alert">
                            <summary>{dropped.length} bullets trimmed to fit · Review</summary>
                            {dropped.map((id) => (
                                <p key={id}>{match.lines.find((b) => b.id === id)?.text}</p>
                            ))}
                            <button
                                onClick={() => {
                                    setPanel('Content');
                                    setMobile(false);
                                }}
                            >
                                Edit and pin bullets →
                            </button>
                        </details>
                    )}
                    {preview
                        ? Array.from({ length: preview.pages }, (_, i) => (
                              <Page key={i} page={i + 1} pdf={preview.pdf} />
                          ))
                        : !err && <p>Preparing PDF…</p>}
                </section>
            </div>
        </div>
    );
}
