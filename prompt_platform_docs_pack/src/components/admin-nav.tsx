"use client";

import styles from "@/app/admin/admin.module.css";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/prompts", label: "Prompts" },
  { href: "/admin/import", label: "Import" },
  { href: "/admin/users", label: "Users" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Admin navigation">
      {links.map((link) => {
        const active = link.href === "/admin" ? pathname === link.href : pathname.startsWith(link.href);
        return <Link key={link.href} href={link.href} data-active={active} aria-current={active ? "page" : undefined}>{link.label}</Link>;
      })}
    </nav>
  );
}
