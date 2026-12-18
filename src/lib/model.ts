import { z } from "zod";
import { all, area, capitals, catalog, stages } from "./catalog";
import { classify } from "./classification";
import { auditObservations } from "./audit";
import { equityReport, type Cell } from "./equity";
import { selectBottleneck } from "./bottleneck";
import { surveyObservations, surveyScores } from "./survey";

export { surveyScores };

const text = z.string().trim().max(500);
const required = text.min(1);
const coords = {
  lat: z.number().min(-80).max(80),
  lon: z.number().min(-180).max(180),
};
export const locationSchema = z.object({
  ...coords,
  name: required,
  city: text,
  radius: z.number().int().min(200).max(1500),
});
export type Place = z.infer<typeof locationSchema>;
const scope = { group: required, place: required, time: required };
export const observationSchema = z
  .object({
    ...scope,
    code: required,
    value: z.number().nonnegative(),
    stream: z.number().int().min(0).max(3),
    source: required,
    estimate: z.boolean(),
    method: text.optional(),
    observedAt: z.iso.date().optional(),
    validUntil: z.iso.date().optional(),
    confidence: z.number().min(0).max(1).optional(),
    license: text.optional(),
    referenceId: text.optional(),
  })
  .refine((row) => {
    const item = catalog.find((entry) => entry.code === row.code);
    return (
      item &&
      row.value >= item.min &&
      row.value <= item.max &&
      (item.unit !== "لیکرت" || (row.value >= 1 && row.value <= 5)) &&
      (!["درصد", "امتیاز"].includes(item.unit) || row.value <= 100)
    );
  });
export type Observation = z.infer<typeof observationSchema>;
const fields = z.record(z.string().max(60), text);
export const surveySchema = z.object({
  ...scope,
  answers: z.array(z.number().int().min(1).max(5)).length(15),
  notes: fields,
});
export type Survey = z.infer<typeof surveySchema>;
export const pointSchema = z.object({ ...coords, name: text, kind: text });
export const assessmentSchema = z
  .object({
    ...scope,
    code: required,
    assessor: required,
    score: z.number().min(0).max(100),
    criteria: z
      .record(z.string().max(60), z.union([text, z.number()]))
      .optional(),
    observedAt: z.iso.date().optional(),
    note: text.optional(),
  })
  .refine((row) => {
    const item = catalog.find((entry) => entry.code === row.code);
    return item && ["امتیاز", "درصد"].includes(item.unit);
  });
export type Assessment = z.infer<typeof assessmentSchema>;
const roundSchema = z.object({
  date: z.iso.date(),
  rows: z.array(observationSchema).max(3000),
  surveys: z.array(surveySchema).max(3000),
  points: z.array(pointSchema).max(500),
  sources: z.array(text).max(10),
  updated: text,
  assessments: z.array(assessmentSchema).max(2000).optional(),
});
export type Round = z.infer<typeof roundSchema>;
export const referenceSchema = z.object({
  source: required,
  values: z.array(z.number()).min(3).max(2000),
});
export type References = Record<string, z.infer<typeof referenceSchema>>;
export const caseSchema = z.object({
  location: locationSchema,
  rounds: z.array(roundSchema).min(1).max(180),
  bounds: z.record(
    z.string(),
    z.tuple([z.number(), z.number()]).refine(([low, high]) => low < high),
  ),
  plans: z.array(fields).max(200),
  journal: z.array(fields).max(500),
  learning: fields,
  evidence: fields,
  references: z.record(z.string(), referenceSchema).optional(),
});
export type Study = z.infer<typeof caseSchema>;
export type Fields = Record<string, string>;
export type Score = number | null;
export const mainScope = { group: all, place: area, time: "کل دوره" };
export const today = () => new Date().toISOString().slice(0, 10);
export const emptyRound = (date: string): Round => ({
  date,
  rows: [],
  surveys: [],
  points: [],
  sources: [],
  updated: "",
  assessments: [],
});
export const newStudy = (location: Place): Study => ({
  location,
  rounds: [emptyRound(today())],
  bounds: {},
  plans: [],
  journal: [],
  learning: {},
  evidence: {},
});
export const fa = (value: Score, digits = 0) =>
  value == null
    ? "—"
    : value.toLocaleString("fa-IR", { maximumFractionDigits: digits });
