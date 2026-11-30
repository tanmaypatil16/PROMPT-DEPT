"use client";

import Image from "next/image";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics/client";
import styles from "./prompt-card.module.css";
import { Bookmark, Check, Copy, Share2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PromptSample } from "@/data/prompts";

const SAVED_KEY = "prompt-dept:saved-prompts";
const SAVED_EVENT = "prompt-dept:saved-prompts-updated";

function getSavedIds(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function subscribeToSavedPrompts(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SAVED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SAVED_EVENT, onChange);
  };
}

export function PromptCard({ prompt }: { prompt: PromptSample }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [mediaError, setMediaError] = useState(false);
  const [shareState, setShareState] = useState<"idle" | "shared" | "error">("idle");
  const [saveError, setSaveError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoVisible, setVideoVisible] = useState(false);
  const hasVideo = Boolean(prompt.preview_video_url);
  const saved = useSyncExternalStore(
    subscribeToSavedPrompts,
    () => getSavedIds().includes(prompt.id),
    () => false,
  );

  useEffect(() => {
    if (!hasVideo) return;
    const video = videoRef.current;
    if (!video || !("IntersectionObserver" in window)) {
      setVideoVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVideoVisible(entry.isIntersecting), { rootMargin: "200px 0px" });
    observer.observe(video);
    return () => observer.disconnect();
  }, [hasVideo]);

  function toggleSaved() {
    setSaveError(false);
    try {
      const ids = getSavedIds();
      const next = saved ? ids.filter((id) => id !== prompt.id) : [...new Set([...ids, prompt.id])];
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SAVED_EVENT));
    } catch {
      setSaveError(true);
    }
  }

  async function sharePrompt() {
    const url = `${window.location.origin}/prompts/${prompt.id}`;
    try {
      if (navigator.share) await navigator.share({ title: prompt.title, text: prompt.description, url });
      else await navigator.clipboard.writeText(url);
      setShareState("shared");
      window.setTimeout(() => setShareState("idle"), 2200);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        setShareState("shared");
        window.setTimeout(() => setShareState("idle"), 2200);
      } catch {
        setShareState("error");
        window.setTimeout(() => setShareState("idle"), 2600);
      }
    }
  }

  const fallbackPreview = prompt.image.startsWith("/figma-assets/") || mediaError;
  return (
    <article className={styles.card}>
      <div className={styles.media}>
        {hasVideo && !mediaError ? (
          <video ref={videoRef} src={videoVisible ? prompt.preview_video_url ?? undefined : undefined}
            poster={prompt.image.startsWith("/figma-assets/") ? undefined : prompt.image}
            controls muted playsInline preload={videoVisible && prompt.image.startsWith("/figma-assets/") ? "metadata" : "none"} onError={() => setMediaError(true)} />
        ) : !fallbackPreview ? (
          <Link className={styles.imageLink} href={`/prompts/${prompt.id}`} aria-label={`Open ${prompt.title}`}><Image src={prompt.image} alt={`Preview of ${prompt.title}`} fill
            sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 33vw"
            onError={() => setMediaError(true)} /></Link>
        ) : (
          <Link href={`/prompts/${prompt.id}`} className={styles.placeholder}>
            <span>{prompt.category}</span><strong>{prompt.title}</strong>
            <small>{mediaError ? "Preview unavailable - Open prompt" : "Text prompt - Ready to copy"}</small>
          </Link>
        )}
        <span className={styles.type}>{hasVideo ? "Video" : fallbackPreview ? "Text" : "Image"}</span>
      </div>
      <div className={styles.body}>
        <span className={styles.category}>{prompt.category}{prompt.premium ? " - Premium" : ""}</span>
        <Link className={styles.title} href={`/prompts/${prompt.id}`}>{prompt.title}</Link>
        <p>{prompt.description}</p>
        <div className={styles.actions}>
          {prompt.premium ? <Link href={`/prompts/${prompt.id}`}>View prompt</Link> :
            <button type="button" className={styles.copy} onClick={async () => {
              try { await navigator.clipboard.writeText(prompt.prompt); setCopyState("copied"); trackEvent("prompt_copy", { promptSlug: prompt.id }); }
              catch { setCopyState("error"); }
            }}>{copyState === "copied" ? <Check size={16} /> : <Copy size={16} />}{copyState === "copied" ? "Copied" : "Copy prompt"}</button>}
          <button type="button" aria-label={`Share ${prompt.title}`} onClick={sharePrompt}><Share2 size={18} /></button>
          <button type="button" aria-label={`Save ${prompt.title}`} aria-pressed={saved} onClick={toggleSaved}><Bookmark size={18} fill={saved ? "currentColor" : "none"} /></button>
        </div>
        <span className={styles.feedback} role="status">{copyState === "error" ? "Copy unavailable. Open the prompt to select its text." : saveError ? "Could not save in this browser." : shareState === "error" ? "Could not share this prompt." : shareState === "shared" ? "Link shared." : copyState === "copied" ? "Prompt copied to clipboard." : ""}</span>
      </div>
    </article>
  );
}
