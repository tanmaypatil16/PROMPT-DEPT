import Link from "next/link";
import { Command } from "lucide-react";
import styles from "./site-shell.module.css";

export function SiteFooter() {
  return <footer className={styles.footer}>
    <div className={styles.footerInner}>
      <div className={styles.footerTop}>
        <div><p className={styles.footerEyebrow}>A little inspiration goes a long way.</p><h2>Make your next idea<br />a good one.</h2></div>
        <Link className={styles.footerCta} href="/studio">Find the words in Prompt Studio</Link>
      </div>
      <div className={styles.footerBottom}>
        <div><Link className={styles.brand} href="/"><Command size={22} aria-hidden="true" /> prompt/dept.</Link><p>A starting point for curious people.</p></div>
        <nav aria-label="Footer navigation"><Link href="/#gallery">Library</Link><Link href="/studio">Studio</Link><Link href="/admin">Manage library</Link></nav>
        <span className={styles.copyright}>© {new Date().getFullYear()} Prompt/Dept.</span>
      </div>
    </div>
  </footer>;
}
