"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, send } from "@/lib/client";
import type { State } from "./types";
import Login from "./Login";
import AbsenTab from "./AbsenTab";
import TugasTab from "./TugasTab";
import CetakTab from "./CetakTab";
import GambarTab from "./GambarTab";
import QrTab from "./QrTab";
import BackupBar from "./BackupBar";
import PengaturanTab from "./PengaturanTab";

const TABS = [
  ["absen", "Rekap Absen"],
  ["tugas", "Tugas"],
  ["cetak", "Ukuran Cetak"],
  ["gambar", "Gambar"],
  ["qr", "QR Code"],
  ["pengaturan", "Pengaturan"],
] as const;
type Tab = (typeof TABS)[number][0];

const tabFromHash = (): Tab => {
  const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return (TABS.find(([k]) => k === h)?.[0] ?? "absen") as Tab;
};

export default function App() {
  const [session, setSession] = useState<{ configured: boolean; authed: boolean } | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("absen");

  useEffect(() => {
    const on = () => setTab(tabFromHash());
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const load = useCallback(async (recapId?: number) => {
    try {
      const s = await api<State>("/api/state" + (recapId ? `?recap=${recapId}` : ""));
      setState(s);
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setSession({ configured: true, authed: false });
      else setError((e as Error).message);
    }
  }, []);

  // Session expired or logged out in another tab: show the login screen again.
  useEffect(() => {
    const on = () => {
      setSession({ configured: true, authed: false });
      setState(null);
      setError("");
    };
    window.addEventListener("auth-expired", on);
    return () => window.removeEventListener("auth-expired", on);
  }, []);

  useEffect(() => {
    api<{ configured: boolean; authed: boolean }>("/api/session")
      .then((s) => {
        setSession(s);
        if (s.authed) load();
      })
      .catch((e) => setError((e as Error).message));
  }, [load]);

  const saveSetting = useCallback(async (key: string, value: string) => {
    setState((s) => (s ? { ...s, settings: { ...s.settings, [key]: value } } : s));
    try {
      await api("/api/settings", send("PUT", { key, value }));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  if (!session) return <Splash text={error || "Memuat …"} />;
  if (!session.authed)
    return (
      <Login
        configured={session.configured}
        onDone={() => {
          setSession({ configured: true, authed: true });
          load();
        }}
      />
    );

  return (
    <>
      <header className="sticky top-0 z-10 bg-ink text-bg">
        <div className="flex max-w-310 flex-wrap items-end gap-x-6 gap-y-1 px-[max(4vw,16px)] pt-2.5 pb-2.5">
          <div className="flex flex-col gap-1">
            <div className="text-[17px] font-extrabold">Work Assistant · Toko Mantap</div>
            <nav className="flex gap-0.5 overflow-x-auto">
              {TABS.map(([k, label]) => (
                <a
                  key={k}
                  href={"#" + k}
                  aria-current={tab === k ? "page" : undefined}
                  className="flex min-h-11 flex-none items-center rounded-t-[10px] px-3.5 text-[15px] font-semibold opacity-75 aria-[current=page]:bg-bg aria-[current=page]:text-ink aria-[current=page]:opacity-100"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
          <button
            className="mb-2 text-sm opacity-75 hover:opacity-100"
            onClick={async () => {
              await api("/api/session", send("DELETE"));
              setSession({ configured: true, authed: false });
              setState(null);
            }}
          >
            Keluar
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-310 px-[max(4vw,16px)] py-[clamp(20px,3.5vw,48px)]">
        {error && (
          <div className="msg mb-4 rounded-xl p-4 border border-mute/30" role="alert">
            {error}
          </div>
        )}
        {!state ? (
          <div className="card min-h-75 flex flex-col items-center justify-center gap-2 text-mute">
            Memuat data …
          </div>
        ) : (
          <section className="space-y-6">
            {tab === "absen" && <AbsenTab state={state} reload={load} saveSetting={saveSetting} onError={setError} />}
            {tab === "tugas" && <TugasTab state={state} setState={setState} saveSetting={saveSetting} onError={setError} />}
            {tab === "cetak" && <CetakTab />}
            {tab === "gambar" && <GambarTab />}
            {tab === "qr" && <QrTab settings={state.settings} saveSetting={saveSetting} />}
            {tab === "pengaturan" && <PengaturanTab />}
            <BackupBar reload={load} />
          </section>
        )}
      </main>
    </>
  );
}

function Splash({ text }: { text: string }) {
  return <div className="grid min-h-screen place-items-center text-mute">{text}</div>;
}
