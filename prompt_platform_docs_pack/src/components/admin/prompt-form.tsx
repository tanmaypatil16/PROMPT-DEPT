"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "@/app/admin/admin.module.css";
import { saveWithMedia } from "@/lib/prompts/save-with-media";
import { PreviewUploader } from "@/components/admin/preview-uploader";

type Category = { id: string; name: string };

export type PromptFormValues = {
  title: string;
  slug: string;
  description: string;
  prompt_text: string;
  category_id: string;
  preview_image_url: string;
  preview_video_url: string;
  preview_type: "" | "image" | "video" | "external";
  preview_url: string;
  visibility: "public" | "private";
  status: string;
  access_tier: string;
  is_featured: boolean;
  source_url: string;
  source_license: string;
  attribution: string;
  tag_names: string;
};

const defaults: PromptFormValues = {
  title: "",
  slug: "",
  description: "",
  prompt_text: "",
  category_id: "",
  preview_image_url: "",
  preview_video_url: "",
  preview_type: "",
  preview_url: "",
  visibility: "public",
  status: "draft",
  access_tier: "free",
  is_featured: false,
  source_url: "",
  source_license: "",
  attribution: "",
  tag_names: "",
};

export function PromptForm({
  initial,
  promptId,
  onSaved,
}: {
  initial?: Partial<PromptFormValues>;
  promptId?: string;
  onSaved?: (slug: string) => void;
}) {
  const [values, setValues] = useState<PromptFormValues>({ ...defaults, ...initial });
  const [savedId, setSavedId] = useState(promptId);
  const [files, setFiles] = useState<{ image?: File; video?: File }>({});
  const fileInputs = useRef<Partial<Record<"image" | "video", HTMLInputElement | null>>>({});
  const [localMedia, setLocalMedia] = useState<{ image?: string; video?: string }>({});
  useEffect(() => {
    const image = files.image ? URL.createObjectURL(files.image) : undefined;
    const video = files.video ? URL.createObjectURL(files.video) : undefined;
    queueMicrotask(() => setLocalMedia({ image, video }));
    return () => { if (image) URL.revokeObjectURL(image); if (video) URL.revokeObjectURL(video); };
  }, [files]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (promptId) return;
    try {
      const saved = window.localStorage.getItem("prompt-dept:admin-draft");
      if (!saved) return;
      const parsed = JSON.parse(saved);
      const restored = Object.fromEntries(Object.entries(defaults).filter(([key, value]) => typeof parsed?.[key] === typeof value).map(([key]) => [key, parsed[key]])) as Partial<PromptFormValues>;
      queueMicrotask(() => setValues((current) => ({ ...current, ...restored })));
    } catch {
      // Draft persistence is optional when browser storage is unavailable.
    }
  }, [promptId]);

  useEffect(() => {
    if (savedId) return;
    const timeout = window.setTimeout(() => {
      try { window.localStorage.setItem("prompt-dept:admin-draft", JSON.stringify(values)); } catch { /* Keep editor usable without storage. */ }
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [savedId, values]);

  useEffect(() => {
    fetch("/api/admin/categories").then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d: { categories: Category[] }) => setCategories(d.categories ?? []))
      .catch(() => setError("Categories could not load. You can save as Uncategorized or reload."));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    const body = {
      ...values,
      category_id: values.category_id || null,
      preview_image_url: values.preview_image_url || null,
      preview_video_url: values.preview_video_url || null,
      preview_type: values.preview_type || null,
      preview_url: values.preview_url || null,
      source_url: values.source_url || null,
      source_license: values.source_license || null,
      attribution: values.attribution || null,
      tag_names: values.tag_names.split(/[,;|]/).map((t) => t.trim()).filter(Boolean),
    };
    try {
      const saved = await saveWithMedia({ id: savedId, body, files,
        onCreated: (prompt) => { setSavedId(prompt.id); setValues((current) => ({ ...current, slug: prompt.slug })); },
        onProgress: setSuccess,
        onUploaded: (type, prompt) => {
          setValues((current) => ({ ...current,
            ...(type === "image" ? { preview_image_url: prompt.preview_image_url ?? "" } : { preview_video_url: prompt.preview_video_url ?? "" }),
            preview_type: prompt.preview_type ?? "",
          }));
          setFiles((current) => ({ ...current, [type]: undefined }));
          const input = fileInputs.current[type];
          if (input) input.value = "";
        },
      });
      setSuccess(values.status === "published" ? "Prompt published." : "Draft saved. You can keep editing.");
      try { window.localStorage.removeItem("prompt-dept:admin-draft"); } catch { /* Optional browser storage. */ }
      onSaved?.(saved.slug);
    } catch (error) {
      setSuccess(null);
      setError(error instanceof Error ? error.message : "Could not save. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <p className={styles.editorHelp}>Write your prompt, add a preview, and choose when to publish. Start with a title and the prompt itself. Everything else is optional.</p>
      <fieldset disabled={saving} className={styles.editorFieldset}>
      <div className={styles.editorLayout}>
      <div className={styles.editorFields}>
      <section className={styles.formSection}>
        <h2>Give it a name</h2>
      <label>Title<input required maxLength={300} value={values.title} onChange={(e) => setValues({ ...values, title: e.target.value })} /></label>

      <label>Short description<textarea value={values.description} onChange={(e) => setValues({ ...values, description: e.target.value })} /></label>
      </section>
      <section className={styles.formSection}>
        <h2>The words to copy</h2>
      <label>Prompt text<textarea required maxLength={50000} rows={10} placeholder="Paste the full prompt users will copy..." value={values.prompt_text} onChange={(e) => setValues({ ...values, prompt_text: e.target.value })} /></label>
      </section>
      <section className={styles.formSection}>
        <h2>Help people find it</h2>
      <label>
        Category
        <select value={values.category_id} onChange={(e) => setValues({ ...values, category_id: e.target.value })}>
          <option value="">Uncategorized</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>Tags (comma-separated)<input value={values.tag_names} onChange={(e) => setValues({ ...values, tag_names: e.target.value })} /></label>
      </section>
      <section className={styles.formSection}>
        <h2>Show the possibilities</h2>
      <p className={styles.editorHelp}>Choose an image (JPG, PNG, WebP - up to 15 MB) or video (MP4, WebM - up to 50 MB). An image also works as a video cover.</p>
      {(["image", "video"] as const).map((type) => <label key={type}>
        {type === "image" ? "Image / video cover" : "Video preview"}
        <input ref={(input) => { fileInputs.current[type] = input; }} type="file" accept={type === "image" ? "image/jpeg,image/png,image/webp" : "video/mp4,video/webm"} onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const allowed = type === "image" ? ["image/jpeg", "image/png", "image/webp"] : ["video/mp4", "video/webm"];
          if (!allowed.includes(file.type) || file.size > (type === "image" ? 15 : 50) * 1024 * 1024) {
            setError(`Choose a supported ${type} within the size limit.`); event.target.value = ""; return;
          }
          setError(null); setFiles((current) => ({ ...current, [type]: file }));
        }} />
        {files[type] && <button type="button" className={styles.btnGhost} onClick={() => {
          setFiles((current) => ({ ...current, [type]: undefined }));
          const input = fileInputs.current[type];
          if (input) input.value = "";
        }}>Cancel selected {type}</button>}
      </label>)}
      <details><summary>Use a media URL or manage saved files</summary>
        <label>Image URL<input type="url" value={values.preview_image_url} onChange={(e) => setValues({ ...values, preview_image_url: e.target.value })} /></label>
        <label>Video URL<input type="url" value={values.preview_video_url} onChange={(e) => setValues({ ...values, preview_video_url: e.target.value })} /></label>
        {savedId && <PreviewUploader promptId={savedId} previewImageUrl={values.preview_image_url} previewVideoUrl={values.preview_video_url}
          onMediaChanged={(updates) => setValues((current) => ({ ...current,
            ...(updates.preview_image_url !== undefined ? { preview_image_url: updates.preview_image_url ?? "" } : {}),
            ...(updates.preview_video_url !== undefined ? { preview_video_url: updates.preview_video_url ?? "" } : {}),
            preview_type: updates.preview_type ?? current.preview_type,
          }))} />}
      </details>
      </section>
      <section className={styles.formSection}>
        <h2>Live demo (optional)</h2>
      <label>Website preview URL (approved HTTPS host)<input value={values.preview_url} onChange={(e) => setValues({ ...values, preview_url: e.target.value })} placeholder="https://sites.google.com/..." /></label>
      </section>
      <section className={styles.formSection}>
        <h2>Ready when you are</h2>
      <label>Status
        <select value={values.status} onChange={(e) => setValues({ ...values, status: e.target.value })}>
          <option value="draft">Draft</option>
          <option value="pending_review">Pending review</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </label>
      <details><summary>Advanced settings & attribution</summary>
      <label>Slug<input value={values.slug} onChange={(e) => setValues({ ...values, slug: e.target.value })} placeholder="Generated from title" /></label>
      <label>Visibility
        <select value={values.visibility} onChange={(e) => setValues({ ...values, visibility: e.target.value as "public" | "private" })}>
          <option value="public">Public</option>
          <option value="private">Private</option>
        </select>
      </label>
      <label>Access tier
        <select value={values.access_tier} onChange={(e) => setValues({ ...values, access_tier: e.target.value })}>
          <option value="free">Free</option>
          <option value="premium">Premium</option>
        </select>
      </label>
      <label><input type="checkbox" checked={values.is_featured} onChange={(e) => setValues({ ...values, is_featured: e.target.checked })} /> Featured</label>
      <label>Source URL<input value={values.source_url} onChange={(e) => setValues({ ...values, source_url: e.target.value })} /></label>
      <label>License<input value={values.source_license} onChange={(e) => setValues({ ...values, source_license: e.target.value })} /></label>
      <label>Attribution<input value={values.attribution} onChange={(e) => setValues({ ...values, attribution: e.target.value })} /></label>
      </details>
      </section>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {success && <p className={styles.successText} role="status">{success}</p>}
      <div className={styles.actions}>
        <button className={styles.btn} type="submit" disabled={saving}>{saving ? "Saving…" : values.status === "published" ? "Save & publish" : "Save prompt"}</button>
        {savedId && values.slug && values.status === "published" && <Link className={styles.btnGhost} href={`/prompts/${values.slug}`}>View published prompt</Link>}
        <Link className={styles.btnGhost} href="/admin/prompts">Back to prompts</Link>
      </div>
      </div>
      <aside className={styles.livePreview}>
        <h2>Your library card</h2>
        <div className={styles.previewCard}>
          {(localMedia.video || values.preview_video_url) ? (
            <video src={localMedia.video || values.preview_video_url} poster={localMedia.image || values.preview_image_url || undefined} muted loop playsInline controls />
          ) : (localMedia.image || values.preview_image_url) ? (
            <Image src={localMedia.image || values.preview_image_url} alt="" fill unoptimized />
          ) : <div className={styles.previewPlaceholder}>No preview media</div>}
          <span>{categories.find((category) => category.id === values.category_id)?.name ?? "Uncategorized"}</span>
          <strong>{values.title || "Untitled prompt"}</strong>
          <p>{values.description || "Add a short description to preview it here."}</p>
        </div>
      </aside>
      </div>
      </fieldset>
    </form>
  );
}
