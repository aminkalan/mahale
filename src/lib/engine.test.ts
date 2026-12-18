import { describe, expect, it } from "vitest";
import { auditAgreement, auditObservations, auditSummary } from "./audit";
import { selectBottleneck, type BottleneckCell } from "./bottleneck";
import { catalog } from "./catalog";
import { classify, levelOf } from "./classification";
import { equityReport, type Cell } from "./equity";
import { evaluatePlan, decidePlan } from "./evaluation";
import { evidenceLevel } from "./evidence";
import { example } from "./example";
import { applyImport, mapImport, parseCsv } from "./import";
import { gate, safeguardMetrics, safeguardText } from "./learning";
import {
  analyze,
  emptyRound,
  mainScope,
  normalize,
  referenceBasis,
  type Observation,
  type Survey,
} from "./model";
import { recommendations } from "./prescriptions";
import { surveyObservations, surveyScores, surveyTriggers } from "./survey";
import { sensitivity, validity } from "./validity";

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
const cell = (
  code: string,
  score: number,
  extra: Partial<Cell> = {},
): Cell => ({
  ...row(code, score),
  index: catalog.findIndex((item) => item.code === code),
  score,
  ...extra,
});
const answers = (value: number) => Array(15).fill(value);
const survey = (values: number[]): Survey => ({
  ...mainScope,
  answers: values,
  notes: {},
});

describe("classification", () => {
  it("uses the document thresholds for levels", () => {
    expect(levelOf(null)).toBeNull();
    expect(levelOf(59.9)).toBe("low");
    expect(levelOf(60)).toBe("mid");
    expect(levelOf(74.9)).toBe("mid");
    expect(levelOf(75)).toBe("high");
  });
  it("keeps the five documented types", () => {
    expect(classify(50, 50, 50)?.type).toBe("A · کمبود پایه");
    expect(classify(80, 50, 50)?.type).toBe("B · سرمایه محبوس");
    expect(classify(80, 80, 50)?.type).toBe("C · موفقیت شکننده");
    expect(classify(80, 80, 80)?.type).toBe("D · محله مولد");
    expect(classify(80, 65, 80)?.type).toBe("E · مشکل محدود در یک حلقه");
  });
  it("maps every one of the 27 combinations to a distinct type", () => {
    const labels = new Set<string>();
    for (const k of [50, 65, 80])
      for (const t of [50, 65, 80])
        for (const r of [50, 65, 80]) {
          const result = classify(k, t, r);
          expect(result).not.toBeNull();
          labels.add(result!.type);
          expect(result!.strategy.length).toBeGreaterThan(3);
        }
    expect(labels.size).toBe(27);
  });
  it("flags borderline values near a threshold", () => {
    expect(classify(61, 50, 50)?.borderline).toBe(true);
    expect(classify(80, 76, 50)?.borderline).toBe(true);
    expect(classify(80, 50, 50)?.borderline).toBe(false);
  });
  it("returns null when an axis is missing", () => {
    expect(classify(null, 50, 50)).toBeNull();
  });
});

describe("normalization basis", () => {
  it("uses percentile rank when a reference distribution exists", () => {
    const references = { E1: { source: "شهر", values: [1, 2, 3, 4, 5] } };
    expect(
      normalize(
        3,
        catalog.findIndex((item) => item.code === "E1"),
        {},
        references,
      ),
    ).toBe(60);
    expect(referenceBasis("E1", {}, references)).toEqual({
      mode: "percentile",
      label: "مبنای صدکی: شهر",
    });
  });
  it("falls back to document bounds when no reference exists", () => {
    const index = catalog.findIndex((item) => item.code === "E1");
    expect(normalize(1.5, index, {}, {})).toBe(75);
    expect(referenceBasis("E1", {}, {})).toEqual({
      mode: "minmax",
      label: "مبنای سند (کف و سقف شاخص)",
    });
    expect(
      referenceBasis("H1", {}, { H1: { source: "x", values: [1, 2, 3] } }).mode,
    ).toBe("minmax");
  });
});

