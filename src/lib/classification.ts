export type Level = "low" | "mid" | "high";

export const thresholdLow = 60;
export const thresholdHigh = 75;

export function levelOf(score: number | null | undefined): Level | null {
  if (score == null) return null;
  return score < thresholdLow ? "low" : score < thresholdHigh ? "mid" : "high";
}

const levelName: Record<Level, string> = {
  low: "پایین",
  mid: "متوسط",
  high: "بالا",
};

const canonical: Record<string, { type: string; strategy: string }> = {
  "low-low-low": {
    type: "A · کمبود پایه",
    strategy: "سرمایه‌گذاری پایه و ساخت توان حل مسئله",
  },
  "high-low-low": {
    type: "B · سرمایه محبوس",
    strategy: "آزادسازی ظرفیت و رفع گلوگاه",
  },
  "high-high-low": {
    type: "C · موفقیت شکننده",
    strategy: "تثبیت و جلوگیری از فرسایش",
  },
  "high-high-high": {
    type: "D · محله مولد",
    strategy: "حفاظت، توسعه و انتقال تجربه",
  },
  "high-mid-high": {
    type: "E · مشکل محدود در یک حلقه",
    strategy: "مداخله نقطه‌ای",
  },
};

// Each axis is within 3 points of a threshold: the type label is provisional.
export function nearThreshold(score: number) {
  return (
    Math.abs(score - thresholdLow) <= 3 || Math.abs(score - thresholdHigh) <= 3
  );
}

function strategyFor(k: Level, t: Level, r: Level) {
  if (k === "low") return "سرمایه‌گذاری پایه و رفع گلوگاه تبدیل";
  if (t === "low") return "آزادسازی ظرفیت و رفع گلوگاه تبدیل";
  if (r === "low") return "تثبیت و جلوگیری از فرسایش";
  return "بهبود هدفمند و تثبیت";
}

export type Classification = {
  type: string;
  code: "A" | "B" | "C" | "D" | "E" | "X";
  canonical: boolean;
  levels: [Level, Level, Level];
  strategy: string;
  borderline: boolean;
};

// Complete 27-cell table over the document thresholds (60 and 75). The five
// documented types keep their exact labels; every other combination is named
// explicitly instead of being reported as "outside the defined types".
export function classify(
  stock: number | null,
  transform: number | null,
  renew: number | null,
): Classification | null {
  const k = levelOf(stock),
    t = levelOf(transform),
    r = levelOf(renew);
  if (!k || !t || !r) return null;
  const known = canonical[`${k}-${t}-${r}`];
  const code = known ? (known.type[0] as Classification["code"]) : "X";
  return {
    type:
      known?.type ??
      `تیپ ترکیبی · K ${levelName[k]}، T ${levelName[t]}، R ${levelName[r]}`,
    code,
    canonical: Boolean(known),
    levels: [k, t, r],
    strategy: known?.strategy ?? strategyFor(k, t, r),
    borderline:
      nearThreshold(stock!) ||
      nearThreshold(transform!) ||
      nearThreshold(renew!),
  };
}
