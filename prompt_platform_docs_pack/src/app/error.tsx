"use client";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import styles from "./status.module.css";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <><SiteHeader /><main id="main-content" className={styles.page}><span className={styles.label}>LET US TRY THAT AGAIN</span><h1>A brief pause<br />in the process.</h1><p>Something interrupted this page. Try loading it again or head back to the library.</p><div><button type="button" onClick={reset}>Try again</button><Link href="/">Back to library</Link></div></main><SiteFooter /></>;
}
