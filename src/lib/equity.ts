import { all, area } from "./catalog";
import type { Observation } from "./model";

export type Cell = Observation & { index: number; score: number };
export type EquityDimension = "group" | "place" | "time";
export type EquityGap = {
  low: Cell;
  high: Cell;
  dimension: EquityDimension;
  gap: number;
  ratio: number | null;
  cv: number;
  mean: number;
  verdict: string | null;
};

const mainTime = "کل دوره";
const mainValue = (dimension: EquityDimension) =>
  dimension === "group" ? all : dimension === "place" ? area : mainTime;

function spread(scores: number[]) {
  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  const variance =
    scores.reduce((sum, value) => sum + (value - average) ** 2, 0) /
    scores.length;
  const sd = Math.sqrt(variance);
  return { mean: average, cv: average > 0 ? (sd / average) * 100 : 0 };
}

// Reports every comparable gap, not only the largest one. A comparison needs
// at least two peers that share the other dimensions and the same time.
export function equityReport(cells: Cell[]): EquityGap[] {
  const gaps: EquityGap[] = [];
  for (const dimension of ["group", "place", "time"] as const) {
    const others = (["group", "place", "time"] as EquityDimension[]).filter(
      (key) => key !== dimension,
    );
    const main = mainValue(dimension);
    for (const cell of cells) {
      if (cell[dimension] === main) continue;
      const peers = cells.filter(
        (peer) =>
          peer.code === cell.code &&
          others.every((key) => peer[key] === cell[key]) &&
          peer[dimension] !== main,
      );
      if (peers.length < 2 || peers[0] !== cell) continue;
      const ordered = [...peers].sort(
        (first, second) => first.score - second.score,
      );
      const low = ordered[0],
        high = ordered.at(-1)!;
      const stats = spread(ordered.map((peer) => peer.score));
      const gap = high.score - low.score;
      gaps.push({
        low,
        high,
        dimension,
        gap,
        ratio: high.score > 0 ? (low.score / high.score) * 100 : null,
        cv: Math.round(stats.cv * 10) / 10,
        mean: Math.round(stats.mean * 10) / 10,
        verdict: stats.mean >= 75 && gap >= 20 ? "خوب اما نابرابر" : null,
      });
    }
  }
  return gaps.sort((first, second) => second.gap - first.gap);
}
