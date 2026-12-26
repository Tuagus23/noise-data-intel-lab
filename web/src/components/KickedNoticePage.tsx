"use client";

import Image from "next/image";
import Link from "next/link";
import { Activity } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export default function KickedNoticePage() {
  const { clearKickNotice, kickNoticeReady, kicked, user } = useAuth();

  if (!kickNoticeReady) {
    return (
      <main className="kicked-page" aria-busy="true">
        <div className="kicked-loading" role="status">Memeriksa status sesi…</div>
      </main>
    );
  }

  return (
    <main className="kicked-page">
      <div className={`kicked-layout${kicked ? "" : " kicked-layout-plain"}`}>
        <section className="kicked-copy" aria-labelledby="kicked-title">
          <Link className="brand-lockup kicked-brand" href="/" aria-label="Meja Ukur">
            <span className="brand-mark" aria-hidden="true"><Activity size={18} /></span>
            <span>meja<span>ukur</span></span>
          </Link>
          <p className={`kicked-status${kicked ? " is-kicked" : ""}`}>
            <span aria-hidden="true" />{kicked ? "Sesi dihentikan" : "Status sesi"}
          </p>
          <h1 id="kicked-title">{kicked ? "Kamu sudah di-kick." : user ? "Sesi kamu masih aktif." : "Sesi tidak aktif."}</h1>
          <p className="kicked-description">
            {kicked
              ? "Super admin telah mengeluarkan akun ini dari sesi aktif. Kamu bisa masuk kembali untuk memulai sesi baru."
              : user
                ? "Tidak ada aksi kick yang tercatat untuk sesi ini. Kembali ke dashboard untuk melanjutkan."
                : "Halaman ini muncul setelah sesi berakhir. Masuk untuk melanjutkan simulasi suhu."}
          </p>
          {kicked ? (
            <Link className="button button-primary kicked-action" href="/auth" onClick={clearKickNotice}>
              Ke halaman login
            </Link>
          ) : user ? (
            <Link className="button button-primary kicked-action" href="/">Kembali ke dashboard</Link>
          ) : (
            <Link className="button button-primary kicked-action" href="/auth">Ke halaman login</Link>
          )}
          <p className="kicked-footnote">
            {kicked
              ? "Sesi lama sudah dicabut; masuk kembali untuk memulai sesi baru."
              : user
                ? "Sesi masih aktif dan dapat digunakan."
                : "Masuk kembali untuk memulai sesi baru."}
          </p>
        </section>
        {kicked && (
          <figure className="kicked-sticker-frame">
            <Image
              src="/images/kicked-sticker.jpg"
              alt="Stiker meme lucu yang menunjuk ke arah pembaca"
              width={533}
              height={533}
              fetchPriority="high"
              className="kicked-sticker"
            />
            <figcaption>Pesan kecil dari meja admin.</figcaption>
          </figure>
        )}
      </div>
    </main>
  );
}