describe("equity report", () => {
  it("reports group, place and time gaps with ratio and spread", () => {
    const cells = [
      cell("P3", 60, { group: "کم‌درآمد", place: "بخش جنوبی", time: "عصر" }),
      cell("P3", 90, { group: "پردرآمد", place: "بخش جنوبی", time: "عصر" }),
      cell("P3", 50, { group: "کل جمعیت", place: "شمال", time: "صبح" }),
      cell("P3", 80, { group: "کل جمعیت", place: "جنوب", time: "صبح" }),
      cell("P3", 60, { group: "کل جمعیت", place: "شمال", time: "عصر" }),
    ];
    const gaps = equityReport(cells);
    const group = gaps.find(
      (gap) => gap.dimension === "group" && gap.low.group === "کم‌درآمد",
    );
    expect(group?.gap).toBe(30);
    expect(group?.ratio).toBeCloseTo(66.7, 1);
    expect(group?.verdict).toBe("خوب اما نابرابر");
    expect(
      gaps.some((gap) => gap.dimension === "place" && gap.low.place === "شمال"),
    ).toBe(true);
    expect(gaps.some((gap) => gap.dimension === "time")).toBe(true);
    expect(gaps[0].gap).toBeGreaterThanOrEqual(gaps.at(-1)!.gap);
  });
  it("returns no gap when fewer than two peers exist", () => {
    expect(
      equityReport([
        cell("P3", 50, { group: "سالمندان", place: "بخش جنوبی", time: "عصر" }),
      ]),
    ).toEqual([]);
  });
});

describe("bottleneck selection", () => {
  it("keeps the largest drop as weak and reports the lowest cell separately", () => {
    const candidates: BottleneckCell[] = [
      { ...cell("P3", 59), drop: 30 },
      {
        ...cell("P3", 38, {
          group: "سالمندان",
          place: "بخش جنوبی",
          time: "عصر",
        }),
        drop: null,
      },
      { ...cell("C4", 70), drop: 5 },
    ];
    const result = selectBottleneck(candidates);
    expect(result.weak?.score).toBe(59);
    expect(result.weak?.drop).toBe(30);
    expect(result.lowest?.score).toBe(38);
    expect(result.insufficient).toHaveLength(1);
  });
  it("falls back to the lowest cell when no drop is known", () => {
    const result = selectBottleneck([{ ...cell("P3", 38), drop: null }]);
    expect(result.weak?.score).toBe(38);
  });
});

describe("survey connection", () => {
  it("maps trust and belonging answers to perceptual indicators", () => {
    const values = answers(2);
    values[11] = 5;
    values[10] = 4;
    const rows = surveyObservations([survey(values)]);
    expect(rows.find((item) => item.code === "S1")?.value).toBe(5);
    expect(rows.find((item) => item.code === "S2")?.value).toBe(4);
    expect(
      rows.every(
        (item) => item.stream === 3 && item.method === "پیمایش ادراکی",
      ),
    ).toBe(true);
  });
  it("feeds survey indicators into the profile when objective data is absent", () => {
    const round = {
      ...emptyRound("2026-01-15"),
      surveys: [survey(answers(5)), survey(answers(5))],
    };
    const result = analyze(round, {});
    const index = catalog.findIndex((item) => item.code === "S1");
    expect(result.scores[index]).toBe(100);
  });
  it("lists triggered follow-up questions and their competing hypotheses", () => {
    const triggers = surveyTriggers([survey(answers(1))]);
    expect(triggers.map((trigger) => trigger.question)).toEqual([
      3, 7, 8, 9, 14,
    ]);
    expect(triggers.find((trigger) => trigger.question === 8)?.layer).toBe(2);
    expect(
      triggers.find((trigger) => trigger.question === 8)?.hypotheses,
    ).toHaveLength(3);
    expect(triggers.every((trigger) => trigger.count === 1)).toBe(true);
  });
  it("exposes the 15-item profile", () => {
    expect(surveyScores([survey(answers(3))]).layers).toEqual([
      50, 50, 50, 50, 50,
    ]);
  });
});

