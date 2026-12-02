"use client";

import { useState } from "react";
import { api, send } from "@/lib/client";

/** Login screen. On the very first visit (no password yet) it asks to create one instead. */
export default function Login({ configured, onDone }: { configured: boolean; onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const setup = !configured;

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <form
        className="card w-full max-w-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (setup && pw !== again) return setMsg("Kata sandi dan ulangannya tidak sama.");
          setBusy(true);
          setMsg("");
          try {
            await api(setup ? "/api/session/setup" : "/api/session", send("POST", { password: pw }));
            onDone();
          } catch (err) {
            setMsg((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/api/favicon" alt="" className="mb-3 size-12 rounded-xl" />
        <h1 className="text-[28px] leading-tight font-extrabold">Work Assistant</h1>
        <p className="note mb-4">
          {setup ? "Toko Mantap · pertama kali dibuka. Buat kata sandi untuk mengunci aplikasi ini." : "Toko Mantap · masukkan kata sandi untuk membuka."}
        </p>
        <input type="text" name="username" autoComplete="username" value="toko-mantap" readOnly hidden />
        <label className="field">
          {setup ? "Kata sandi baru (min. 6 karakter)" : "Kata sandi"}
          <input
            className="input"
            type="password"
            autoComplete={setup ? "new-password" : "current-password"}
            minLength={setup ? 6 : undefined}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoFocus
            required
          />
        </label>
        {setup && (
          <label className="field mt-2.5">
            Ulangi kata sandi
            <input className="input" type="password" autoComplete="new-password" minLength={6} value={again} onChange={(e) => setAgain(e.target.value)} required />
          </label>
        )}
        {msg && <p className="mt-3 text-sm font-semibold text-mag">{msg}</p>}
        <button className="btn mt-4 w-full" disabled={busy}>
          {busy ? "Memeriksa …" : setup ? "Buat kata sandi & masuk" : "Masuk"}
        </button>
        {setup && <p className="note mt-3">Kata sandi bisa diganti nanti di tab Pengaturan.</p>}
      </form>
    </div>
  );
}
