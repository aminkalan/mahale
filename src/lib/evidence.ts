import { streams } from "./catalog";
import type { Fields } from "./model";

function validDate(value?: string) {
  return Boolean(
    value &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) &&
    !Number.isNaN(Date.parse(value)),
  );
}

// Evidence level is computed from the recorded sources, dates and test fields.
// "Tested" needs two supporting streams and a valid before/after period.
export function evidenceLevel(record: Fields, key: string) {
  if (record[key + "contra"]?.trim()) return "شواهد متناقض؛ نیازمند بازبینی";
  const support = streams.filter((_, index) =>
    record[key + index]?.trim(),
  ).length;
  const tested = Boolean(record[key + "test"]?.trim());
  const dated =
    validDate(record[key + "base"]) &&
    validDate(record[key + "after"]) &&
    record[key + "after"]!.trim() >= record[key + "base"]!.trim();
  if (tested && dated && support >= 2) return "آزمون‌شده؛ نه لزوماً تأییدشده";
  return support >= 2 ? "شواهد همگرا طبق ثبت تیم" : "فرضیه اولیه";
}
