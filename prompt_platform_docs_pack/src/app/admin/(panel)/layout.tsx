import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import styles from "../admin.module.css";
import { AdminNav } from "@/components/admin-nav";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionUser();
  if (!session.user) {
    redirect("/admin/login?next=%2Fadmin");
  }
  if (session.status === "unavailable") {
    return (
      <main className={styles.loginPage}>
        <section className={styles.loginCard}>
          <h1>Administrator access could not be verified</h1>
          <p className={styles.error} role="alert">
            We couldn’t load your account profile. Please try again later or ask the project
            administrator to check the server logs and Supabase configuration.
          </p>
        </section>
      </main>
    );
  }
  if (session.status === "missing") {
    return (
      <main className={styles.loginPage}>
        <section className={styles.loginCard}>
          <h1>Account profile not found</h1>
          <p className={styles.error} role="alert">
            Your signed-in Supabase account has no matching profile. Ask the project
            administrator to verify profile provisioning before granting admin access.
          </p>
        </section>
      </main>
    );
  }
  if (session.profile.role !== "admin" || session.profile.account_status !== "active") {
    return (
      <main className={styles.loginPage}>
        <section className={styles.loginCard}>
          <h1>Administrator access required</h1>
          <p className={styles.error} role="alert">
            You’re signed in, but this account is not an active administrator. Ask the project
            owner to grant administrator access, then sign in again.
          </p>
          <Link href="/">Return to the public site</Link>
        </section>
      </main>
    );
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}><Link className={styles.brand} href="/admin"><span className={styles.brandMark}>/</span><span>prompt/dept.<small>Library workspace</small></span></Link><Link className={styles.headerLink} href="/">View public library</Link></div>
        <AdminNav />
      </header>
      <main id="main-content" className={styles.main}>{children}</main>
    </div>
  );
}
