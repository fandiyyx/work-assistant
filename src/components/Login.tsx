"use client";

import { useState } from "react";
import { api, send } from "@/lib/client";

export default function Login({ configured, onDone }: { configured: boolean; onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <form
        className="card w-full max-w-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg("");
          try {
            await api("/api/session", send("POST", { password: pw }));
            onDone();
          } catch (err) {
            setMsg((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 className="text-[28px] leading-tight font-extrabold">Work Assistant</h1>
        <p className="note mb-4">Toko Mantap · masukkan kata sandi untuk membuka.</p>
        {!configured && (
          <p className="msg mb-3 text-sm">
            Kata sandi belum diatur. Tambahkan secret <b>APP_PASSWORD</b> di pengaturan Worker Cloudflare.
          </p>
        )}
        <input type="text" name="username" autoComplete="username" value="toko-mantap" readOnly hidden />
        <label className="field">
          Kata sandi
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoFocus
            required
          />
        </label>
        {msg && <p className="mt-3 text-sm font-semibold text-mag">{msg}</p>}
        <button className="btn mt-4 w-full" disabled={busy || !configured}>
          {busy ? "Memeriksa …" : "Masuk"}
        </button>
      </form>
    </div>
  );
}
