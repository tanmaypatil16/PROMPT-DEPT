import Link from "next/link";
import styles from "../admin.module.css";
import { DashboardClient } from "@/components/admin/dashboard-client";

export default function AdminDashboardPage() {
  return (
    <>
      <div className={styles.pageHeading}><div><span className={styles.eyebrow}>YOUR LIBRARY AT A GLANCE</span><h1>A space for your best ideas.</h1><p>See what is connecting with your audience, then add something new.</p></div><div className={styles.actions}><Link className={styles.btn} href="/admin/prompts/new">Add a prompt</Link><Link className={styles.btnGhost} href="/admin/prompts">Manage library</Link></div></div>
      <DashboardClient />
    </>
  );
}
