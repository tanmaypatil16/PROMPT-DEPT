import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import styles from "./status.module.css";
export default function NotFound() {
  return <><SiteHeader /><main id="main-content" className={styles.page}><span className={styles.label}>A SMALL DETOUR</span><h1>This idea lives<br />somewhere else.</h1><p>We could not find that page. There is plenty more to explore in the library.</p><Link href="/">Back to the library</Link></main><SiteFooter /></>;
}
