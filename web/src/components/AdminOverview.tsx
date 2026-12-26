"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDate, formatNumber, integerFormat } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";

type AdminProfile = {
  user_id: string;
  username: string;
  full_name: string;
  role: "user" | "super_admin";
  last_seen_at: string | null;
};

const activeWindowMs = 60_000;

function isRecentlyActive(lastSeenAt: string | null) {
  const timestamp = lastSeenAt ? Date.parse(lastSeenAt) : Number.NaN;
  return Number.isFinite(timestamp) && Date.now() - timestamp < activeWindowMs;
}

type AdminRun = {
  id: string;
  user_id: string;
  name: string;
  parameters: Record<string, unknown>;
  metrics: Record<string, { rmse?: number; snrDb?: number }>;
  created_at: string;
};

type AdminOverviewProps = {
  client: NonNullable<ReturnType<typeof useAuth>["client"]>;
  currentUserId: string;
};

export function AdminOverview({ client, currentUserId }: AdminOverviewProps) {
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [runs, setRuns] = useState<AdminRun[]>([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, AdminProfile["role"]>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [confirmKickUserId, setConfirmKickUserId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);

  useEffect(() => {
    let active = true;

    async function refreshAdminData() {
      const [profileResult, runResult] = await Promise.all([
        client.from("profiles").select("user_id,username,full_name,role,last_seen_at").order("username"),
        client.from("simulation_runs").select("id,user_id,name,parameters,metrics,created_at").order("created_at", { ascending: false }).limit(100),
      ]);
      if (!active) return;
      if (profileResult.error || runResult.error) {
        setLoadError("Data admin tidak dapat dimuat. Periksa sesi dan izin akses Supabase.");
        setLoading(false);
        return;
      }
      setProfiles((profileResult.data ?? []) as AdminProfile[]);
      setRuns((runResult.data ?? []) as AdminRun[]);
      setLoadError("");
      setLoading(false);
    }

    void refreshAdminData().catch(() => {
      if (!active) return;
      setLoadError("Koneksi ke data admin terganggu. Muat ulang halaman lalu coba lagi.");
      setLoading(false);
    });
    const refreshInterval = window.setInterval(() => {
      void refreshAdminData().catch(() => {
        if (!active) return;
        setLoadError("Status pengguna belum dapat diperbarui. Periksa koneksi lalu coba lagi.");
      });
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
    };
  }, [client]);

  const profileById = useMemo(() => new Map(profiles.map((profile) => [profile.user_id, profile])), [profiles]);
  const adminCount = profiles.filter((profile) => profile.role === "super_admin").length;

  async function saveRole(profile: AdminProfile) {
    const role = roleDrafts[profile.user_id] ?? profile.role;
    if (role === profile.role || profile.user_id === currentUserId) return;

    setSavingUserId(profile.user_id);
    setStatus("");
    // RLS blocks an update by matching 0 rows without an error, so count the rows.
    const { data, error } = await client.from("profiles").update({ role }).eq("user_id", profile.user_id).select("user_id");
    setSavingUserId(null);

    if (error || data?.length !== 1) {
      setStatus("Perubahan role ditolak. Pastikan akun Anda memiliki akses super admin.");
      setStatusIsError(true);
      return;
    }

    setProfiles((current) => current.map((entry) => entry.user_id === profile.user_id ? { ...entry, role } : entry));
    setRoleDrafts((current) => {
      const next = { ...current };
      delete next[profile.user_id];
      return next;
    });
    setStatus(`Role ${profile.username} diperbarui menjadi ${role === "super_admin" ? "Super Admin" : "User biasa"}.`);
    setStatusIsError(false);
  }

  async function kickUser(profile: AdminProfile) {
    setSavingUserId(profile.user_id);
    setStatus("");
    setStatusIsError(false);

    try {
      const { data, error } = await client.rpc("admin_kick_user", { target_user_id: profile.user_id });
      if (error) {
        setStatus("Akun tidak dapat dikeluarkan. Pastikan sesi target masih aktif dan akun Anda super admin.");
        setStatusIsError(true);
        return;
      }

      const revokedCount = Number(data ?? 0);
      setProfiles((current) => current.map((entry) => entry.user_id === profile.user_id ? { ...entry, last_seen_at: null } : entry));
      setConfirmKickUserId(null);
      setStatus(revokedCount > 0
        ? `${profile.full_name} dikeluarkan dari ${integerFormat.format(revokedCount)} sesi.`
        : `Tidak ada sesi aktif milik ${profile.username} yang tersisa.`);
    } catch {
      setStatus("Koneksi terganggu. Status akun belum dapat dipastikan; muat ulang tabel untuk mengeceknya.");
      setStatusIsError(true);
    } finally {
      setSavingUserId(null);
    }
  }

  if (loading) return <p className="admin-feedback" role="status">Memuat pengguna dan seluruh riwayat simulasi…</p>;
  if (loadError) return <p className="admin-feedback form-error" role="alert">{loadError}</p>;

  return (
    <div className="admin-overview">
      <p className="admin-access-note">Sebagai super admin, Anda dapat melihat semua akun dan 100 simulasi terbaru, serta mengatur role akun lain. User biasa hanya dapat melihat dan mengubah simulasi miliknya sendiri.</p>
      <dl className="admin-summary">
        <div><dt>Pengguna terdaftar</dt><dd>{integerFormat.format(profiles.length)}</dd></div>
        <div><dt>Super admin</dt><dd>{integerFormat.format(adminCount)}</dd></div>
        <div><dt>Riwayat simulasi yang ditampilkan</dt><dd>{integerFormat.format(runs.length)}</dd></div>
      </dl>

      <section className="admin-data-section" aria-labelledby="admin-users-title">
        <div className="admin-section-heading"><div><h3 id="admin-users-title">Pengguna dan role</h3><p>Status aktif berarti tab mengirim heartbeat dalam 60 detik terakhir. Aksi keluarkan memutus semua sesi akun.</p></div></div>
        <p className="table-scroll-hint admin-table-scroll-hint">Geser tabel ke samping untuk melihat status dan aksi.</p>
        <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table">
            <thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>{profiles.map((profile) => {
              const draftRole = roleDrafts[profile.user_id] ?? profile.role;
              const isCurrentUser = profile.user_id === currentUserId;
              const isOnline = isRecentlyActive(profile.last_seen_at);
              const canKick = !isCurrentUser && profile.role === "user" && isOnline;
              return <tr key={profile.user_id}>
                <td>{profile.full_name}{isCurrentUser && <span className="admin-self-tag">akun Anda</span>}</td>
                <td>{profile.username}</td>
                <td>
                  <label className="sr-only" htmlFor={`role-${profile.user_id}`}>Role untuk {profile.full_name}</label>
                  <select id={`role-${profile.user_id}`} className="admin-role-select" value={draftRole} disabled={isCurrentUser || savingUserId === profile.user_id} onChange={(event) => setRoleDrafts((current) => ({ ...current, [profile.user_id]: event.target.value as AdminProfile["role"] }))}>
                    <option value="user">User biasa</option>
                    <option value="super_admin">Super admin</option>
                  </select>
                </td>
                <td><span className={`admin-presence ${isOnline ? "is-online" : "is-offline"}`}><i aria-hidden="true" />{isOnline ? "Sedang login" : "Tidak aktif"}</span></td>
                <td>
                  <div className="admin-row-actions">
                    {!isCurrentUser && draftRole !== profile.role && <button className="button button-quiet admin-save-role" type="button" disabled={savingUserId === profile.user_id} onClick={() => void saveRole(profile)}>{savingUserId === profile.user_id ? "Menyimpan…" : "Terapkan role"}</button>}
                    {canKick && (confirmKickUserId === profile.user_id
                      ? <><span className="admin-kick-prompt">Keluarkan {profile.username}?</span><button className="button admin-kick-confirm" type="button" disabled={savingUserId === profile.user_id} onClick={() => void kickUser(profile)}>{savingUserId === profile.user_id ? "Mengeluarkan…" : "Ya, keluarkan"}</button><button className="button button-quiet admin-kick-cancel" type="button" disabled={savingUserId === profile.user_id} onClick={() => setConfirmKickUserId(null)}>Batal</button></>
                      : <button className="button button-quiet admin-kick-button" type="button" disabled={savingUserId === profile.user_id} onClick={() => setConfirmKickUserId(profile.user_id)}>Keluarkan</button>)}
                    {isCurrentUser || (!canKick && draftRole === profile.role) ? <span className="admin-unchanged">—</span> : null}
                  </div>
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </section>

      <section className="admin-data-section" aria-labelledby="admin-runs-title">
        <div className="admin-section-heading"><div><h3 id="admin-runs-title">Semua simulasi tersimpan</h3><p>Hasil terbaru lintas akun, maksimum 100 baris.</p></div></div>
        {runs.length === 0 ? <p className="admin-feedback">Belum ada hasil simulasi yang disimpan.</p> : <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table admin-runs-table">
            <thead><tr><th>Simulasi</th><th>Pemilik</th><th>Mote</th><th>Sampel</th><th>RMSE Butterworth</th><th>Disimpan</th></tr></thead>
            <tbody>{runs.map((run) => {
              const owner = profileById.get(run.user_id);
              const mote = Number(run.parameters.moteId);
              const sampleCount = Number(run.parameters.effectiveSampleCount ?? run.parameters.sampleCount);
              return <tr key={run.id}>
                <td>{run.name}</td>
                <td>{owner ? `${owner.full_name} · ${owner.username}` : "Akun tidak ditemukan"}</td>
                <td>{Number.isFinite(mote) ? `Mote ${mote}` : "—"}</td>
                <td>{Number.isFinite(sampleCount) ? integerFormat.format(sampleCount) : "—"}</td>
                <td>{formatNumber(run.metrics.butterworth?.rmse, 3)} °C</td>
                <td>{formatDate(run.created_at)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
      </section>
      {status && <p className={statusIsError ? "admin-feedback form-error" : "admin-feedback form-success"} role={statusIsError ? "alert" : "status"}>{status}</p>}
    </div>
  );
}
