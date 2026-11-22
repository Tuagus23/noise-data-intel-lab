"use client";

import { useState } from "react";
import { ArrowLeft, KeyRound, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export function SignInForm() {
  const { client, configured, loading, user } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const nextPath = () => {
    const next = new URLSearchParams(window.location.search).get("next") ?? "/";
    return next.startsWith("/") && !next.startsWith("//") ? next : "/";
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setError("");
    setMessage("");
    if (mode === "sign-up") {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`;
      const { error: authError } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
      if (authError) setError(authError.message);
      else setMessage("Akun dibuat. Periksa email untuk menyelesaikan konfirmasi sebelum masuk.");
    } else {
      const { error: authError } = await client.auth.signInWithPassword({ email, password });
      if (authError) setError("Email atau kata sandi belum cocok. Periksa kembali lalu coba lagi.");
      else router.replace(nextPath());
    }
    setBusy(false);
  }

  if (loading) return <div className="auth-message">Memeriksa sesi akun…</div>;
  if (user) {
    return <div className="auth-message"><p>Anda masuk sebagai <strong>{user.email}</strong>.</p><Link className="text-link" href="/">Kembali ke dashboard <ArrowLeft size={15} /></Link></div>;
  }

  return (
    <div className="auth-panel">
      <Link href="/" className="back-link"><ArrowLeft size={16} /> Kembali ke meja ukur</Link>
      <h1>{mode === "sign-in" ? "Masuk ke meja ukur" : "Buat akun simulasi"}</h1>
      <p className="auth-intro">Akun hanya diperlukan untuk menyimpan dan membuka kembali simulasi Anda.</p>
      {!configured && <div className="inline-notice error-notice">Supabase belum dikonfigurasi. Salin nilai dari <code>.env.example</code> ke <code>.env.local</code>, lalu mulai ulang server lokal.</div>}
      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="email">Email</label>
        <div className="input-with-icon"><Mail size={17} /><input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@kampus.ac.id" /></div>
        <label htmlFor="password">Kata sandi</label>
        <div className="input-with-icon"><KeyRound size={17} /><input id="password" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minimal 6 karakter" /></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success" role="status">{message}</p>}
        <button type="submit" className="button button-primary auth-submit" disabled={!configured || busy}>
          {busy ? "Sedang diproses…" : mode === "sign-in" ? "Masuk" : "Buat akun"}
        </button>
      </form>
      <p className="auth-switch">
        {mode === "sign-in" ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
        <button type="button" onClick={() => { setMode(mode === "sign-in" ? "sign-up" : "sign-in"); setError(""); setMessage(""); }}>
          {mode === "sign-in" ? "Daftar di sini" : "Masuk di sini"}
        </button>
      </p>
    </div>
  );
}
