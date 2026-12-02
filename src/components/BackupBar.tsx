"use client";

import { useRef, useState } from "react";
import { api, saveBlob, send } from "@/lib/client";
import { dStr } from "@/lib/absen";

export default function BackupBar({ reload }: { reload: () => Promise<void> }) {
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <footer className="mt-10">
      <div className="card flex flex-wrap items-center gap-2.5">
        <div className="flex-[1_1_260px]">
          <b>Cadangan data</b>
          <br />
          <small className="note">
            Semua data sudah tersimpan di database Cloudflare. Unduh backup sesekali untuk arsip, atau untuk memindahkan data.
          </small>
        </div>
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
      {msg && (
        <p className="msg mt-2.5" role="status">
          {msg}
        </p>
      )}
    </footer>
  );
}
