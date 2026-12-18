import { all, area, catalog } from "./catalog";
import { decision, type Fields, type Round, type Study } from "./model";

const overallScope = { group: all, place: area, time: "کل دوره" };

export type PlanEvaluation = {
  code: string;
  indicator: string;
  beforeDate: string;
  afterDate: string;
  baseline: number | null;
  after: number | null;
  controlBefore: number | null;
  controlAfter: number | null;
  change: number | null;
  controlChange: number | null;
  net: number | null;
  progress: number | null;
  verdict: string;
};

function roundAt(rounds: Round[], date: string, side: "before" | "after") {
  const exact = rounds.find((round) => round.date === date);
  if (exact) return exact;
  const sorted = [...rounds].sort((first, second) =>
    first.date.localeCompare(second.date),
  );
  return side === "before"
    ? [...sorted].reverse().find((round) => round.date <= date)
    : sorted.find((round) => round.date >= date);
}

function cell(
  round: Round,
  code: string,
  scope: { group: string; place: string; time: string },
) {
  return (
    round.rows.find(
      (row) =>
        row.code === code &&
        row.group === scope.group &&
        row.place === scope.place &&
        row.time === scope.time,
    ) ??
    round.rows.find(
      (row) =>
        row.code === code &&
        row.group === overallScope.group &&
        row.place === overallScope.place &&
        row.time === overallScope.time,
    )
  );
}

// Plan evaluation reads the target indicator from two real assessment rounds
// and compares it with the neighbourhood-wide trend of the same indicator.
export function evaluatePlan(
  study: Study,
  plan: Fields,
): PlanEvaluation | null {
  const code = plan.code?.trim();
  const item = catalog.find((entry) => entry.code === code);
  if (!item || !plan.baseDate || !plan.afterDate) return null;
  const before = roundAt(study.rounds, plan.baseDate, "before");
  const after = roundAt(study.rounds, plan.afterDate, "after");
  if (!before || !after || before.date === after.date) return null;
  const scope = {
    group: plan.group?.trim() || all,
    place: plan.place?.trim() || area,
    time: plan.time?.trim() || "کل دوره",
  };
  const baseline = cell(before, code, scope)?.value ?? null;
  const afterValue = cell(after, code, scope)?.value ?? null;
  const controlBefore = cell(before, code, overallScope)?.value ?? null;
  const controlAfter = cell(after, code, overallScope)?.value ?? null;
  const change =
    baseline != null && afterValue != null ? afterValue - baseline : null;
  const controlChange =
    controlBefore != null && controlAfter != null
      ? controlAfter - controlBefore
      : null;
  const net = change != null ? change - (controlChange ?? 0) : null;
  const target = plan.target?.trim() ? Number(plan.target) : NaN;
  const start = plan.baseline?.trim() ? Number(plan.baseline) : NaN;
  const distance = Math.abs(target - start);
  const progress =
    change != null &&
    distance > 0 &&
    Number.isFinite(target) &&
    Number.isFinite(start)
      ? (change * Math.sign(target - start)) / distance
      : null;
  let verdict = "داده کافی برای ارزیابی دو دوره‌ای نیست";
  if (change != null) {
    if ((net ?? change) <= 0) verdict = "توقف و بازبینی";
    else if (progress != null && progress >= 1) verdict = "بررسی برای توسعه";
    else verdict = "اصلاح سبد";
  }
  return {
    code: item.code,
    indicator: item.name,
    beforeDate: before.date,
    afterDate: after.date,
    baseline,
    after: afterValue,
    controlBefore,
    controlAfter,
    change,
    controlChange,
    net,
    progress: progress == null ? null : Math.round(progress * 100) / 100,
    verdict,
  };
}

export function decidePlan(plan: Fields, evaluation: PlanEvaluation | null) {
  if (
    plan.damage === "yes" ||
    plan.displacement === "yes" ||
    plan.transfer === "yes" ||
    plan.harm === "yes"
  )
    return "توقف و بازبینی";
  const base = decision(plan);
  if (base === "توقف و بازبینی" || base === "تکمیل شناسنامه و فیلترهای حفاظتی")
    return base;
  if (
    evaluation &&
    evaluation.verdict !== "داده کافی برای ارزیابی دو دوره‌ای نیست"
  )
    return evaluation.verdict;
  return base;
}
