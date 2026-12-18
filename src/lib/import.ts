import { catalog } from "./catalog";
import {
  observationSchema,
  sameRow,
  type Observation,
  type Round,
} from "./model";

const aliases: Record<string, string> = {
  code: "code",
  کد: "code",
  شاخص: "code",
  group: "group",
  گروه: "group",
  "گروه اجتماعی": "group",
  place: "place",
  مکان: "place",
  زیرمکان: "place",
  محدوده: "place",
  time: "time",
  زمان: "time",
  "بازه زمانی": "time",
  value: "value",
  مقدار: "value",
  "مقدار خام": "value",
  source: "source",
  منبع: "source",
  stream: "stream",
  جریان: "stream",
  "جریان شواهد": "stream",
  estimate: "estimate",
  برآوردی: "estimate",
  برآورد: "estimate",
  method: "method",
  روش: "method",
  observedat: "observedAt",
  تاریخ: "observedAt",
  "تاریخ برداشت": "observedAt",
  confidence: "confidence",
  اطمینان: "confidence",
  "سطح اطمینان": "confidence",
  license: "license",
  مجوز: "license",
  referenceid: "referenceId",
  شناسه: "referenceId",
  "شناسه مرجع": "referenceId",
};

export const importTemplate =
  "code,group,place,time,value,source,stream,estimate,method,observedAt,confidence,license,referenceId\nH1,کل جمعیت,کل محله,کل دوره,42,سرشماری ۱۴۰۵,0,false,ثبتی,2026-03-15,,,\n";

export function parseCsv(text: string) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const split = (line: string) => {
    const cells: string[] = [];
    let current = "",
      quoted = false;
    for (let index = 0; index < line.length; index++) {
      const char = line[index];
      if (quoted) {
        if (char === '"') {
          if (line[index + 1] === '"') {
            current += '"';
            index++;
          } else quoted = false;
        } else current += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") {
        cells.push(current);
        current = "";
      } else current += char;
    }
    cells.push(current);
    return cells.map((cell) => cell.trim());
  };
  const headers = (lines[0] ? split(lines[0]) : []).map(
    (header) => aliases[header.toLowerCase()] ?? header,
  );
  const rows = lines
    .slice(1)
    .map((line) =>
      Object.fromEntries(
        split(line).map((value, index) => [
          headers[index] ?? `column${index}`,
          value,
        ]),
      ),
    );
  return { headers, rows };
}

const persianDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
const truthy = new Set(["1", "true", "yes", "بله", "آری", "درست"]);

// File import is the main path for official indicators that have no open
// machine-readable source. Each row is validated with the same schema as a
// manual observation; invalid rows are rejected with their line number.
export function mapImport(text: string) {
  const { rows } = parseCsv(text);
  const observations: Observation[] = [];
  const errors: { line: number; message: string }[] = [];
  rows.forEach((raw, index) => {
    const line = index + 2;
    const code = (raw.code ?? "").trim().toUpperCase();
    const item = catalog.find((entry) => entry.code === code);
    if (!item) {
      errors.push({ line, message: `کد شاخص نامعتبر: ${raw.code || "خالی"}` });
      return;
    }
    const toNumber = (value?: string) =>
      value?.trim()
        ? Number(persianDigits(value).replace(/[٬,]/g, ""))
        : undefined;
    const candidate = {
      code,
      group: raw.group?.trim(),
      place: raw.place?.trim(),
      time: raw.time?.trim(),
      value: toNumber(raw.value),
      source: raw.source?.trim() || "ورود فایل رسمی",
      stream: raw.stream?.trim() ? toNumber(raw.stream) : item.defaultStream,
      estimate: truthy.has((raw.estimate ?? "").trim().toLowerCase()),
      method: raw.method?.trim() || undefined,
      observedAt: raw.observedAt?.trim() || undefined,
      validUntil: undefined,
      confidence: toNumber(raw.confidence),
      license: raw.license?.trim() || undefined,
      referenceId: raw.referenceId?.trim() || undefined,
    };
    const parsed = observationSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({
        line,
        message: `${code}: ${parsed.error.issues[0]?.message ?? "مقادیر نامعتبر"}`,
      });
      return;
    }
    observations.push(parsed.data);
  });
  return { rows: observations, errors };
}

export function applyImport(round: Round, rows: Observation[]): Round {
  const kept = round.rows.filter(
    (row) => !rows.some((entry) => sameRow(row, entry)),
  );
  return { ...round, rows: [...kept, ...rows] };
}
