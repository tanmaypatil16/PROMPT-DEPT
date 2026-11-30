import { SiteHeader } from "@/components/site-header";
import styles from "./status.module.css";
export default function Loading() {
  return <><SiteHeader /><main id="main-content" className={styles.page} aria-busy="true"><span className={styles.label}>PROMPT/DEPT.</span><h1>A little inspiration<br />is on its way.</h1><p role="status">Loading your next starting point...</p><div className={styles.loadingBar} /></main></>;
}