export const dateLabel = (date: string, short = false) =>
  new Date(`${date}T12:00Z`).toLocaleDateString("fa-IR", {
    timeZone: "UTC",
    month: "long",
    ...(short ? {} : { day: "numeric", year: "numeric" }),
  });
export const band = (score: Score) =>
  score === null
    ? "داده ناکافی"
    : score < 40
      ? "بحرانی"
      : score < 60
        ? "ضعیف"
        : score < 75
          ? "متوسط"
          : score < 90
            ? "خوب"
            : "ممتاز";
export const bandColor = (score: Score) =>
  score === null
    ? "#768392"
    : score < 40
      ? "#d54f51"
      : score < 60
        ? "#e68427"
        : score < 75
          ? "#ae7912"
          : score < 90
            ? "#008877"
            : "#1374b5";
export function mean(values: Score[]): Score {
  const present = values.filter((value): value is number => value !== null);
  return present.length
    ? present.reduce((sum, value) => sum + value, 0) / present.length
    : null;
}

// Normalization basis: when a reference distribution exists for an indicator
// marked "percentile", rank/percentile is used. Otherwise the document min-max
// bounds apply and the basis is labelled as such.
export function referenceBasis(
  code: string,
  _bounds: Study["bounds"],
  references?: References,
) {
  const item = catalog.find((entry) => entry.code === code);
  const reference =
    item?.normalization === "percentile" ? references?.[code] : undefined;
  if (reference && reference.values.length >= 3)
    return {
      mode: "percentile" as const,
      label: `مبنای صدکی: ${reference.source}`,
    };
  return { mode: "minmax" as const, label: "مبنای سند (کف و سقف شاخص)" };
}
export function normalize(
  value: number,
  index: number,
  bounds: Study["bounds"],
  references?: References,
) {
  const item = catalog[index];
  const reference =
    item?.normalization === "percentile" ? references?.[item.code] : undefined;
  if (reference && reference.values.length >= 3) {
    const count = reference.values.filter((entry) =>
      item.reverse ? entry >= value : entry <= value,
    ).length;
    return Math.round((count / reference.values.length) * 10000) / 100;
  }
  const [low, high] = bounds[item.code] ?? [item.min, item.max];
  const fraction = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return Math.round((item.reverse ? 1 - fraction : fraction) * 10000) / 100;
}
function uncertaintyOf(row: Observation) {
  if (typeof row.confidence === "number") return (1 - row.confidence) * 50;
  return row.estimate ? 15 : 5;
}
export function profile(
  rows: Observation[],
  bounds: Study["bounds"],
  references?: References,
) {
  const scores = catalog.map((item, index) =>
    mean(
      rows
        .filter((row) => row.code === item.code)
        .map((row) => normalize(row.value, index, bounds, references)),
    ),
  );
  const select = (test: (item: (typeof catalog)[number]) => boolean) =>
    scores.filter((_, index) => test(catalog[index]));
  const byTag = (tags: string) =>
    select((item) => [...tags].some((tag) => item.tags.includes(tag)));
  const layers = [..."KAUEO"].map((tag) => mean(byTag(tag)));
  const gaps = layers
    .slice(1)
    .map((value, index) =>
      value == null || layers[index] == null
        ? null
        : Math.max(0, layers[index]! - value),
    );
  const capital = capitals.map((_, index) =>
    mean(select((item) => item.capital === index)),
  );
  const axisSets = ["AUEO", "T", "R"].map(byTag);
  const axis = axisSets.map((values) =>
    values.includes(null) ? null : mean(values),
  );
  const margin = ["AUEO", "T", "R"].map((tags) => {
    const values: number[] = [];
    catalog.forEach((item) => {
      if (![...tags].some((tag) => item.tags.includes(tag))) return;
      const cells = rows.filter((row) => row.code === item.code);
      if (!cells.length) return;
      values.push(
        mean(cells.map((cell) => uncertaintyOf(cell as Observation)))!,
      );
    });
    return values.length
      ? Math.round((Math.hypot(...values) / values.length) * 10) / 10
      : null;
  });
  const count = scores.filter((value) => value !== null).length;
  const stock = count === 40 ? mean(capital) : null;
  const [, transform, renew] = axis;
  const classification = classify(stock, transform, renew);
  const maxGap = Math.max(0, ...gaps.map((value) => value ?? 0));
  const bottleneck =
    layers[0] != null && layers[0] < 60
      ? 0
      : maxGap > 0
        ? gaps.indexOf(maxGap) + 1
        : -1;
  return {
    axis,
    axisSets,
    capital,
    scores,
    layers,
    gaps,
    count,
    stock,
    margin,
    type: classification?.type ?? "شواهد ناکافی",
    typeCode: classification?.code ?? null,
    typeLevels: classification?.levels ?? null,
    strategy: classification?.strategy ?? null,
    borderline: classification?.borderline ?? false,
    bottleneck,
  };
}
export const overall = (row: Observation) =>
  row.group === all && row.place === area && row.time === mainScope.time;
