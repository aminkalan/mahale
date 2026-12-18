import type { Observation } from "./model";

export type BottleneckCell = Observation & {
  index: number;
  score: number;
  drop: number | null;
};

// Rule: the initial bottleneck is the cell with the largest drop from the
// previous layer. The lowest-scoring cell is reported next to it, including
// cells that have no previous-layer evidence (drop = null). Those cells are
// never silently removed from consideration.
export function selectBottleneck(candidates: BottleneckCell[]) {
  const known = candidates.filter((cell) => cell.drop !== null);
  const byDrop = [...known].sort(
    (first, second) => second.drop! - first.drop! || first.score - second.score,
  );
  const lowest = [...candidates].sort(
    (first, second) => first.score - second.score,
  )[0];
  const insufficient = candidates.filter((cell) => cell.drop === null);
  return { weak: byDrop[0] ?? lowest, lowest, insufficient };
}
