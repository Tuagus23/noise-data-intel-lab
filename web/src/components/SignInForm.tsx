"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, KeyRound, UserRound, Volume2, X } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/components/AuthProvider";

const loginPageUrl = "https://noise-data-intel-lab.vercel.app/auth";
const loginArtImages = [
  "/images/login-desu-ne.jpeg",
  "/images/login-tumben-waras.jpg",
  "/images/login-patrick-1.jpg",
  "/images/login-patrick-2.jpg",
] as const;

function usernameToAuthEmail(username: string) {
  return `${username.trim().toLowerCase()}@login.noise-data-intel.invalid`;
}

export function SignInForm() {
  const { client, configured, loading, user, profile } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showJumpscare, setShowJumpscare] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [loginImageIndex, setLoginImageIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const jumpscareAudioRef = useRef<HTMLAudioElement>(null);
  const qrCodeRef = useRef<SVGSVGElement>(null);
  const [qrDownloadMessage, setQrDownloadMessage] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (showJumpscare && dialog && !dialog.open) {
      dialog.showModal();
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [showJumpscare]);

  useEffect(() => {
    if (loading || user || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const imageRotation = window.setInterval(() => {
      setLoginImageIndex((current) => (current + 1) % loginArtImages.length);
    }, 3200);

    return () => window.clearInterval(imageRotation);
  }, [loading, user]);

  function playJumpscareAudio() {
    const audio = jumpscareAudioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setAudioBlocked(false);
    void audio.play()
      .then(() => setAudioBlocked(false))
      .catch(() => setAudioBlocked(true));
  }

  function closeJumpscare() {
    const audio = jumpscareAudioRef.current;
    audio?.pause();
    if (audio) audio.currentTime = 0;
    setShowJumpscare(false);
  }

  function downloadQrCode(format: "png" | "svg") {
    const svg = qrCodeRef.current;
    if (!svg) return;

    const exportSvg = svg.cloneNode(true) as SVGSVGElement;
    exportSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    exportSvg.setAttribute("width", "1024");
    exportSvg.setAttribute("height", "1024");
    const svgBlob = new Blob([new XMLSerializer().serializeToString(exportSvg)], { type: "image/svg+xml;charset=utf-8" });

    if (format === "svg") {
      saveDownload(svgBlob, "qr-meja-ukur.svg");
      setQrDownloadMessage("QR tersimpan sebagai SVG.");
      return;
    }

    const image = new window.Image();
    const imageUrl = window.URL.createObjectURL(svgBlob);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const context = canvas.getContext("2d");
      if (!context) {
        window.URL.revokeObjectURL(imageUrl);
        setQrDownloadMessage("PNG tidak berhasil dibuat. Coba unduh versi SVG.");
        return;
      }

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((pngBlob) => {
        window.URL.revokeObjectURL(imageUrl);
        if (!pngBlob) {
          setQrDownloadMessage("PNG tidak berhasil dibuat. Coba unduh versi SVG.");
          return;
        }
        saveDownload(pngBlob, "qr-meja-ukur.png");
        setQrDownloadMessage("QR tersimpan sebagai PNG 1024 × 1024 px.");
      }, "image/png");
    };
    image.onerror = () => {
      window.URL.revokeObjectURL(imageUrl);
      setQrDownloadMessage("PNG tidak berhasil dibuat. Coba unduh versi SVG.");
    };
    image.src = imageUrl;
  }

  const nextPath = () => {
    const next = new URLSearchParams(window.location.search).get("next") ?? "/";
    return next.startsWith("/") && !next.startsWith("//") ? next : "/";
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setError("");

    try {
      const { data, error: authError } = await client.auth.signInWithPassword({
        email: usernameToAuthEmail(username),
        password,
      });

      if (authError || !data.user) {
        setError("Username atau kata sandi belum cocok. Periksa kembali lalu coba lagi.");
        setShowJumpscare(true);
        playJumpscareAudio();
        return;
      }

      const { data: rosterProfile, error: profileError } = await client
        .from("profiles")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (profileError || !rosterProfile) {
        await client.auth.signOut({ scope: "local" });
        setError(profileError
          ? "Akun belum dapat diverifikasi. Periksa koneksi lalu coba lagi."
          : "Akun ini belum terdaftar. Hubungi pengelola untuk mendapatkan akses.");
        return;
      }

      router.replace(nextPath());
    } catch {
      setError("Koneksi login terganggu. Periksa jaringan lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="auth-message">Memeriksa sesi akun…</div>;
  if (user) {
    return <div className="auth-message"><p>Anda masuk sebagai <strong>{profile?.full_name ?? profile?.username ?? "akun terdaftar"}</strong>.</p><Link className="text-link" href="/">Kembali ke dashboard <ArrowLeft size={15} /></Link></div>;
  }

  return (
    <div className="auth-layout">
      <div className="auth-art" aria-hidden="true">
        {loginArtImages.map((src, index) => (
          <Image
            key={src}
            src={src}
            alt=""
            fill
            sizes="(max-width: 760px) 220px, 360px"
            priority={index === 0}
            loading={index === 0 ? undefined : "eager"}
            className={`auth-art-image${loginImageIndex === index ? " is-active" : ""}`}
          />
        ))}
      </div>
      <section className="auth-panel" aria-labelledby="sign-in-title">
        <h1 id="sign-in-title">Masuk ke meja ukur</h1>
        <p className="auth-intro">Akun dibuat oleh pengelola. Masuk dengan NIM mahasiswa atau username yang didaftarkan.</p>
        {!configured && <div className="inline-notice error-notice">Supabase belum dikonfigurasi. Salin nilai dari <code>.env.example</code> ke <code>.env.local</code>, lalu mulai ulang server lokal.</div>}
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="username">NIM atau username</label>
          <div className="input-with-icon"><UserRound size={17} /><input id="username" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={32} required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Masukkan NIM" /></div>
          <label htmlFor="password">Kata sandi</label>
          <div className="input-with-icon"><KeyRound size={17} /><input id="password" type="password" autoComplete="current-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" /></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button-primary auth-submit" disabled={!configured || busy}>
            {busy ? "Memeriksa akun…" : "Masuk"}
          </button>
        </form>
        <div className="auth-qr-card">
          <a className="auth-qr-code" href={loginPageUrl} target="_blank" rel="noreferrer" aria-label="Buka halaman login Meja Ukur">
            <QRCodeSVG ref={qrCodeRef} value={loginPageUrl} size={104} level="M" marginSize={4} title="QR untuk membuka halaman login Meja Ukur" />
          </a>
          <div className="auth-qr-copy">
            <strong>Buka di perangkat lain</strong>
            <p>Pindai QR untuk menuju halaman login Meja Ukur.</p>
            <a href={loginPageUrl} target="_blank" rel="noreferrer">noise-data-intel-lab.vercel.app</a>
            <div className="auth-qr-downloads" aria-label="Unduh QR code">
              <button type="button" className="button button-quiet" onClick={() => downloadQrCode("png")}>Unduh PNG</button>
              <button type="button" className="button button-quiet" onClick={() => downloadQrCode("svg")}>Unduh SVG</button>
            </div>
            {qrDownloadMessage && <p className="auth-qr-feedback" role="status" aria-live="polite">{qrDownloadMessage}</p>}
          </div>
        </div>
      <audio ref={jumpscareAudioRef} src="/audio/login-error-jumpscare.mp3" preload="auto" />
      {showJumpscare && (
        <dialog
          ref={dialogRef}
          className="jumpscare-dialog"
          aria-labelledby="jumpscare-title"
          aria-describedby="jumpscare-description"
          onCancel={(event) => { event.preventDefault(); closeJumpscare(); }}
        >
          <div className="jumpscare-head">
            <div>
              <h2 id="jumpscare-title">Username atau kata sandi belum cocok</h2>
              <p id="jumpscare-description">Efek kejutan selesai? Tutup untuk mencoba lagi.</p>
            </div>
            <button ref={closeButtonRef} type="button" className="jumpscare-close" onClick={closeJumpscare} aria-label="Tutup gambar kejutan" autoFocus><X size={20} /></button>
          </div>
          <Image
            src="/images/login-error-jumpscare.jpg"
            alt="Meme kartun dengan tulisan: Tua bangka mana ngerti teknologi"
            width={1280}
            height={717}
            sizes="(max-width: 760px) 92vw, 720px"
            className="jumpscare-image"
          />
          <div className="jumpscare-actions">
            {audioBlocked && <button type="button" className="button button-quiet jumpscare-play" onClick={playJumpscareAudio}><Volume2 size={16} /> Putar audio</button>}
            <span>{audioBlocked ? "Browser memblokir putar otomatis." : ""}</span>
          </div>
        </dialog>
      )}
      </section>
    </div>
  );
}

function saveDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
