"use client";

import { useRef, useState } from "react";
import { api, saveBlob, send } from "@/lib/client";
import { dStr } from "@/lib/absen";

export default function BackupBar({ reload }: { reload: () => Promise<void> }) {
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <footer className="mt-10">
      <div className="card p-4 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        <div className="flex flex-col gap-1">
          <b className="block">Cadangan data</b>
          <small className="note">
            Semua data sudah tersimpan di Cloudflare R2. Unduh backup sesekali untuk arsip, atau untuk memindahkan data.
          </small>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-alt"
            onClick={async () => {
              try {
                const data = await api("/api/backup");
                saveBlob(`backup-work-assistant-${dStr(new Date())}.json`, new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
                setMsg("Backup diunduh.");
              } catch (e) {
                setMsg((e as Error).message);
              }
            }}
          >
            Unduh backup
          </button>
          <button className="btn btn-alt" onClick={() => fileRef.current?.click()}>
            Pulihkan dari backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (!window.confirm("Pulihkan akan MENGGANTI semua data sekarang dengan isi file backup. Lanjutkan?")) return;
              try {
                const r = await api<{ restored: number }>("/api/backup", send("POST", JSON.parse(await f.text())));
                setMsg(`${r.restored} data dipulihkan.`);
                await reload();
              } catch (err) {
                setMsg("Gagal memulihkan: " + (err as Error).message);
              }
            }}
          />
        </div>
      </div>
      {msg && (
        <div className="msg mt-3 rounded-xl p-2" role="status">
          {msg}
        </div>
      )}
    </footer>
  );
}
