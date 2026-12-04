"use client";

import { useRef, useState } from "react";
import { api, send } from "@/lib/client";

/** Point every <link rel="icon"> at a fresh URL so the browser tab updates right away. */
function refreshFavicon() {
  const v = Date.now();
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]').forEach((l) => {
    l.href = `/api/favicon?v=${v}`;
  });
  return `/api/favicon?v=${v}`;
}

export default function PengaturanTab() {
  const [icon, setIcon] = useState("/api/favicon");
  const [iconMsg, setIconMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(f?: File | null) {
    if (!f) return;
    if (f.size > 256 * 1024) return setIconMsg("Ikon maksimal 256 KB. Perkecil dulu di tab Gambar.");
    setBusy(true);
    setIconMsg("");
    try {
      const res = await fetch("/api/favicon", { method: "PUT", headers: { "Content-Type": f.type || "image/png" }, body: f });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah.");
      setIcon(refreshFavicon());
      setIconMsg("Ikon diganti. Tab browser akan memakai ikon baru (kadang perlu muat ulang).");
    } catch (e) {
      setIconMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    try {
      await api("/api/favicon", send("DELETE"));
      setIcon(refreshFavicon());
      setIconMsg("Kembali ke ikon bawaan.");
    } catch (e) {
      setIconMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (next !== again) return setPwMsg({ ok: false, text: "Kata sandi baru dan ulangannya tidak sama." });
    try {
      await api("/api/password", send("PUT", { current: cur, next }));
      setCur("");
      setNext("");
      setAgain("");
      setPwMsg({ ok: true, text: "Kata sandi diganti. Perangkat lain harus masuk lagi dengan kata sandi baru." });
    } catch (err) {
      setPwMsg({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2">
        <h2 className="h2">Pengaturan</h2>
        <p className="text-mute">Ikon aplikasi dan kata sandi masuk. Tersimpan di Cloudflare R2.</p>
      </div>

      <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))]">
        <div className="card p-4">
          <b className="block mb-3">Ikon aplikasi (favicon)</b>
          <p className="note mb-4">Tampil di tab browser dan saat halaman disimpan ke layar utama HP. PNG persegi 512×512 paling bagus; SVG, ICO, JPG dan WebP juga bisa (maks. 256 KB).</p>
          <div className="mb-4 flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon} alt="Ikon aplikasi saat ini" className="size-16 rounded-xl border border-line bg-bg object-contain" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon} alt="" aria-hidden className="size-8 rounded-md object-contain" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon} alt="" aria-hidden className="size-4 object-contain" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
              Ganti ikon
            </button>
            <button className="btn btn-alt" disabled={busy} onClick={reset}>
              Pakai ikon bawaan
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/jpeg,image/webp,.ico"
              hidden
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          {iconMsg && <div className="msg mt-3 rounded-xl p-2 text-sm">{iconMsg}</div>}
        </div>

        <form className="card p-4" onSubmit={changePassword}>
          <b className="block mb-3">Ganti kata sandi</b>
          <p className="note mb-4">Setelah diganti, semua perangkat lain otomatis keluar.</p>
          <input type="text" name="username" autoComplete="username" value="work-assistant" readOnly hidden />
          <label className="field mb-3">
            Kata sandi lama
            <input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
          </label>
          <label className="field mb-3">
            Kata sandi baru (min. 6 karakter)
            <input className="input" type="password" autoComplete="new-password" minLength={6} value={next} onChange={(e) => setNext(e.target.value)} required />
          </label>
          <label className="field mb-3">
            Ulangi kata sandi baru
            <input className="input" type="password" autoComplete="new-password" minLength={6} value={again} onChange={(e) => setAgain(e.target.value)} required />
          </label>
          <button className="btn w-full">Simpan kata sandi</button>
          {pwMsg && <p className={`mt-3 text-sm font-semibold ${pwMsg.ok ? "" : "text-mag"}`}>{pwMsg.text}</p>}
        </form>
      </div>
    </section>
  );
}
