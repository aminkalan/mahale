import { all, area, catalog, follow, hypotheses, stages } from "./catalog";
import type { Observation, Round, Score, Survey } from "./model";

const scope = { group: all, place: area, time: "کل دوره" };

function mean(values: Score[]): Score {
  const present = values.filter((value): value is number => value !== null);
  return present.length
    ? present.reduce((sum, value) => sum + value, 0) / present.length
    : null;
}

export function surveyScores(surveys: Survey[]) {
  const answers = Array.from({ length: 15 }, (_, index) =>
    mean(
      surveys.map((row) =>
        [2, 13].includes(index)
          ? (5 - row.answers[index]) * 25
          : (row.answers[index] - 1) * 25,
      ),
    ),
  );
  return {
    layers: stages.map((_, step) =>
      mean(
        answers
          .slice(step * 3, step * 3 + 3)
          .filter((_, number) => step !== 4 || number !== 1),
      ),
    ),
    supplement: answers[13],
  };
}

// Two survey items map directly to perceptual indicators. The survey is a
// complementary perceptual stream; it never replaces objective evidence.
export const perceptualMap = [
  { code: "S1", question: 11 },
  { code: "S2", question: 10 },
] as const;

export function surveyObservations(surveys: Survey[]): Observation[] {
  if (!surveys.length) return [];
  return perceptualMap.flatMap(({ code, question }) => {
    if (!catalog.some((item) => item.code === code)) return [];
    const values = surveys.map((row) => row.answers[question]);
    const value = values.reduce((sum, entry) => sum + entry, 0) / values.length;
    return [
      {
        ...scope,
        code,
        value,
        stream: 3,
        source: `پیمایش ادراکی · ${surveys.length} پاسخ · گویه ${question + 1}`,
        estimate: false,
        method: "پیمایش ادراکی",
        confidence: surveys.length >= 30 ? 0.7 : 0.5,
      },
    ];
  });
}

export type SurveyTrigger = {
  question: number;
  layer: number;
  text: string;
  count: number;
  hypotheses: string[];
};

export function triggerHit(question: number, answer: number) {
  return [2, 13].includes(question) ? answer >= 4 : answer <= 2;
}

// Bad answers to survey items activate the competing hypotheses of the same layer.
export function surveyTriggers(surveys: Survey[]): SurveyTrigger[] {
  return Object.entries(follow)
    .map(([key, text]) => {
      const question = Number(key);
      const hits = surveys.filter((row) =>
        triggerHit(question, row.answers[question]),
      ).length;
      const layer = Math.floor(question / 3);
      return {
        question,
        layer,
        text,
        count: hits,
        hypotheses: hypotheses[layer] ?? [],
      };
    })
    .filter((trigger) => trigger.count > 0)
    .sort(
      (first, second) =>
        second.count - first.count || first.question - second.question,
    );
}

export function surveyTrend(rounds: Round[]) {
  return rounds.map((round) => ({
    date: round.date,
    count: round.surveys.length,
    scores: surveyScores(round.surveys),
  }));
}
