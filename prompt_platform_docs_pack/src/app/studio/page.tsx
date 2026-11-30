import type { Metadata } from "next";
import { PromptStudio } from "@/components/prompt-studio";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import styles from "@/components/prompt-studio.module.css";
export const metadata: Metadata = { title: "Prompt Studio" };
export default function StudioPage() {
  return <><SiteHeader /><main id="main-content" className={styles.page}><div className={styles.intro}><p className="eyebrow">YOUR IDEA, WITH A LITTLE MORE DIRECTION</p><h1>From a rough thought<br />to <span>a ready-to-use prompt.</span></h1><p>Tell us what you have in mind. Shape the details, build a draft, and make every word your own.</p></div><PromptStudio /></main><SiteFooter /></>;
}
