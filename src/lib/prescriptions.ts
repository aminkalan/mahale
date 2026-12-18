import { prescriptions as base } from "./catalog";
import type { EquityGap } from "./equity";
import type { Fields, Score } from "./model";

export type Recommendation = { id: string; title: string; reason: string };

type ReportLike = {
  type: string;
  axis: Score[];
  layers: Score[];
  gaps: Score[];
  count: number;
};

function positive(value: Score) {
  return value != null && value > 0;
}

// Nine prescription patterns from the document. Each one is derived from the
// computed profile, equity gaps and learning counters; free text is not used.
export function recommendations(
  report: ReportLike,
  equity: EquityGap[] = [],
  learning?: Fields,
): Recommendation[] {
  const out: Recommendation[] = [];
  const [q, t] = report.axis;
  const [c, a, u, e] = report.layers;
  if (c != null && c < 60)
    out.push({
      id: "capacity",
      title: base[0],
      reason: "ظرفیت پایه زیر ۶۰ است؛ شکاف بزرگ به‌تنهایی ملاک نیست.",
    });
  const gapTitles = [base[1], base[2], base[3], base[4]];
  report.gaps.forEach((gap, index) => {
    if (gap == null || !positive(gap)) return;
    const value = gap as number;
    out.push({
      id: `gap-${index}`,
      title: gapTitles[index],
      reason: `شکاف ${index === 0 ? "ظرفیت تا دسترسی" : index === 1 ? "دسترسی تا استفاده" : index === 2 ? "استفاده تا تجربه" : "تجربه تا پیامد"} برابر ${Math.round(value * 10) / 10} است.`,
    });
  });
  if (
    report.type.startsWith("B ·") ||
    (q != null && q >= 75 && t != null && t < 60)
  ) {
    out.push({
      id: "trapped",
      title: "آزادسازی ظرفیت و رفع گلوگاه تبدیل",
      reason: "سرمایه بالا است اما به تبدیل نمی‌رسد.",
    });
  }
  if (
    report.type.startsWith("C ·") ||
    (t != null && t >= 75 && report.axis[2] != null && report.axis[2] < 60)
  ) {
    out.push({
      id: "fragile",
      title: "تثبیت و جلوگیری از فرسایش",
      reason: "تبدیل و وضعیت امروز خوب است اما بازتولید ضعیف است.",
    });
  }
  const unequal = equity.filter((gap) => gap.verdict === "خوب اما نابرابر");
  if (unequal.length) {
    const worst = unequal[0];
    out.push({
      id: "equity",
      title: "مداخله دقیق برای گروه یا مکان محروم",
      reason: `میانگین خوب اما شکاف ${Math.round(worst.gap * 10) / 10} برای ${worst.low[worst.dimension]} در برابر ${worst.high[worst.dimension]} است.`,
    });
  }
  const created = Number(learning?.created),
    solved = Number(learning?.solved),
    last = Number(learning?.last);
  if (
    learning?.created?.trim() &&
    learning?.solved?.trim() &&
    learning?.last?.trim()
  ) {
    const gap = created - solved,
      change = gap - last;
    if (gap > 0 && change > 0)
      out.push({
        id: "rules",
        title: "بازطراحی قواعد حل مسئله",
        reason: "مسائل حل‌نشده بیشتر شده و ناترازی رو به افزایش است.",
      });
  }
  if (
    !out.length &&
    report.count === 40 &&
    [c, a, u, e].every((value) => value != null && value >= 75)
  ) {
    out.push({
      id: "maintain",
      title: "حفاظت، توسعه و انتقال تجربه",
      reason: "همه حلقه‌ها بالای ۷۵ هستند.",
    });
  }
  return out;
}
