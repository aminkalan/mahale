import { catalog } from "./catalog";
import { emptyRound, mainScope, type Study } from "./model";

const movements = [
  [-14, -11, -12, -7, -10, -6, -8, -4, -6, -1, -3, 0],
  [-5, -8, -1, -3, 2, -4, -2, -6, -1, -3, 3, 0],
  [-15, -10, -13, -11, -6, -8, -4, -6, -3, -5, -4, 0],
];
const levels = [
  89, 83, 85, 72, 81, 66, 84, 68, 51, 69, 51, 53, 75, 69, 39, 84, 92, 59, 92,
  86, 77, 65, 75, 52, 68, 97, 62, 88, 66, 81, 48, 52, 41, 43, 47, 80, 65, 70,
  56, 78,
];
export const example: Study = {
  location: {
    name: "یوسف‌آباد",
    city: "تهران",
    lat: 35.735,
    lon: 51.405,
    radius: 850,
  },
  bounds: {},
  plans: [],
  journal: [],
  evidence: {},
  learning: {},
  rounds: movements[0].map((_, month) => {
    const round = emptyRound(
      new Date(Date.UTC(2026, month, 15)).toISOString().slice(0, 10),
    );
    round.rows = catalog.map((item, index) => {
      const axis = item.tags.includes("T")
        ? 1
        : item.tags.includes("R")
          ? 2
          : 0;
      const score = levels[index] + movements[axis][month];
      return {
        ...mainScope,
        code: item.code,
        value:
          item.min +
          ((item.max - item.min) * (item.reverse ? 100 - score : score)) / 100,
        source: "مثال آموزشی؛ نه اندازه‌گیری واقعی",
        stream: index % 4,
        estimate: false,
      };
    });
    for (const [group, value] of [
      ["سالمندان", 38],
      ["بزرگسالان", 69],
    ] as const)
      round.rows.push({
        ...round.rows[17],
        place: "بخش جنوبی",
        group,
        time: "عصر",
        value,
      });
    return round;
  }),
};
