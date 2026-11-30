"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Menu, X, Command } from "lucide-react";
import styles from "./site-shell.module.css";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className={styles.header} onKeyDown={(event) => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
    }}>
      <div className={styles.headerInner}>
        <Link className={styles.brand} href="/" onClick={() => setOpen(false)} aria-label="Prompt Dept home">
          <span className={styles.brandIcon}><Command size={21} aria-hidden="true" /></span>
          <span>prompt<span className={styles.brandLight}>/dept.</span></span>
        </Link>
        <nav id="site-navigation" className={`${styles.nav} ${open ? styles.navOpen : ""}`} aria-label="Main navigation">
          <Link href="/#gallery" aria-current={pathname === "/" ? "page" : undefined} onClick={() => setOpen(false)}>Prompt library</Link>
          <Link href="/studio" aria-current={pathname === "/studio" ? "page" : undefined} onClick={() => setOpen(false)}>Prompt studio</Link>
          <Link href="/#how-it-works" onClick={() => setOpen(false)}>How it works</Link>
          <Link className={styles.mobileAdmin} href="/admin" onClick={() => setOpen(false)}>Manage library</Link>
        </nav>
        <Link className={styles.headerCta} href="/studio">Create a prompt</Link>
        <button ref={toggle} className={styles.menuToggle} type="button" aria-expanded={open} aria-controls="site-navigation" aria-label={open ? "Close navigation" : "Open navigation"} onClick={() => setOpen(!open)}>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  </>;
}