describe("field audit", () => {
  it("averages assessors and reports agreement", () => {
    const rows = [
      {
        ...mainScope,
        code: "P3",
        assessor: "ارزیاب ۱",
        score: 60,
        criteria: { کیفیت: 60, نگهداری: 50, حضورپذیری: 70 },
      },
      {
        ...mainScope,
        code: "P3",
        assessor: "ارزیاب ۲",
        score: 80,
        criteria: { کیفیت: 80, نگهداری: 70, حضورپذیری: 90 },
      },
    ];
    expect(auditAgreement([60, 80])).toEqual({
      mean: 70,
      range: 20,
      label: "توافق متوسط",
    });
    const summary = auditSummary(rows);
    expect(summary[0]).toMatchObject({
      mean: 70,
      count: 2,
      label: "توافق متوسط",
    });
    const observations = auditObservations(rows);
    expect(observations[0]).toMatchObject({
      code: "P3",
      value: 70,
      stream: 2,
      estimate: false,
    });
    expect(observations[0].confidence).toBe(0.75);
    expect(observations[0].source).toContain("۲ ارزیاب");
  });
  it("feeds the audit result into the indicator score", () => {
    const round = {
      ...emptyRound("2026-01-15"),
      assessments: [
        { ...mainScope, code: "P3", assessor: "ارزیاب", score: 80 },
      ],
    };
    const index = catalog.findIndex((item) => item.code === "P3");
    expect(analyze(round, {}).scores[index]).toBe(80);
  });
});

describe("evidence level", () => {
  it("needs two supporting streams for convergent evidence", () => {
    expect(evidenceLevel({}, "x:")).toBe("فرضیه اولیه");
    expect(evidenceLevel({ "x:0": "شاهد", "x:1": "شاهد" }, "x:")).toBe(
      "شواهد همگرا طبق ثبت تیم",
    );
    expect(evidenceLevel({ "x:0": "شاهد", "x:contra": "مخالف" }, "x:")).toBe(
      "شواهد متناقض؛ نیازمند بازبینی",
    );
  });
  it("needs a test and valid before/after dates for tested evidence", () => {
    const base = { "x:0": "شاهد", "x:2": "شاهد", "x:test": "نتیجه آزمون" };
    expect(
      evidenceLevel(
        { ...base, "x:base": "2026-01-15", "x:after": "2026-04-15" },
        "x:",
      ),
    ).toBe("آزمون‌شده؛ نه لزوماً تأییدشده");
    expect(
      evidenceLevel(
        { ...base, "x:base": "2026-04-15", "x:after": "2026-01-15" },
        "x:",
      ),
    ).toBe("شواهد همگرا طبق ثبت تیم");
    expect(
      evidenceLevel(
        { ...base, "x:base": "نامعتبر", "x:after": "2026-04-15" },
        "x:",
      ),
    ).toBe("شواهد همگرا طبق ثبت تیم");
    expect(
      evidenceLevel(
        { ...base, "x:0": "", "x:base": "2026-01-15", "x:after": "2026-04-15" },
        "x:",
      ),
    ).toBe("فرضیه اولیه");
  });
});

describe("prescription patterns", () => {
  const profile = {
    type: "—",
    axis: [70, 70, 70],
    layers: [70, 70, 70, 70, 70],
    gaps: [0, 0, 0, 0],
    count: 40,
  };
  it("covers the four patterns that were missing", () => {
    const trapped = recommendations(
      { ...profile, type: "B · سرمایه محبوس", axis: [80, 50, 50] },
      [],
    );
    expect(trapped.some((item) => item.id === "trapped")).toBe(true);
    const fragile = recommendations(
      { ...profile, type: "C · موفقیت شکننده", axis: [80, 80, 50] },
      [],
    );
    expect(fragile.some((item) => item.id === "fragile")).toBe(true);
    const unequal = recommendations(profile, [
      {
        verdict: "خوب اما نابرابر",
        gap: 31,
        dimension: "group",
        low: { group: "سالمندان" },
        high: { group: "بزرگسالان" },
      } as never,
    ]);
    expect(unequal.find((item) => item.id === "equity")?.reason).toContain(
      "سالمندان",
    );
    const rules = recommendations(profile, [], {
      created: "10",
      solved: "6",
      last: "2",
    });
    expect(rules.some((item) => item.id === "rules")).toBe(true);
  });
  it("derives layer prescriptions from positive gaps", () => {
    const result = recommendations({
      ...profile,
      layers: [50, 70, 70, 70, 70],
      gaps: [0, 20, 0, 10],
      type: "A · کمبود پایه",
    });
    expect(result.some((item) => item.id === "capacity")).toBe(true);
    expect(result.some((item) => item.id === "gap-1")).toBe(true);
    expect(result.some((item) => item.id === "gap-3")).toBe(true);
  });
  it("recommends maintenance only when every layer is high", () => {
    const high = { ...profile, layers: [80, 80, 80, 80, 80] };
    expect(recommendations(high).map((item) => item.id)).toEqual(["maintain"]);
  });
});

