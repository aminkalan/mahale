import { describe, expect, it } from "vitest";
import { catalog, stages } from "./catalog";
import { example } from "./example";
import {
  analyze,
  band,
  decision,
  emptyRound,
  mainScope,
  mean,
  normalize,
  priority,
  profile,
  surveyScores,
  type Observation,
  type Survey,
} from "./model";

const item = (code: string) => {
  const found = catalog.find((entry) => entry.code === code);
  if (!found) throw new Error(`unknown indicator ${code}`);
  return found;
};
const valueFor = (code: string, score: number) => {
  const entry = item(code);
  const fraction = (entry.reverse ? 100 - score : score) / 100;
  return entry.min + (entry.max - entry.min) * fraction;
};
const row = (
  code: string,
  value: number,
  extra: Partial<Observation> = {},
): Observation => ({
  ...mainScope,
  code,
  value,
  stream: 0,
  source: "test",
  estimate: false,
  ...extra,
});
const allAt = (score: number) =>
  catalog.map((entry) => row(entry.code, valueFor(entry.code, score)));
const plan = {
  damage: "no",
  displacement: "no",
  transfer: "no",
  harm: "no",
  review: "yes",
  owner: "تیم محله",
  output: "گزارش",
  effect: "کاهش گلوگاه",
  result: "امتیاز دسترسی",
  baseline: "50",
  target: "70",
  deadline: "1405/06/01",
  risk: "تأخیر",
  resources: "بودجه جاری",
  rule: "تصمیم شورا",
  mechanism: "مسیر پیاده",
  scope: "بخش جنوبی",
  problem: "گسست مسیر",
  شدت: "60",
  "جمعیت متأثر": "60",
  "قدرت اهرمی": "60",
  "امکان اجرا": "60",
  عدالت: "60",
};
const survey = (answers: number[]): Survey => ({
  ...mainScope,
  answers,
  notes: {},
});

describe("normalize", () => {
  it("maps direct indicators from min-max to 0-100 and clamps", () => {
    expect(normalize(25, catalog.indexOf(item("H1")), {})).toBe(25);
    expect(normalize(-50, catalog.indexOf(item("H1")), {})).toBe(0);
    expect(normalize(500, catalog.indexOf(item("H1")), {})).toBe(100);
  });
  it("reverses inverse indicators", () => {
    const index = catalog.indexOf(item("N3"));
    expect(normalize(0, index, {})).toBe(100);
    expect(normalize(37.5, index, {})).toBe(50);
    expect(normalize(75, index, {})).toBe(0);
    expect(normalize(150, index, {})).toBe(0);
  });
  it("uses study bounds when they are set", () => {
    expect(normalize(25, catalog.indexOf(item("H1")), { H1: [0, 50] })).toBe(
      50,
    );
    expect(normalize(75, catalog.indexOf(item("H1")), { H1: [0, 50] })).toBe(
      100,
    );
  });
  it("scales Likert values from 1-5", () => {
    expect(normalize(1, catalog.indexOf(item("S1")), {})).toBe(0);
    expect(normalize(3, catalog.indexOf(item("S1")), {})).toBe(50);
    expect(normalize(5, catalog.indexOf(item("S1")), {})).toBe(100);
  });
});

describe("mean and band", () => {
  it("averages present values and ignores null", () => {
    expect(mean([null, 10, 20])).toBe(15);
    expect(mean([null, null])).toBeNull();
    expect(mean([])).toBeNull();
  });
  it("uses the document band limits", () => {
    expect(band(null)).toBe("داده ناکافی");
    expect(band(39.9)).toBe("بحرانی");
    expect(band(40)).toBe("ضعیف");
    expect(band(59.9)).toBe("ضعیف");
    expect(band(60)).toBe("متوسط");
    expect(band(74.9)).toBe("متوسط");
    expect(band(75)).toBe("خوب");
    expect(band(89.9)).toBe("خوب");
    expect(band(90)).toBe("ممتاز");
  });
});

