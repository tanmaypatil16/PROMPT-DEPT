"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "../../admin.module.css";

type PromptRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  access_tier: string;
  is_featured: boolean;
  preview_image_url: string | null;
  preview_video_url: string | null;
  preview_url: string | null;
  updated_at: string;
  categories: { name: string } | null;
};

export default function AdminPromptsPage() {
  const [prompts, setPrompts] = useState<PromptRow[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [previewFilter, setPreviewFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState({ withPreview: 0, withoutPreview: 0 });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [debouncedQ, setDebouncedQ] = useState("");

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [q]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) { setLoading(true); setError(null); } });
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    if (status) params.set("status", status);
    if (previewFilter) params.set("preview", previewFilter);
    params.set("page", String(page));
    params.set("pageSize", "20");
    fetch(`/api/admin/prompts?${params}`, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed to load prompts");
        return r.json() as Promise<{ prompts: PromptRow[]; total: number }>;
      })
      .then((data) => {
        setPrompts(data.prompts);
        setTotal(data.total);
        setCounts({
          withPreview: data.prompts.filter((prompt: PromptRow) => prompt.preview_image_url || prompt.preview_video_url || prompt.preview_url).length,
          withoutPreview: data.prompts.filter((prompt: PromptRow) => !prompt.preview_image_url && !prompt.preview_video_url && !prompt.preview_url).length,
        });
      })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load prompts. Change a filter to retry."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [debouncedQ, status, previewFilter, page]);

  function changeFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }

  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          <span className={styles.eyebrow}>THE CATALOG</span><h1>Your ideas, all in one place.</h1>
          <p style={{ color: "var(--muted)" }}>Find a prompt, polish its preview, or share something new.</p>
        </div>
        <Link className={styles.btn} href="/admin/prompts/new">Add prompt</Link>
      </div>
      <div className={styles.toolbar}>
        <input aria-label="Search prompts" placeholder="Search title or slug" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Filter by status" value={status} onChange={(e) => changeFilter(setStatus, e.target.value)}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_review">Pending review</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
        <select value={previewFilter} onChange={(e) => changeFilter(setPreviewFilter, e.target.value)} aria-label="Filter by preview">
          <option value="">All previews</option>
          <option value="image">Image preview</option>
          <option value="video">Video preview</option>
          <option value="live">Live demo</option>
          <option value="missing">Missing preview</option>
        </select>
      </div>
      <div className={styles.grid} style={{ marginBottom: "1rem" }}>
        <div className={styles.card}><span>Current view with previews</span><strong>{counts.withPreview}</strong></div>
        <div className={styles.card}><span>Current view without previews</span><strong>{counts.withoutPreview}</strong></div>
      </div>
      {loading && <p>Loading…</p>}
      {error && <p className={styles.error}>{error}</p>}
      {!loading && !error && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Title</th><th>Status</th><th>Tier</th><th>Category</th><th>Updated</th></tr>
            </thead>
            <tbody>
              {prompts.length === 0 && <tr><td colSpan={5}>No prompts match. Try another filter or add a prompt.</td></tr>}
              {prompts.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/admin/prompts/${p.id}`}>{p.title}</Link></td>
                  <td>{p.status}</td>
                  <td>{p.access_tier}</td>
                  <td>{p.categories?.name ?? "—"}</td>
                  <td>{new Date(p.updated_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && total > 20 && (
        <div className={styles.pagination}>
          <button type="button" className={styles.btnGhost} disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span>Page {page} of {Math.ceil(total / 20)}</span>
          <button type="button" className={styles.btnGhost} disabled={page >= Math.ceil(total / 20)} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      )}
    </>
  );
}
