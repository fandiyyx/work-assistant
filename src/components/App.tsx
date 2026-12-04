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
      <header className="sticky top-0 z-10 border-b border-line bg-card">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-4 px-[max(4vw,16px)]">
          <div className="text-[17px] font-bold tracking-tight">Work Assistant</div>
          <button
            className="btn btn-alt ml-auto h-9 min-h-0 px-3 text-sm"
            onClick={async () => {
              await api("/api/session", send("DELETE"));
              setSession({ configured: true, authed: false });
              setState(null);
            }}
          >
            Keluar
          </button>
        </div>
        <nav className="mx-auto flex max-w-[1240px] gap-1 overflow-x-auto px-[max(4vw,16px)]">
          {TABS.map(([k, label]) => (
            <a
              key={k}
              href={"#" + k}
              aria-current={tab === k ? "page" : undefined}
              className="flex min-h-11 flex-none items-center border-b-2 border-transparent px-3 text-[15px] font-semibold text-mute hover:text-ink aria-[current=page]:border-brown aria-[current=page]:text-ink"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1240px] px-[max(4vw,16px)] py-[clamp(20px,3.5vw,48px)]">
        {error && (
          <div className="msg mb-4" role="alert">
            {error}
          </div>
        )}
        {!state ? (
          <div className="card flex min-h-75 flex-col items-center justify-center gap-2 text-mute">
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
