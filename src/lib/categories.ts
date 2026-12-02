export const BASE_CATEGORIES = ["Desain", "Cetak", "Toko", "Kaca", "Lainnya"] as const;

const COLORS: Record<string, string> = {
  desain: "#bfe3ee",
  cetak: "#f6d7b8",
  toko: "#d9ecd0",
  kaca: "#d6dcff",
  lainnya: "#e6e1d6",
};

export function categoryColor(c: string) {
  const k = (c || "").toLowerCase();
  if (COLORS[k]) return COLORS[k];
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 85%)`;
}