export const sameRow = (first: Observation, other: Observation) =>
  first.code === other.code &&
  first.group === other.group &&
  first.place === other.place &&
  first.time === other.time;
export function analyze(
  round: Round,
  bounds: Study["bounds"],
  references?: References,
) {
  const derived = [...round.rows];
  const present = round.rows.filter(overall);
  for (const row of [
    ...surveyObservations(round.surveys),
    ...auditObservations(round.assessments ?? []),
  ]) {
    if (!present.some((entry) => entry.code === row.code)) derived.push(row);
  }
  const result = profile(derived.filter(overall), bounds, references);
  const cells: Cell[] = derived
    .filter((row) => !overall(row))
    .map((row) => {
      const index = catalog.findIndex((item) => item.code === row.code);
      return {
        ...row,
        index,
        score: normalize(row.value, index, bounds, references),
      };
    });
  const equity = equityReport(cells);
  const step = result.bottleneck;
  const relevant =
    step < 0
      ? []
      : derived.flatMap((row) => {
          const index = catalog.findIndex((item) => item.code === row.code);
          if (!catalog[index].tags.includes("KAUEO"[step])) return [];
          const score = normalize(row.value, index, bounds, references);
          const upstream = derived.filter(
            (peer) =>
              peer.group === row.group &&
              peer.place === row.place &&
              peer.time === row.time &&
              peer.code[0] === row.code[0],
          );
          const previous =
            step > 0
              ? profile(upstream, bounds, references).layers[step - 1]
              : null;
          return [
            {
              ...row,
              index,
              score,
              drop: previous == null ? null : previous - score,
            },
          ];
        });
  const { weak, lowest, insufficient } = selectBottleneck(relevant);
  return {
    ...result,
    equity,
    weak,
    lowest,
    insufficient,
    transition:
      step < 0
        ? "شکاف مثبت مشخص نیست"
        : step === 0
          ? "کمبود ظرفیت پایه"
          : `${stages[step - 1]} به ${stages[step]}`,
  };
}
export const priorityFields = [
  "شدت",
  "جمعیت متأثر",
  "قدرت اهرمی",
  "امکان اجرا",
  "عدالت",
];
export function priority(plan: Fields) {
  const parts = priorityFields.map((key) => plan[key]);
  return parts.every(
    (part) => part?.trim() && Number(part) >= 0 && Number(part) <= 100,
  )
    ? mean(parts.map(Number))
    : null;
}
export function decision(plan: Fields) {
  if (
    plan.damage === "yes" ||
    plan.displacement === "yes" ||
    plan.transfer === "yes" ||
    plan.harm === "yes"
  )
    return "توقف و بازبینی";
  if (
    ["damage", "displacement", "transfer", "harm"].some(
      (key) => plan[key] !== "no",
    ) ||
    !plan.review ||
    !plan.owner ||
    !plan.output ||
    !plan.effect ||
    !plan.result ||
    !plan.baseline ||
    !plan.target ||
    !plan.deadline ||
    !plan.risk ||
    !plan.resources ||
    !plan.rule ||
    !plan.mechanism ||
    !plan.scope ||
    !plan.problem ||
    priority(plan) === null
  )
    return "تکمیل شناسنامه و فیلترهای حفاظتی";
  if (!plan.after || !plan.observed) return "نیازمند ارزیابی آزمایشی";
  const change =
    (+plan.after - +plan.baseline) * Math.sign(+plan.target - +plan.baseline);
  return change <= 0
    ? "توقف و بازبینی"
    : change >= Math.abs(+plan.target - +plan.baseline)
      ? "بررسی برای توسعه"
      : "اصلاح سبد";
}