describe("learning gate and safeguards", () => {
  const values = (list: (string | undefined)[]) =>
    Object.fromEntries(list.map((value, index) => [`0-${index}`, value ?? ""]));
  it("does not lock the gate when abilities are missing", () => {
    expect(
      gate(values(["30", undefined, undefined, undefined, undefined]), 0),
    ).toBe("ناقص");
    expect(gate({}, 0)).toBe("ناقص");
  });
  it("applies the gate rule only with all five abilities", () => {
    expect(gate(values(["30", "30", "50", "50", "50"]), 0)).toBe("اختلال چرخه");
    expect(gate(values(["30", "50", "50", "50", "50"]), 0)).toBe("قفل یادگیری");
    expect(gate(values(["50", "50", "50", "50", "50"]), 0)).toBe("هشدار");
    expect(gate(values(["70", "70", "70", "70", "70"]), 0)).toBe("بدون هشدار");
  });
  it("computes SI, GI, IRI, D and D change", () => {
    const metrics = safeguardMetrics({
      stayed: "80",
      total: "100",
      women: "30",
      men: "60",
      internal: "6",
      solved: "10",
      created: "16",
      last: "1",
      speed: "30",
      environment: "50",
    });
    expect(metrics.si).toBe(80);
    expect(metrics.gi).toBe(50);
    expect(metrics.iri).toBe(60);
    expect(metrics.d).toBe(6);
    expect(metrics.change).toBe(5);
    expect(metrics.behind).toBe(true);
    expect(safeguardText(metrics)).toContain("انباشت مسائل");
    expect(safeguardText(metrics)).toContain("یادگیری از محیط عقب است");
    expect(safeguardMetrics({}).d).toBeNull();
  });
});

describe("plan evaluation", () => {
  const plan = {
    code: "H1",
    baseDate: "2026-01-15",
    afterDate: "2026-03-15",
    baseline: "40",
    target: "55",
    after: "50",
    observed: "yes",
    damage: "no",
    displacement: "no",
    transfer: "no",
    harm: "no",
    review: "yes",
    owner: "تیم",
    output: "کلاس",
    effect: "مهارت",
    result: "سطح تحصیلات",
    deadline: "2026-05-01",
    risk: "کم",
    resources: "محلی",
    rule: "تصمیم شورا",
    mechanism: "آموزش",
    scope: "کل محله",
    problem: "سطح تحصیلات",
    شدت: "60",
    "جمعیت متأثر": "60",
    "قدرت اهرمی": "60",
    "امکان اجرا": "60",
    عدالت: "60",
  };
  const study = {
    ...example,
    rounds: [
      { ...emptyRound("2026-01-15"), rows: [row("H1", 40), row("S1", 3)] },
      { ...emptyRound("2026-03-15"), rows: [row("H1", 55), row("S1", 3.5)] },
    ],
  };
  it("compares the indicator across two real rounds with the overall trend", () => {
    const result = evaluatePlan(study as never, plan);
    expect(result?.baseline).toBe(40);
    expect(result?.after).toBe(55);
    expect(result?.change).toBe(15);
    expect(result?.controlChange).toBe(15);
    expect(result?.net).toBe(0);
    expect(result?.verdict).toBe("توقف و بازبینی");
  });
  it("uses the net change against the neighbourhood trend", () => {
    const improved = {
      ...study,
      rounds: [
        {
          ...emptyRound("2026-01-15"),
          rows: [
            row("H1", 40, { group: "کم‌درآمد", place: "جنوب" }),
            row("H1", 40),
          ],
        },
        {
          ...emptyRound("2026-03-15"),
          rows: [
            row("H1", 58, { group: "کم‌درآمد", place: "جنوب" }),
            row("H1", 45),
          ],
        },
      ],
    };
    const result = evaluatePlan(improved as never, {
      ...plan,
      group: "کم‌درآمد",
      place: "جنوب",
    });
    expect(result?.net).toBe(13);
    expect(result?.verdict).toBe("بررسی برای توسعه");
  });
  it("returns null without a linked indicator and two dates", () => {
    expect(evaluatePlan(study as never, {})).toBeNull();
    expect(evaluatePlan(study as never, { ...plan, code: "ZZ" })).toBeNull();
    expect(
      evaluatePlan(study as never, { ...plan, afterDate: "2026-01-15" }),
    ).toBeNull();
  });
  it("lets safety filters override a positive evaluation", () => {
    const result = evaluatePlan(study as never, plan);
    expect(decidePlan(plan, result)).toBe("توقف و بازبینی");
    expect(decidePlan({ ...plan, harm: "yes" }, null)).toBe("توقف و بازبینی");
    const good = { ...plan, code: "H1", after: "60", observed: "yes" };
    expect(decidePlan(good, { ...result!, verdict: "بررسی برای توسعه" })).toBe(
      "بررسی برای توسعه",
    );
  });
});