describe("profile", () => {
  it("gives full marks to all capitals, axes and stock when every indicator is at its best", () => {
    const result = profile(allAt(100), {});
    expect(result.count).toBe(40);
    expect(result.scores.every((score) => score === 100)).toBe(true);
    expect(result.layers.every((score) => score === 100)).toBe(true);
    expect(result.capital.every((score) => score === 100)).toBe(true);
    expect(result.axis).toEqual([100, 100, 100]);
    expect(result.stock).toBe(100);
    expect(result.type).toBe("D · محله مولد");
    expect(result.bottleneck).toBe(-1);
  });
  it("classifies a low overall profile as A and picks capacity as bottleneck", () => {
    const result = profile(allAt(50), {});
    expect(result.type).toBe("A · کمبود پایه");
    expect(result.bottleneck).toBe(0);
    expect(result.gaps).toEqual([0, 0, 0, 0]);
  });
  it("finds the largest drop between consecutive layers", () => {
    const rows = allAt(80).map((entry) =>
      ["P4", "P5", "N1", "R1", "E4"].includes(entry.code)
        ? { ...entry, value: valueFor(entry.code, 50) }
        : entry,
    );
    const result = profile(rows, {});
    expect(result.layers).toEqual([80, 50, 80, 80, 80]);
    expect(result.gaps).toEqual([30, 0, 0, 0]);
    expect(result.bottleneck).toBe(1);
    expect(result.type).toBe("D · محله مولد");
  });
  it("returns insufficient evidence when Q, T or R cannot be computed", () => {
    const result = profile([row("H1", 25)], {});
    expect(result.count).toBe(1);
    expect(result.stock).toBeNull();
    expect(result.type).toBe("شواهد ناکافی");
    expect(result.axis).toEqual([null, null, null]);
    expect(result.capital[0]).toBe(25);
  });
  it("treats a medium stock with low transform and renew as an undefined type, not a made-up type", () => {
    const rows = allAt(80).map((entry) =>
      item(entry.code).tags.includes("T") || item(entry.code).tags.includes("R")
        ? { ...entry, value: valueFor(entry.code, 50) }
        : entry,
    );
    const result = profile(rows, {});
    expect(result.stock).toBe(68);
    expect(result.axis[1]).toBe(50);
    expect(result.axis[2]).toBe(50);
    expect(result.type).toBe("تیپ ترکیبی · K متوسط، T پایین، R پایین");
    expect(result.typeCode).toBe("X");
  });
});

describe("analyze", () => {
  it("returns no bottleneck when overall scores are complete and equal", () => {
    const round = { ...emptyRound("2026-01-15"), rows: allAt(100) };
    const result = analyze(round, {});
    expect(result.weak).toBeUndefined();
    expect(result.equity).toEqual([]);
    expect(result.transition).toBe("شکاف مثبت مشخص نیست");
  });
  it("computes the gap between groups for the same indicator and place", () => {
    const round = {
      ...emptyRound("2026-01-15"),
      rows: [
        ...allAt(100),
        row("P3", 38, { group: "سالمندان" }),
        row("P3", 69, { group: "بزرگسالان" }),
      ],
    };
    const result = analyze(round, {});
    expect(result.equity).toHaveLength(1);
    expect(result.equity[0].dimension).toBe("group");
    expect(result.equity[0].low.group).toBe("سالمندان");
    expect(result.equity[0].high.group).toBe("بزرگسالان");
    expect(result.equity[0].gap).toBe(31);
  });
  it("matches the sample study snapshot", () => {
    const result = analyze(example.rounds.at(-1)!, {});
    expect(result.axis[0]).toBeCloseTo(77.3, 1);
    expect(result.axis[1]).toBeCloseTo(57.4, 1);
    expect(result.axis[2]).toBeCloseTo(66.1, 1);
    expect(result.capital[0]).toBeCloseTo(82, 0);
    expect(result.stock).not.toBeNull();
    expect(result.type).toBe("تیپ ترکیبی · K متوسط، T پایین، R متوسط");
    expect(result.typeCode).toBe("X");
    expect(result.bottleneck).toBe(2);
    expect(result.transition).toBe(`${stages[1]} به ${stages[2]}`);
    expect(result.weak?.code).toBe("P3");
    expect(result.weak?.score).toBeCloseTo(59, 0);
    expect(result.weak?.drop).toBeCloseTo(30, 0);
    expect(result.equity[0].low.group).toBe("سالمندان");
    expect(result.equity[0].gap).toBeCloseTo(31, 0);
    expect(result.equity[0].ratio).toBeCloseTo(55, 0);
    expect(result.equity[0].verdict).toBeNull();
    expect(result.lowest?.score).toBeCloseTo(38, 0);
    expect(result.margin).toHaveLength(3);
    expect(result.margin[0]).not.toBeNull();
  });
});

