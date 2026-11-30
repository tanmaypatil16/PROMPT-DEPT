"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, X, SlidersHorizontal, Copy, Sparkles, Layers, Image as ImageIcon, PenTool, Play } from "lucide-react";
import { promptCategories, type PromptSample } from "@/data/prompts";
import styles from "./home-experience.module.css";
import { PromptCard } from "./prompt-card";
import { trackEvent } from "@/lib/analytics/client";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

export function HomeExperience({ initialPrompts, initialError }: { initialPrompts?: PromptSample[]; initialError?: string }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof promptCategories)[number]>("All");
  const [retryCount, setRetryCount] = useState(0);
  const [prompts, setPrompts] = useState<PromptSample[]>(initialPrompts ?? []);
  const [loadingPrompts, setLoadingPrompts] = useState(initialPrompts === undefined);
  const [loadError, setLoadError] = useState<string | null>(initialError ?? null);
  const [offset, setOffset] = useState(initialPrompts?.length ?? 0);
  const [hasMore, setHasMore] = useState((initialPrompts?.length ?? 0) === 12);
  const requestVersion = useRef(0);
  const [loadingMore, setLoadingMore] = useState(false);

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const version = requestVersion.current;
    const params = new URLSearchParams({ limit: "12", offset: String(offset) });
    if (query.trim()) params.set("q", query.trim());
    if (category !== "All") params.set("category", category);
    try {
      const response = await fetch(`/api/prompts?${params}`);
      if (!response.ok) throw new Error("Unable to load more prompts");
      const data = await response.json() as { prompts: PromptSample[] };
      if (version !== requestVersion.current) return;
      setPrompts((current) => [...current, ...data.prompts.filter((p) => !current.some((existing) => existing.id === p.id))]);
      setOffset((current) => current + data.prompts.length);
      setHasMore(data.prompts.length === 12);
    } catch {
      if (version === requestVersion.current) setLoadError("Could not load more prompts. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    requestVersion.current += 1;
    if (!query.trim() && category === "All" && retryCount === 0 && initialPrompts !== undefined) {
      queueMicrotask(() => {
        setPrompts(initialPrompts); setOffset(initialPrompts.length);
        setHasMore(initialPrompts.length === 12); setLoadingPrompts(false); setLoadError(initialError ?? null);
      });
      return;
    }
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        setLoadingPrompts(true);
        setLoadError(null);
      }
    });

    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category !== "All") params.set("category", category);
    params.set("limit", "12");
    params.set("offset", "0");

    const timer = window.setTimeout(() => { fetch(`/api/prompts?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Prompt library is unavailable.");
        return response.json() as Promise<{ prompts: PromptSample[] }>;
      })
      .then((data) => {
        setPrompts(data.prompts);
        setOffset(data.prompts.length);
        setHasMore(data.prompts.length === 12);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name !== "AbortError") {
          setLoadError("Could not load the prompt library. Check your connection and try again.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPrompts(false);
      });

    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [category, query, retryCount, initialPrompts, initialError]);

  function showGallery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim()) {
      trackEvent("search_performed", { properties: { queryLength: query.trim().length, source: "hero" } });
    }
    document.getElementById("gallery")?.scrollIntoView({ block: "start" });
  }

  function selectCategory(item: (typeof promptCategories)[number]) {
    setCategory(item);
    if (item !== "All") {
      trackEvent("category_selected", { properties: { category: item } });
    }
  }

  return <>
    <SiteHeader />
    <main id="main-content" className={styles.main}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><span /> A little direction. Endless possibility.</p>
          <h1 id="hero-title">Your next idea<br />deserves <em>a better start.</em></h1>
          <p className={styles.heroDescription}>Find the words behind the work. Explore creative prompts for images, videos, websites, and everything in between.</p>
          <div className={styles.heroActions}><a className={styles.primary} href="#gallery">Explore the library</a><Link className={styles.secondary} href="/studio"><Sparkles size={17} aria-hidden="true" /> Make it your own</Link></div>
          <div className={styles.heroNote}><Copy size={14} aria-hidden="true" /><span>Find a prompt. Copy it. Make something.</span></div>
        </div>
        <div className={styles.ideaBoard} aria-label="Explore creative directions">
          <div className={styles.boardCaption}><span>THE POSSIBILITIES BOARD</span><Sparkles size={17} aria-hidden="true" /></div>
          <div className={styles.boardArt} aria-hidden="true"><div className={styles.orbit} /><div className={styles.sphere} /><div className={styles.artCaption}>a different<br /><em>perspective.</em></div><span className={styles.artTag}>IMAGINE SOMETHING NEW</span></div>
          <div className={styles.boardPrompt}><span className={styles.promptMark}>/</span><p>Start with a spark.<br /><strong>Give it a little direction.</strong></p><span className={styles.cursor} /></div>
          <div className={styles.directionLinks}>
            <a href="#gallery" onClick={() => selectCategory("Image")}><ImageIcon size={15} aria-hidden="true" /> Images</a>
            <a href="#gallery" onClick={() => selectCategory("3D & Motion")}><Play size={15} aria-hidden="true" /> Motion</a>
            <a href="#gallery" onClick={() => selectCategory("Writing")}><PenTool size={15} aria-hidden="true" /> Words</a>
          </div>
        </div>
      </section>

      <section id="gallery" className={styles.gallery} aria-labelledby="gallery-title">
        <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>THE PROMPT LIBRARY</p><h2 id="gallery-title">A starting point for <span>something great.</span></h2></div><span className={styles.libraryMark}><Layers size={18} aria-hidden="true" /> Browse. Borrow. Build.</span></div>
        <div className={styles.toolbar}>
          <form className={styles.search} role="search" onSubmit={showGallery}>
            <Search size={19} aria-hidden="true" /><label className={styles.srOnly} htmlFor="prompt-search">Search the prompt library</label>
            <input id="prompt-search" type="search" autoComplete="off" placeholder="Search an idea, style, or subject..." value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={18} /></button>}
          </form>
          <span className={styles.filterHint}><SlidersHorizontal size={17} aria-hidden="true" /> Find your direction</span>
        </div>
        <div className={styles.filters} aria-label="Prompt categories">{promptCategories.map((item) => <button type="button" key={item} aria-pressed={category === item} onClick={() => selectCategory(item)}>{item === "All" ? "All prompts" : item}</button>)}</div>
        <div className={styles.results}><p role="status">{loadingPrompts ? "Finding your next idea..." : `${prompts.length} ${prompts.length === 1 ? "prompt" : "prompts"} to explore`}</p><span>Made to be made your own</span></div>
        {loadError && <div className={styles.empty} role="alert"><h3>The library needs a moment.</h3><p>{loadError}</p><button className={styles.primary} type="button" onClick={() => setRetryCount((n) => n + 1)}>Try again</button></div>}
        <div className={styles.grid} aria-busy={loadingPrompts}>
          {loadingPrompts ? Array.from({ length: 6 }, (_, index) => <div className={styles.skeleton} key={index} aria-hidden="true"><div /><span /><span /></div>) : prompts.map((prompt) => <PromptCard key={prompt.id} prompt={prompt} />)}
        </div>
        {!loadingPrompts && !loadError && prompts.length === 0 && <div className={styles.empty}><Search size={30} aria-hidden="true" /><h3>A fresh direction is one search away.</h3><p>Try a different word or explore another category.</p><button className={styles.secondary} type="button" onClick={() => { setQuery(""); setCategory("All"); }}>Reset filters</button></div>}
        {!loadingPrompts && !loadError && hasMore && prompts.length > 0 && <div className={styles.loadMore}><button className={styles.secondary} type="button" disabled={loadingMore} onClick={loadMore}>{loadingMore ? "Loading more ideas..." : "Discover more prompts"}</button></div>}
      </section>

      <section className={styles.how} id="how-it-works" aria-labelledby="how-title">
        <div className={styles.howIntro}><p className={styles.eyebrow}>FROM CURIOUS TO CREATING</p><h2 id="how-title">Less blank page.<br />More possibility.</h2><p>You bring the idea. We help you find the words to get started.</p><Link href="/studio">Try Prompt Studio</Link></div>
        <div className={styles.steps}>
          <article><span><Layers size={22} aria-hidden="true" /></span><div><h3>Find your spark</h3><p>Browse the library by style or subject. Open a prompt to see its preview and read the full text.</p></div></article>
          <article><span><Copy size={22} aria-hidden="true" /></span><div><h3>Take the words with you</h3><p>Copy a prompt in one click, then paste it into the AI tool you use.</p></div></article>
          <article><span><Sparkles size={22} aria-hidden="true" /></span><div><h3>Add your own point of view</h3><p>Change the details, mix in your references, and see where the idea takes you.</p></div></article>
        </div>
      </section>
    </main>
    <SiteFooter />
  </>;
}