describe("validity and sensitivity", () => {
  it("reports measured vs estimated share and coverage", () => {
    const round = {
      ...emptyRound("2026-01-15"),
      rows: [row("H1", 40), row("N3", 20, { estimate: true, stream: 0 })],
    };
    const report = validity(round);
    expect(report).toMatchObject({
      total: 2,
      real: 1,
      estimated: 1,
      percentReal: 50,
    });
    expect(report.missing).toHaveLength(38);
    expect(report.caveats.some((text) => text.includes("برآوردی"))).toBe(true);
    expect(validity(emptyRound("2026-01-15")).percentReal).toBeNull();
  });
  it("recomputes axes without estimates and with wider bounds", () => {
    const rows = sensitivity(example, example.rounds.length - 1);
    const base = analyze(example.rounds.at(-1)!, {}).axis;
    expect(rows).toHaveLength(3);
    rows.forEach((entry, axis) => {
      expect(entry.base).toBeCloseTo(base[axis]!, 5);
      expect(entry.withoutEstimate).toBeCloseTo(base[axis]!, 5);
      expect(entry.maxChange).not.toBeNull();
    });
    expect(rows[0].widened).not.toBe(base[0]);
  });
});

describe("CSV import", () => {
  const csv = [
    "code,group,place,time,value,source,stream,estimate,method,observedAt,confidence,license,referenceId",
    'H1,کل جمعیت,کل محله,کل دوره,42,"سرشماری ۱۴۰۵",0,false,ثبتی,2026-03-15,0.9,CC,ref-1',
    'S1,زنان,شمال,عصر,۴,پیمایش,3,true,پیمایش ادراکی,,,,"',
    "ZZ,کل جمعیت,کل محله,کل دوره,10,test,0,false,,,",
    "N3,کل جمعیت,کل محله,کل دوره,999,test,0,false,,,",
    "P3,کل جمعیت,کل محله,کل دوره,abc,test,0,false,,,",
  ].join("\n");
  it("parses quoted CSV and maps Persian headers", () => {
    const parsed = parseCsv(csv);
    expect(parsed.headers[0]).toBe("code");
    expect(parsed.rows[0].source).toBe("سرشماری ۱۴۰۵");
  });
  it("accepts valid rows and rejects invalid lines with line numbers", () => {
    const result = mapImport(csv);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      code: "H1",
      value: 42,
      method: "ثبتی",
      observedAt: "2026-03-15",
      confidence: 0.9,
      license: "CC",
      referenceId: "ref-1",
    });
    expect(result.rows[1]).toMatchObject({
      code: "S1",
      value: 4,
      stream: 3,
      estimate: true,
    });
    expect(result.errors.map((error) => error.line)).toEqual([4, 5, 6]);
  });
  it("replaces the same scope cell and keeps other rows", () => {
    const round = {
      ...emptyRound("2026-01-15"),
      rows: [row("H1", 30), row("S1", 3)],
    };
    const imported = mapImport(
      "code,group,place,time,value,source,stream,estimate\nH1,کل جمعیت,کل محله,کل دوره,55,file,0,false\n",
    ).rows;
    const next = applyImport(round, imported);
    expect(next.rows.find((item) => item.code === "H1")?.value).toBe(55);
    expect(next.rows.find((item) => item.code === "S1")?.value).toBe(3);
    expect(next.rows.filter((item) => item.code === "H1")).toHaveLength(1);
  });
});
