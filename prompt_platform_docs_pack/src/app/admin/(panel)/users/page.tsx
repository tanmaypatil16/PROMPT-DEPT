"use client";

import { useEffect, useState } from "react";
import styles from "../../admin.module.css";

type UserRow = {
  id: string;
  display_name: string | null;
  role: string;
  account_status: string;
  created_at: string;
  last_active_at: string | null;
  likes: number;
  saves: number;
  studioUsage: number;
  subscriptionStatus: string;
  planName: string | null;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/users")
      .then((r) => { if (!r.ok) throw new Error("Could not load accounts."); return r.json(); })
      .then((d: { users: UserRow[] }) => setUsers(d.users ?? []))
      .catch(() => setError("Could not load accounts. Please reload and try again."))
      .finally(() => setLoading(false));
  }, []);

  async function updateAccount(userId: string, status: "active" | "suspended") {
    if (status === "suspended" && !confirm("Suspend this account?")) return;
    setUpdating(userId); setError(null);
    try {
      const response = await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, account_status: status }) });
      if (!response.ok) throw new Error("The account could not be updated. Please try again.");
      setUsers((current) => current.map((user) => user.id === userId ? { ...user, account_status: status } : user));
    } catch (error) { setError(error instanceof Error ? error.message : "Could not update the account."); }
    finally { setUpdating(null); }
  }

  return (
    <>
      <div className={styles.pageHeading}><div><span className={styles.eyebrow}>THE PEOPLE BEHIND THE IDEAS</span><h1>Your community.</h1><p>Review account activity and manage access to your workspace.</p></div></div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {loading ? <p>Loading…</p> : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Display name</th><th>Role</th><th>Status</th><th>Joined</th><th>Likes</th><th>Saves</th><th>Studio</th><th>Subscription</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {!users.length && <tr><td colSpan={9}>No accounts to display yet.</td></tr>}
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.display_name ?? u.id.slice(0, 8)}</td>
                  <td>{u.role}</td>
                  <td>{u.account_status}</td>
                  <td>{new Date(u.created_at).toLocaleDateString()}</td>
                  <td>{u.likes}</td>
                  <td>{u.saves}</td>
                  <td>{u.studioUsage}</td>
                  <td>{u.planName ?? u.subscriptionStatus}</td>
                  <td>
                    {u.account_status === "active" ? (
                      <button type="button" className={styles.btnGhost} disabled={updating !== null} onClick={() => updateAccount(u.id, "suspended")}>Suspend</button>
                    ) : (
                      <button type="button" className={styles.btnGhost} disabled={updating !== null} onClick={() => updateAccount(u.id, "active")}>Activate</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
