import { all, area } from "./catalog";
import type { Assessment, Observation, Score } from "./model";

const scope = { group: all, place: area, time: "کل دوره" };
type Row = Assessment;

function mean(values: Score[]): Score {
  const present = values.filter((value): value is number => value !== null);
  return present.length
    ? present.reduce((sum, value) => sum + value, 0) / present.length
    : null;
}

export const auditCriteria = ["کیفیت", "نگهداری", "حضورپذیری"] as const;

export function auditAgreement(scores: number[]) {
  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  const range = Math.max(...scores) - Math.min(...scores);
  return {
    mean: Math.round(average * 10) / 10,
    range: Math.round(range * 10) / 10,
    label:
      range <= 10 ? "توافق بالا" : range <= 20 ? "توافق متوسط" : "توافق کم",
  };
}

// Qualitative indicators (P3, C2) are scored with a checklist by one or more
// assessors. The indicator value is the mean score and the disagreement between
// assessors is reported next to it.
export function auditSummary(assessments: Row[]) {
  const groups = new Map<string, Row[]>();
  for (const row of assessments) {
    const key = [row.code, row.group, row.place, row.time].join("|");
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].map((rows) => {
    const first = rows[0];
    const agreement = auditAgreement(rows.map((row) => row.score));
    return {
      code: first.code,
      group: first.group,
      place: first.place,
      time: first.time,
      count: rows.length,
      ...agreement,
      rows,
    };
  });
}

export function auditObservations(assessments: Row[]): Observation[] {
  return auditSummary(assessments).map((group) => ({
    ...scope,
    code: group.code,
    group: group.group,
    place: group.place,
    time: group.time,
    value: group.mean,
    stream: 2,
    source: `ممیزی میدانی · ${group.count.toLocaleString("fa-IR")} ارزیاب · ${group.label}`,
    estimate: false,
    method: "ممیزی میدانی",
    confidence: group.count >= 2 && group.range <= 20 ? 0.75 : 0.5,
  }));
}

export function auditMeanCriteria(rows: Row[]) {
  return auditCriteria.map((name) =>
    mean(
      rows.map((row) =>
        row.criteria?.[name] != null ? Number(row.criteria[name]) : null,
      ),
    ),
  );
}
