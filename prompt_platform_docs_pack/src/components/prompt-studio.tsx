"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Check, Copy, FileText, Lightbulb, LoaderCircle, SlidersHorizontal, Sparkles } from "lucide-react";
import { promptCategories } from "@/data/prompts";
import { trackEvent } from "@/lib/analytics/client";
import styles from "./prompt-studio.module.css";

const studioCategories = promptCategories.filter((category) => category !== "All");
const studioFormats = ["Detailed creative brief", "Image-generation prompt", "Website concept", "Step-by-step plan", "Study guide"];
const ideaStarters = [
  { label: "A product photo", idea: "A studio photograph of a ceramic coffee cup on a warm cream background, with soft morning light and natural shadows.", category: "Product Photo", format: "Image-generation prompt" },
  { label: "A portfolio website", idea: "A personal portfolio website for a photographer, with a bold image gallery, an approachable introduction, and a simple contact page.", category: "Website", format: "Website concept" },
  { label: "A study plan", idea: "A two-week study plan to learn the basics of Python, with a short daily lesson, a practice exercise, and a review at the end of each week.", category: "Study & Exams", format: "Step-by-step plan" },
] as const;

export function PromptStudio() {
  const [idea, setIdea] = useState("");
  const [studioCategory, setStudioCategory] = useState<(typeof studioCategories)[number]>("Image");
  const [studioFormat, setStudioFormat] = useState(studioFormats[0]);
  const [studioResult, setStudioResult] = useState("");
  const [hasDraft, setHasDraft] = useState(false);
  const [studioNotice, setStudioNotice] = useState("");
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioCopyError, setStudioCopyError] = useState<string | null>(null);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioCopied, setStudioCopied] = useState(false);
  const ideaInput = useRef<HTMLTextAreaElement>(null);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimeout.current) clearTimeout(copyTimeout.current);
  }, []);

  async function copyText() {
    setStudioCopyError(null);
    try {
      await navigator.clipboard.writeText(studioResult);
      setStudioCopied(true);
      if (copyTimeout.current) clearTimeout(copyTimeout.current);
      copyTimeout.current = setTimeout(() => setStudioCopied(false), 2200);
    } catch {
      setStudioCopyError("Clipboard access is unavailable. Select and copy the prompt manually.");
    }
  }

  async function generatePrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStudioLoading(true);
    setStudioError(null);
    setStudioCopyError(null);
    setStudioCopied(false);
    setStudioNotice("");
    setStudioResult("");
    setHasDraft(false);
    trackEvent("prompt_studio_started", { properties: { category: studioCategory } });
    try {
      const response = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea, category: studioCategory, format: studioFormat }),
      });
      const data = await response.json() as { prompt?: string; error?: string; notice?: string };
      if (!response.ok || !data.prompt) {
        throw new Error(data.error ?? "Your draft could not be created. Please try again.");
      }
      setStudioResult(data.prompt);
      setHasDraft(true);
      setStudioNotice(data.notice ?? "");
      trackEvent("prompt_generation_completed", { properties: { category: studioCategory } });
    } catch (error) {
      trackEvent("prompt_generation_failed", { properties: { category: studioCategory } });
      setStudioError(error instanceof Error ? error.message : "Your draft could not be created. Please try again.");
    } finally {
      setStudioLoading(false);
    }
  }

  return (
    <section className={styles.workspace} aria-label="Prompt builder">
      <form className={styles.formPanel} onSubmit={generatePrompt}>
        <div className={styles.panelHeading}>
          <span className={styles.step}><Lightbulb size={17} aria-hidden="true" /></span>
          <div><h2>Give it a starting point.</h2><p>A few details go a long way.</p></div>
        </div>
        <div className={styles.field}>
          <label htmlFor="studio-idea">What would you like to create?</label>
          <textarea
            ref={ideaInput}
            id="studio-idea"
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            placeholder="Describe your idea, who it is for, and the style or result you have in mind..."
            aria-describedby="idea-hint idea-count"
            maxLength={1200}
            required
            minLength={8}
            disabled={studioLoading}
          />
          <div className={styles.fieldHint}><span id="idea-hint">Include the subject, audience, and mood.</span><span id="idea-count">{idea.length}/1,200</span></div>
        </div>
        <div className={styles.starters}>
          <span>Need a starting idea?</span>
          <div>
            {ideaStarters.map((starter) => (
              <button key={starter.label} type="button" disabled={studioLoading} onClick={() => {
                setIdea(starter.idea);
                setStudioCategory(starter.category);
                setStudioFormat(starter.format);
                setStudioError(null);
                ideaInput.current?.focus();
              }}>{starter.label}</button>
            ))}
          </div>
        </div>
        <div className={styles.optionsHeading}><SlidersHorizontal size={16} aria-hidden="true" /> Shape the result</div>
        <div className={styles.options}>
          <div className={styles.field}>
            <label htmlFor="studio-category">Category</label>
            <select id="studio-category" value={studioCategory} disabled={studioLoading} onChange={(event) => {
              const selected = studioCategories.find((item) => item === event.target.value);
              if (selected) setStudioCategory(selected);
            }}>
              {studioCategories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="studio-format">Output format</label>
            <select id="studio-format" value={studioFormat} disabled={studioLoading} onChange={(event) => setStudioFormat(event.target.value)}>
              {studioFormats.map((format) => <option key={format} value={format}>{format}</option>)}
            </select>
          </div>
        </div>
        <button className={styles.submit} type="submit" disabled={studioLoading}>
          {studioLoading ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}
          {studioLoading ? "Building your draft..." : "Build my prompt"}
        </button>
        {studioError && <p className={styles.error} role="alert">{studioError}</p>}
        <p className={styles.formNote}>Creates a reusable prompt for your preferred AI tool.</p>
      </form>
      <div className={styles.resultColumn}>
        <section className={styles.outputPanel} aria-labelledby="output-heading" aria-busy={studioLoading}>
          <div className={styles.outputHeading}>
            <div className={styles.panelHeading}>
              <span className={styles.step}><FileText size={17} aria-hidden="true" /></span>
              <div><h2 id="output-heading">Make it your own.</h2><p>Your editable prompt draft.</p></div>
            </div>
            <span className={styles.status} role="status">{studioLoading ? "Building" : hasDraft ? "Ready to edit" : "Draft space"}</span>
          </div>
          {hasDraft ? (
            <div className={styles.result}>
              <textarea aria-label="Editable generated prompt" value={studioResult} onChange={(event) => {
                setStudioResult(event.target.value);
                setStudioCopied(false);
              }} spellCheck={false} />
              <div className={styles.resultActions}>
                <span>Edit any detail, then take it with you.</span>
                <button type="button" onClick={() => void copyText()} disabled={!studioResult.trim()}>
                  {studioCopied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
                  {studioCopied ? "Copied" : "Copy prompt"}
                </button>
              </div>
              {studioCopyError && <p className={styles.error} role="alert">{studioCopyError}</p>}
              {studioNotice && <p className={styles.notice}>{studioNotice}</p>}
            </div>
          ) : (
            <div className={styles.emptyOutput}>
              <div className={styles.documentIcon}>
                {studioLoading ? <LoaderCircle className={styles.spinner} size={32} aria-hidden="true" /> : <FileText size={32} aria-hidden="true" />}
              </div>
              <h3>{studioLoading ? "Giving your idea some structure." : "Your next creation starts here."}</h3>
              <p>{studioLoading ? "Your prompt draft will appear here in a moment." : "Describe your idea and build a prompt. You can refine every word here before copying it."}</p>
              <div className={styles.sampleLines} aria-hidden="true"><span /><span /><span /></div>
            </div>
          )}
        </section>
        <aside className={styles.tip}>
          <Lightbulb size={20} aria-hidden="true" />
          <div><h3>Specific beats complicated.</h3><p>“Soft afternoon light, a cream backdrop, and a close-up crop” gives your prompt more direction than “make it beautiful.”</p></div>
        </aside>
      </div>
    </section>
  );
}
