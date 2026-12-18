import { fa, type Fields, type Score } from "./model";

export const abilities = ["حسگری", "تفسیر", "بازخورد", "انطباق", "حافظه"];
export type Gate =
  "ناقص" | "بدون هشدار" | "هشدار" | "قفل یادگیری" | "اختلال چرخه";

// Gate rule with incomplete data fixed: a missing ability never produces a
// lock or cycle alert. All five abilities must be present first.
export function gate(learning: Fields, index: number): Gate {
  const available = abilities
    .map((_, part) => learning[`${index}-${part}`])
    .filter((value) => value?.trim())
    .map(Number);
  if (available.length < 5) return "ناقص";
  const critical = available.filter((value) => value < 40).length;
  if (critical >= 2) return "اختلال چرخه";
  if (critical === 1) return "قفل یادگیری";
  return available.some((value) => value < 60) ? "هشدار" : "بدون هشدار";
}

export type Safeguards = {
  si: Score;
  gi: Score;
  iri: Score;
  d: number | null;
  change: number | null;
  behind: boolean;
};

export function safeguardMetrics(values: Fields): Safeguards {
  const number = (key: string) =>
    values[key]?.trim() ? Number(values[key]) : null;
  const ratio = (numerator: string, denominator: string) => {
    const first = number(numerator),
      last = number(denominator);
    if (first == null || !last) return null;
    if (numerator !== "women" && first > last) return null;
    return (100 * first) / last;
  };
  const d =
    number("created") != null && number("solved") != null
      ? number("created")! - number("solved")!
      : null;
  const change =
    d != null && number("last") != null ? d - Number(values.last) : null;
  const behind =
    number("speed") != null &&
    number("environment") != null &&
    Number(values.speed) < Number(values.environment);
  return {
    si: ratio("stayed", "total"),
    gi: ratio("women", "men"),
    iri: ratio("internal", "solved"),
    d,
    change,
    behind,
  };
}

export function safeguardText(metrics: Safeguards) {
  const { si, gi, iri, d, change, behind } = metrics;
  return `ماندگاری SI: ${fa(si, 1)}٪ · نسبت حضور GI: ${fa(gi, 1)}٪ · سهم حل محلی (تقریب IRI): ${fa(iri, 1)}٪ · ناترازی D: ${fa(d)} · تغییر D: ${fa(change)} ${d != null && d > 0 ? "· انباشت مسائل" : ""}${change != null && change > 0 ? " · نیاز به بازطراحی قواعد" : ""}${behind ? " · یادگیری از محیط عقب است" : ""}`;
}