describe("surveyScores", () => {
  it("maps answers to 0-100 with reverse items and keeps the supplement separate", () => {
    const result = surveyScores([survey(Array(15).fill(3))]);
    expect(result.layers).toEqual([50, 50, 50, 50, 50]);
    expect(result.supplement).toBe(50);
  });
  it("reverses the noise and loneliness questions", () => {
    const answers = Array(15).fill(3);
    answers[2] = 1;
    answers[13] = 5;
    const result = surveyScores([survey(answers)]);
    expect(result.layers[0]).toBeCloseTo((50 + 50 + 100) / 3, 1);
    expect(result.supplement).toBe(0);
    expect(result.layers[4]).toBe(50);
  });
  it("excludes the loneliness item from the outcome layer", () => {
    const answers = Array(15).fill(3);
    answers[13] = 1;
    const result = surveyScores([survey(answers)]);
    expect(result.layers[4]).toBe(50);
    expect(result.supplement).toBe(100);
  });
  it("averages several surveys and returns null when no survey exists", () => {
    expect(
      surveyScores([survey(Array(15).fill(1)), survey(Array(15).fill(5))])
        .layers,
    ).toEqual([50, 50, 50, 50, 50]);
    expect(surveyScores([]).layers).toEqual([null, null, null, null, null]);
  });
});

describe("priority", () => {
  it("averages the five fields only when all are numbers between 0 and 100", () => {
    expect(priority(plan)).toBe(60);
    expect(priority({ ...plan, شدت: "80" })).toBe(64);
    expect(priority({ ...plan, شدت: "" })).toBeNull();
    expect(priority({ ...plan, شدت: "101" })).toBeNull();
    expect(priority({ ...plan, شدت: "-1" })).toBeNull();
    expect(priority({})).toBeNull();
  });
});

describe("decision", () => {
  it("stops any plan with a harm flag", () => {
    for (const key of ["damage", "displacement", "transfer", "harm"]) {
      expect(
        decision({ ...plan, [key]: "yes", after: "70", observed: "yes" }),
      ).toBe("توقف و بازبینی");
    }
  });
  it("asks for a complete identification card and safety filters first", () => {
    expect(decision({})).toBe("تکمیل شناسنامه و فیلترهای حفاظتی");
    expect(decision({ ...plan, owner: "" })).toBe(
      "تکمیل شناسنامه و فیلترهای حفاظتی",
    );
    expect(decision({ ...plan, damage: "" })).toBe(
      "تکمیل شناسنامه و فیلترهای حفاظتی",
    );
    expect(decision({ ...plan, عدالت: "" })).toBe(
      "تکمیل شناسنامه و فیلترهای حفاظتی",
    );
  });
  it("requires a pilot evaluation when before/after data is missing", () => {
    expect(decision(plan)).toBe("نیازمند ارزیابی آزمایشی");
    expect(decision({ ...plan, observed: "yes" })).toBe(
      "نیازمند ارزیابی آزمایشی",
    );
  });
  it("judges the measured change against the target", () => {
    expect(decision({ ...plan, after: "45", observed: "yes" })).toBe(
      "توقف و بازبینی",
    );
    expect(decision({ ...plan, after: "50", observed: "yes" })).toBe(
      "توقف و بازبینی",
    );
    expect(decision({ ...plan, after: "60", observed: "yes" })).toBe(
      "اصلاح سبد",
    );
    expect(decision({ ...plan, after: "70", observed: "yes" })).toBe(
      "بررسی برای توسعه",
    );
    expect(decision({ ...plan, after: "85", observed: "yes" })).toBe(
      "بررسی برای توسعه",
    );
  });
  it("works when the target moves downwards", () => {
    const lower = { ...plan, baseline: "70", target: "50", observed: "yes" };
    expect(decision({ ...lower, after: "60" })).toBe("اصلاح سبد");
    expect(decision({ ...lower, after: "50" })).toBe("بررسی برای توسعه");
    expect(decision({ ...lower, after: "75" })).toBe("توقف و بازبینی");
  });
});
