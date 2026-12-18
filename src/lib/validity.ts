import { all, area, catalog, streams } from "./catalog";
import { analyze, type Round, type Score, type Study } from "./model";

const mainScope = { group: all, place: area, time: "کل دوره" };

export type Validity = {
  total: number;
  real: number;
  estimated: number;
  percentReal: number | null;
  byStream: number[];
  missing: string[];
  caveats: string[];
};

// Validity report: share of measured vs estimated observations, stream balance,
// coverage of the 40 indicators and explicit limitations of the current round.
export function validity(round: Round): Validity {
  const rows = round.rows;
  const real = rows.filter((row) => !row.estimate).length;
  const estimated = rows.filter((row) => row.estimate).length;
  const covered = new Set(
    rows
      .filter(
        (row) =>
          row.group === mainScope.group &&
          row.place === mainScope.place &&
          row.time === mainScope.time,
      )
      .map((row) => row.code),
  );
  const missing = catalog
    .filter((item) => !covered.has(item.code))
    .map((item) => item.code);
  const caveats: string[] = [];
  if (!rows.length) caveats.push("هیچ مشاهده‌ای ثبت نشده است.");
  if (estimated)
    caveats.push(
      `${estimated} مشاهده برآوردی است؛ امتیازها باید با شاهد اندازه‌گیری‌شده راستی‌آزمایی شوند.`,
    );
  if (round.surveys.length < 30)
    caveats.push("حجم پیمایش برای تعمیم کافی نیست (کمتر از ۳۰ پاسخ).");
  if (!round.surveys.length) caveats.push("پیمایش ادراکی ثبت نشده است.");
  if ((round.assessments ?? []).length === 0)
    caveats.push("ممیزی میدانی شاخص‌های کیفی ثبت نشده است.");
  return {
    total: rows.length,
    real,
    estimated,
    percentReal: rows.length ? Math.round((real / rows.length) * 100) : null,
    byStream: streams.map(
      (_, index) => rows.filter((row) => row.stream === index).length,
    ),
    missing,
    caveats,
  };
}

export type SensitivityRow = {
  axis: number;
  base: Score;
  withoutEstimate: Score;
  widened: Score;
  maxChange: number | null;
};

// Sensitivity test: recompute Q/T/R without estimated observations and with
// normalization bounds widened by 10 percent. Large moves mean fragile results.
export function sensitivity(study: Study, period: number): SensitivityRow[] {
  const round = study.rounds[period];
  const base = analyze(round, study.bounds, study.references);
  const withoutEstimate = analyze(
    { ...round, rows: round.rows.filter((row) => !row.estimate) },
    study.bounds,
    study.references,
  );
  const wide: Study["bounds"] = { ...study.bounds };
  for (const item of catalog) {
    const [low, high] = study.bounds[item.code] ?? [item.min, item.max];
    const span = high - low;
    wide[item.code] = [low - span * 0.1, high + span * 0.1];
  }
  const widened = analyze(round, wide, study.references);
  return [0, 1, 2].map((axis) => {
    const values = [
      base.axis[axis],
      withoutEstimate.axis[axis],
      widened.axis[axis],
    ].filter((value): value is number => value !== null);
    const maxChange = values.length
      ? Math.max(...values.map((value) => Math.abs(value - base.axis[axis]!)))
      : null;
    return {
      axis,
      base: base.axis[axis],
      withoutEstimate: withoutEstimate.axis[axis],
      widened: widened.axis[axis],
      maxChange: maxChange == null ? null : Math.round(maxChange * 10) / 10,
    };
  });
}
