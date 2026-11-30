"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Image as ImageIcon, Sparkles, Play, FileText, ExternalLink } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { trackEvent } from "@/lib/analytics/client";
import type { PromptSample } from "@/data/prompts";
import styles from "./page.module.css";

export function PromptDetail({ prompt, accessRestricted }: { prompt: PromptSample; accessRestricted: boolean }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const viewed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasImage = !prompt.image.startsWith("/figma-assets/");
  useEffect(() => {
    if (!viewed.current) { trackEvent("prompt_view", { promptSlug: prompt.id }); viewed.current = true; }
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [prompt.id]);
  async function copyPrompt() {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(prompt.prompt);
      trackEvent("prompt_copy", { promptSlug: prompt.id });
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2400);
    } catch { setCopyError("Clipboard access is unavailable. You can select and copy the text below."); }
  }
  return <>
    <SiteHeader />
    <main id="main-content" className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/#gallery">Prompt library</Link><span>/</span><span>{prompt.category}</span></nav>
      <div className={styles.heading}><div><p className="eyebrow">A STARTING POINT FOR YOUR NEXT CREATION</p><h1>{prompt.title}</h1><p className={styles.description}>{prompt.description}</p></div><span className={styles.kind}>{prompt.preview_video_url ? <Play size={15} /> : hasImage ? <ImageIcon size={15} /> : <FileText size={15} />}{prompt.preview_video_url ? "Video prompt" : hasImage ? "Visual prompt" : "Text prompt"}</span></div>
      <article className={styles.detail}>
        <div className={styles.previewColumn}>
          <div className={styles.preview}>
            {!mediaFailed && prompt.preview_video_url ? <video src={prompt.preview_video_url} poster={hasImage ? prompt.image : undefined} controls playsInline preload={hasImage ? "none" : "metadata"} onError={() => setMediaFailed(true)} /> : !mediaFailed && hasImage ? <Image src={prompt.image} alt={`Preview for ${prompt.title}`} fill sizes="(max-width: 900px) 100vw, 50vw" priority onError={() => setMediaFailed(true)} /> : <div className={styles.placeholder}><Sparkles size={35} /><span>{prompt.category}</span><strong>Make room for<br />your imagination.</strong><p>{mediaFailed ? "This preview is unavailable right now. You can still explore the prompt." : "The words are your starting point. Bring your own perspective."}</p></div>}
          </div>
          <div className={styles.caption}><span>THE STARTING POINT</span><p>Use the preview for direction. Your details make it yours.</p></div>
          {prompt.preview_url && <a className={styles.demoLink} href={prompt.preview_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} /> Open the live example</a>}
        </div>
        <section className={styles.promptPanel} aria-labelledby="prompt-heading">
          <div className={styles.panelHeading}><div><span className={styles.label}>THE WORDS BEHIND THE IDEA</span><h2 id="prompt-heading">Your prompt, ready to go.</h2></div><Copy size={21} aria-hidden="true" /></div>
          <div className={styles.tags}>{[prompt.category, ...prompt.tags].map((tag, index) => <span key={`${tag}-${index}`}>{tag}</span>)}</div>
          {accessRestricted ? <div className={styles.restricted}><h3>This prompt has restricted access.</h3><p>Its full text is available to accounts with premium access.</p></div> : <pre className={styles.promptText} tabIndex={0} aria-label="Full prompt text">{prompt.prompt}</pre>}
          <button className={styles.copyButton} type="button" onClick={copyPrompt} disabled={accessRestricted}>{copied ? <Check size={19} /> : <Copy size={19} />}{copied ? "Copied. Go make something." : accessRestricted ? "Premium access required" : "Copy this prompt"}</button>
          <p role="status" className={copyError ? styles.copyError : styles.copyNote}>{copyError ?? (copied ? "The prompt is on your clipboard." : "Paste into your AI tool, adjust the details, and create.")}</p>
          <div className={styles.studioTip}><Sparkles size={20} /><div><strong>Have a different direction in mind?</strong><p>Build a fresh prompt around your own idea.</p><Link href="/studio">Open Prompt Studio</Link></div></div>
        </section>
      </article>
    </main>
    <SiteFooter />
  </>;
}
