"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PromptForm, type PromptFormValues } from "@/components/admin/prompt-form";
import styles from "../../../admin.module.css";

export default function EditPromptPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [initial, setInitial] = useState<Partial<PromptFormValues> | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetch(`/api/admin/prompts/${params.id}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Not found");
        return r.json();
      })
      .then((data) => {
        const p = data.prompt;
        setAnalytics(data.analytics);
        setInitial({
          title: p.title,
          slug: p.slug,
          description: p.description,
          prompt_text: p.prompt_text,
          category_id: p.category_id ?? "",
          preview_image_url: p.preview_image_url ?? "",
          preview_video_url: p.preview_video_url ?? "",
          preview_type: p.preview_type ?? "",
          preview_url: p.preview_url ?? "",
          visibility: p.visibility ?? "public",
          status: p.status,
          access_tier: p.access_tier,
          is_featured: p.is_featured,
          source_url: p.source_url ?? "",
          source_license: p.source_license ?? "",
          attribution: p.attribution ?? "",
          tag_names: (p.prompt_tags ?? []).map((pt: { tags: { name: string } }) => pt.tags?.name).filter(Boolean).join(", "),
        });
      })
      .catch(() => setError("Prompt not found or unavailable."));
  }, [params.id]);

  if (error) return <p className={styles.error}>{error}</p>;
  if (!initial) return <p>Loading prompt…</p>;

  async function deletePrompt() {
    if (!window.confirm("Delete this prompt? This action cannot be undone.")) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/admin/prompts/${params.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete this prompt. Please try again.");
      router.push("/admin/prompts?deleted=1");
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete this prompt. Check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className={styles.pageHeading}><div><span className={styles.eyebrow}>REFINE YOUR COLLECTION</span><h1>Make a good prompt even better.</h1><p>Fine-tune the words, refresh the preview, and save when you are ready.</p></div></div>
      {analytics && (
        <div className={styles.grid} style={{ marginBottom: "1rem" }}>
          {Object.entries(analytics).map(([k, v]) => (
            <div className={styles.card} key={k}><span>{k}</span><strong>{v}</strong></div>
          ))}
        </div>
      )}
      <div className={styles.actions}>
        <button className={styles.uploadBtnDanger} type="button" onClick={deletePrompt} disabled={deleting}>
          {deleting ? "Deleting…" : "Delete prompt"}
        </button>
      </div>
      {deleteError && <p className={styles.error} role="alert">{deleteError}</p>}
      <PromptForm initial={initial} promptId={params.id} />
    </>
  );
}
