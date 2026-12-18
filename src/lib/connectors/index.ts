import type { Place, Round } from "../model";

export type ConnectorResult = {
  rows: Round["rows"];
  points: Round["points"];
  meta: { source: string; license: string; updatedAt: string; caveat: string };
};

// Shared contract for every data source. A connector returns measured values,
// estimates with provenance, or an explicit failure; it never returns zero as
// a substitute for missing data.
export type Connector = {
  id: string;
  indicators: string[];
  kind: "auto" | "file" | "survey" | "audit";
  fetch(place: Place, signal?: AbortSignal): Promise<ConnectorResult>;
  provenance: {
    source: string;
    license: string;
    updatedAt: string;
    caveat: string;
  };
};

// Registry of available data paths for the 40 indicators. P2, N2, N3 and the
// population-based P4, P5, N1, R1-R3 are collected automatically; the rest are
// fed by file import, survey or audit.
export const registry: {
  id: string;
  indicators: string[];
  kind: Connector["kind"];
  source: string;
  caveat: string;
}[] = [
  {
    id: "openfreemap",
    indicators: ["P2", "N2"],
    kind: "auto",
    source: "© OpenStreetMap / OpenFreeMap",
    caveat:
      "پیوستگی تقریبی رأس مشترک و نمونه‌برداری پوشش سبز ثبت‌شده؛ برآوردی است.",
  },
  {
    id: "open-meteo",
    indicators: ["N3"],
    kind: "auto",
    source: "Open-Meteo / CAMS",
    caveat: "PM2.5 مدل منطقه‌ای است، نه ایستگاه محلی؛ برآوردی است.",
  },
  {
    id: "worldpop-osrm",
    indicators: ["P4", "P5", "N1", "R1", "R3"],
    kind: "auto",
    source: "WorldPop / OSRM",
    caveat:
      "برآورد جمعیتی و مسیریابی بر اساس داده WorldPop و OpenStreetMap؛ R2 (اشتغال واقعی) به‌صورت خودکار موجود نیست و از ورود فایل رسمی تأمین می‌شود. در صورت نبود داده ردیفی ثبت نمی‌شود.",
  },
  {
    id: "official-file",
    indicators: [
      "H1",
      "H2",
      "H3",
      "H4",
      "H5",
      "E1",
      "E2",
      "E3",
      "E4",
      "E5",
      "P1",
      "P4",
      "P5",
      "N1",
      "N2",
      "N4",
      "N5",
      "C1",
      "C4",
      "C5",
      "G1",
      "G2",
      "G4",
      "G5",
      "R1",
      "R2",
      "R3",
      "R4",
      "R5",
      "S3",
      "S4",
      "S5",
    ],
    kind: "file",
    source: "ورود فایل رسمی (CSV)",
    caveat: "کیفیت داده به منبع رسمی و نگاشت ستون‌ها وابسته است.",
  },
  {
    id: "survey",
    indicators: ["S1", "S2"],
    kind: "survey",
    source: "پیمایش ۱۵ گویه‌ای ساکنان",
    caveat: "ادراکی و مکمل است؛ جای داده عینی را نمی‌گیرد و با آن جمع نمی‌شود.",
  },
  {
    id: "audit",
    indicators: ["P3", "C2"],
    kind: "audit",
    source: "ممیزی میدانی با چک‌لیست و چند ارزیاب",
    caveat: "امتیاز مشاهده‌ای است؛ توافق ارزیاب‌ها باید گزارش شود.",
  },
];
