import { useState } from "react";
import { BookOpen, ChevronLeft, Plus, Printer, Target } from "lucide-react";
import {
  axes,
  capitals,
  catalog,
  hypotheses,
  levers,
  prescriptions,
  stages,
  streams,
} from "../lib/catalog";
import {
  band,
  bandColor,
  dateLabel,
  decision,
  fa,
  priority,
  priorityFields,
  surveyScores,
  today,
  type Fields,
  type Study,
} from "../lib/model";
import { recommendations } from "../lib/prescriptions";
import { gate, safeguardMetrics, safeguardText } from "../lib/learning";
import { evaluatePlan, decidePlan } from "../lib/evaluation";
import { evidenceLevel } from "../lib/evidence";
import { sensitivity, validity } from "../lib/validity";
import { fieldsOf, Modal, type EditorProps } from "./Inputs";
import type { Report, ViewProps } from "./Overview";

const planFields: Record<string, string> = {
  problem: "مسئله، سرمایه و گلوگاه",
  scope: "مکان، گروه و زمان هدف",
  mechanism: "فرضیه و مسیر اثر",
  owner: "مسئول اجرا و نگهداری",
  resources: "همکاران، منابع و اختیار",
  deadline: "موعد ارزیابی",
  output: "خروجی قابل شمارش",
  result: "شاخص پیامد و واحد",
  effect: "اثر بلندمدت مورد انتظار",
  risk: "خطر ناخواسته و شاخص توقف",
  rule: "قاعده توسعه، اصلاح یا توقف",
  review: "نتیجه بررسی اجتماعی، اقتصادی و هشت سرمایه",
  observed: "نتیجه مشاهده‌شده و عوارض",
  lesson: "درس و قاعده بعدی",
};
const safety: Record<string, string> = {
  damage: "آسیب به دو یا چند سرمایه؟",
  displacement: "کاهش استطاعت یا جابه‌جایی اجباری؟",
  transfer: "انتقال مشکل به محل دیگر؟",
  harm: "عارضه منفی در آزمون؟",
};
const abilities = ["حسگری", "تفسیر", "بازخورد", "انطباق", "حافظه"];
const protection: Record<string, string> = {
  stayed: "خانوار هدف باقی‌مانده",
  total: "کل خانوار هدف",
  women: "تعداد زنان و دختران حاضر",
  men: "تعداد مردان حاضر",
  internal: "مسائل حل‌شده با اتکای محلی",
  solved: "کل مسائل حل‌شده",
  created: "مسائل جدید",
  last: "ناترازی دوره قبل",
  speed: "سرعت یادگیری",
  environment: "سرعت تغییر محیط",
};
const fields = (
  labels: Record<string, string>,
  values: Fields,
  numeric = false,
) =>
  Object.entries(labels).map(([key, label]) => (
    <label key={key}>
      {label}
      <input
        type={numeric ? "number" : key === "deadline" ? "date" : "text"}
        name={key}
        step={numeric ? "any" : undefined}
        min={numeric && key !== "last" ? 0 : undefined}
        maxLength={500}
        defaultValue={values[key]}
      />
    </label>
  ));
function address(report: Report) {
  const cell = report.weak;
  return cell
    ? `${capitals[catalog[cell.index].capital]} · ${report.transition} · ${cell.place} · ${cell.group} · ${cell.time} · ${cell.code} (${fa(cell.score, 1)})`
    : "برای تعیین گلوگاه، حلقه‌ها و مشاهدات تفکیکی را کامل کنید.";
}
function ranked(study: Study) {
  return study.plans
    .map((plan, index) => ({ plan, index, score: priority(plan) }))
    .sort((first, last) => (last.score ?? -1) - (first.score ?? -1));
}

export function Diagnosis({
  report,
  study,
  period,
  sample,
  save,
  busy,
  create,
  go,
}: EditorProps) {
  const [editing, edit] = useState(-1);
  const [testing, test] = useState(-1);
  const step = report.bottleneck;
  const issues = hypotheses[step] ?? [];
  const recommended = recommendations(report, report.equity, study.learning);
  const key = `${study.rounds[period].date}:${step}:${testing}:`;
  const initial: Fields = study.plans[editing] ?? {
    problem: address(report),
    scope: report.weak
      ? [report.weak.group, report.weak.place, report.weak.time].join(" · ")
      : "",
    period: study.rounds[period].date,
  };
  const supports = Object.fromEntries(
    Object.entries(study.evidence)
      .filter(([field]) => field.startsWith(key))
      .map(([field, value]) => [field.slice(key.length), value]),
  );
  return (
    <>
      <section className="panel block">
        <h2>
          <Target /> گلوگاه و عدالت
        </h2>
        <p>
          {report.type} · سرمایه کلی K: {fa(report.stock, 1)} ·{" "}
          {report.count < 40
            ? "پوشش ناقص؛ تشخیص قابل اتکا نیست."
            : "تشخیص اولیه؛ راستی‌آزمایی رفتاری و ادراکی لازم است."}
        </p>
        <div className="chain">
          {report.gaps.map((gap, index) => (
            <div key={index}>
              {stages[index]} به {stages[index + 1]}
              <strong>{fa(gap, 1)}</strong>
            </div>
          ))}
        </div>
        <p className="note">{address(report)}</p>
        {report.equity.length ? (
          report.equity.map((gap, index) => (
            <p key={index}>
              {catalog[gap.low.index].name} · {gap.low[gap.dimension]} (
              {fa(gap.low.score)}) در برابر {gap.high[gap.dimension]} (
              {fa(gap.high.score)}) · شکاف {fa(gap.gap, 1)} · نسبت{" "}
              {fa(gap.ratio, 2)} · پراکندگی {fa(gap.cv, 1)} ·{" "}
              {gap.verdict ?? ""} · {gap.low.time}
            </p>
          ))
        ) : (
          <p>
            برای برآورد عدالت، حداقل دو گروه یا دو زیرمکان هم‌زمان و قابل مقایسه
            را برای یک شاخص ثبت کنید.
          </p>
        )}
        <button className="text-button" onClick={() => go(1)}>
          بررسی شواهد <ChevronLeft />
        </button>
      </section>
      <section className="panel block">
        <h2>فرضیه‌های رقیب و نقشه اهرم‌ها</h2>
        <p>
          علت را قطعی فرض نکنید. برای هر سازوکار، شواهد هم‌جهت، شواهد مخالف و
          نقش عوامل بیرونی را جداگانه ثبت کنید.
        </p>
        {issues.map((issue, index) => (
          <button key={issue} className="result" onClick={() => test(index)}>
            {issue}
            <small>
              {evidenceLevel(
                study.evidence,
                `${study.rounds[period].date}:${step}:${index}:`,
              )}
            </small>
            <ChevronLeft />
          </button>
        ))}
        {step >= 0 && (
          <p className="note">خانواده اقدام پیشنهادی: {prescriptions[step]}</p>
        )}
        {recommended.map((item, index) => (
          <p key={index} className="note">
            {item.title} · {item.reason}
          </p>
        ))}
        <details>
          <summary>اهرم‌های هشت سرمایه</summary>
          {levers.map((lever, index) => (
            <p key={lever}>
              {capitals[index]}: {lever}
            </p>
          ))}
        </details>
      </section>
      <section className="panel block">
        <div className="panel-heading">
          <h2>سبد مداخله و ماتریس اولویت</h2>
          <button
            className="primary"
            onClick={() => (sample ? create() : edit(study.plans.length))}
          >
            <Plus /> اقدام جدید
          </button>
        </div>
        <p>
          اولویت، میانگین پنج معیار هم‌وزن است. امتیاز بیشتر به معنی تأیید اجرا
          نیست. فیلترهای عدم مداخله مقدم‌اند.
        </p>
        {ranked(study).map(({ plan, index, score }) => {
          const evaluation = evaluatePlan(study, plan);
          const verdict = decidePlan(plan, evaluation);
          return (
            <button key={index} className="result" onClick={() => edit(index)}>
              <b>{plan.title}</b>
              {fa(score, 1)} · {verdict}
              <ChevronLeft />
            </button>
          );
        })}
      </section>
      {testing >= 0 && (
        <Modal title={issues[testing]} close={() => test(-1)}>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const record = { ...study.evidence };
              for (const [field, value] of Object.entries(
                fieldsOf(event.currentTarget),
              ))
                record[key + field] = value;
              if (await save({ ...study, evidence: record })) test(-1);
            }}
          >
            <fieldset disabled={sample || busy}>
              <label>
                اگر عامل تغییر کند، ابتدا کدام رفتار و سپس چه پیامدی تغییر
                می‌کند؟
                <textarea
                  name="mechanism"
                  maxLength={500}
                  defaultValue={supports.mechanism}
                />
              </label>
              <div className="form-grid">
                {fields(
                  {
                    ...Object.fromEntries(
                      streams.map((name, index) => [
                        index,
                        `شاهد مؤید ${name} و منبع`,
                      ]),
                    ),
                    contra: "شواهد مخالف",
                    external: "زمینه بیرونی",
                    base: "خط پایه و زمان",
                    after: "سنجش مجدد و زمان",
                    test: "مداخله و نتیجه آزمون",
                  },
                  supports,
                )}
              </div>
              <button className="primary">ثبت شواهد فرضیه</button>
            </fieldset>
          </form>
        </Modal>
      )}
      {editing >= 0 && (
        <Modal title="شناسنامه اقدام" close={() => edit(-1)} large>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const plans = study.plans.slice();
              plans[editing] = { ...initial, ...fieldsOf(event.currentTarget) };
              if (await save({ ...study, plans })) edit(-1);
            }}
          >
            <label>
              عنوان اقدام
              <input
                required
                maxLength={150}
                name="title"
                defaultValue={initial.title}
              />
            </label>
            <div className="form-grid">
              <label>
                خانواده اقدام
                <select name="family" defaultValue={initial.family}>
                  {[
                    "کالبدی",
                    "اجتماعی",
                    "اقتصادی",
                    "نهادی",
                    "محیطی",
                    "فرهنگی",
                    "انسانی",
                    "شبکه‌ای",
                  ].map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
              </label>
              {fields(planFields, initial)}
            </div>
            <h3>سنجش قبل و بعد، با یک واحد یکسان</h3>
            <div className="form-grid three">
              {fields(
                { baseline: "خط پایه", target: "هدف", after: "پس از مداخله" },
                initial,
                true,
              )}
            </div>
            <h3>ماتریس اولویت · هر معیار از صفر تا صد</h3>
            <div className="form-grid three">
              {priorityFields.map((label) => (
                <label key={label}>
                  {label}
                  <input
                    type="number"
                    name={label}
                    min={0}
                    max={100}
                    defaultValue={initial[label]}
                  />
                </label>
              ))}
            </div>
            <h3>فیلترهای حفاظتی</h3>
            <div className="form-grid">
              {Object.entries(safety).map(([field, label]) => (
                <label key={field}>
                  {label}
                  <select name={field} defaultValue={initial[field]}>
                    <option value="">بررسی نشده</option>
                    <option value="yes">بله</option>
                    <option value="no">خیر</option>
                  </select>
                </label>
              ))}
            </div>
            <button className="primary" disabled={busy}>
              ذخیره و ارزیابی اقدام
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Learning({ study, sample, busy, save, create }: EditorProps) {
  const current = study.learning;
  return (
    <>
      <form
        className="panel block"
        onSubmit={async (event) => {
          event.preventDefault();
          const learning = fieldsOf(event.currentTarget);
          await save({ ...study, learning });
        }}
      >
        <h2>
          <BookOpen /> چرخه یادگیری
        </h2>
        <p>
          هر قابلیت را بر اساس شواهد تیم از صفر تا صد امتیاز دهید. موارد نامعلوم
          را خالی بگذارید.
        </p>
        <fieldset disabled={sample || busy}>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {["سرمایه", ...abilities, "دروازه گلوگاه"].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {capitals.map((name, index) => (
                  <tr key={name}>
                    <td>{name}</td>
                    {abilities.map((label, part) => (
                      <td key={label}>
                        <input
                          aria-label={`${name} ${label}`}
                          name={`${index}-${part}`}
                          min={0}
                          max={100}
                          type="number"
                          defaultValue={current[`${index}-${part}`]}
                        />
                      </td>
                    ))}
                    <td>{gate(current, index)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>شاخص‌های حفاظتی و پویایی مسائل</h3>
          <p>
            از شمارش‌های هم‌دوره و سرعت‌های هم‌واحد استفاده کنید. نسبت حضور را
            همراه امنیت، سن و ساعات استفاده تفسیر کنید.
          </p>
          <div className="form-grid three">
            {fields(protection, current, true)}
          </div>
          <p className="note">{safeguardText(safeguardMetrics(current))}</p>
          <label>
            دوره، واحدها و منبع
            <input
              name="reference"
              required
              maxLength={500}
              defaultValue={current.reference}
            />
          </label>
          <button className="primary">ثبت و محاسبه شاخص‌ها</button>
        </fieldset>
        {sample && (
          <button className="primary" type="button" onClick={create}>
            ایجاد پرونده واقعی
          </button>
        )}
      </form>
      <section className="panel block">
        <h2>دفترچه یادگیری و قواعد تصمیم</h2>
        {study.journal.map((entry, index) => (
          <div key={index} className="row-text">
            <b>
              {entry.level} · {dateLabel(entry.date)} · {entry.response}
            </b>
            <p>{entry.text}</p>
          </div>
        ))}
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            if (
              await save({
                ...study,
                journal: [
                  ...study.journal,
                  { ...fieldsOf(form), date: today() },
                ],
              })
            )
              form.reset();
          }}
        >
          <fieldset disabled={sample || busy}>
            <div className="form-grid">
              <label>
                نوع یادگیری
                <select name="level">
                  <option>اصلاحی</option>
                  <option>تطبیقی</option>
                  <option>مولد</option>
                </select>
              </label>
              <label>
                پاسخ مدیریتی
                <select name="response">
                  <option>نگهداشت</option>
                  <option>اصلاح گلوگاه</option>
                  <option>بازطراحی ساختار تبدیل</option>
                  <option>تحول قواعد</option>
                </select>
              </label>
            </div>
            <label>
              مشاهده، اقدام و قاعده‌ای که باید حفظ یا اصلاح شود
              <textarea name="text" required maxLength={500} />
            </label>
            <button className="primary">ثبت در دفترچه</button>
          </fieldset>
        </form>
      </section>
    </>
  );
}

export function DecisionReport({
  study,
  period,
  sample,
  report,
  previous,
}: ViewProps & { previous?: Report }) {
  const round = study.rounds[period],
    step = report.bottleneck;
  const perceptions = surveyScores(round.surveys);
  const gap = report.equity[0];
  const validityReport = validity(round);
  const sensitivityReport = sensitivity(study, period);
  const recommended = recommendations(report, report.equity, study.learning);
  const delta = (value: number | null, before?: number | null) =>
    value == null || before == null
      ? "نامعلوم"
      : value === before
        ? "ثابت"
        : `${value > before ? "افزایش" : "کاهش"} ${fa(Math.abs(value - before), 1)}`;
  const estimates = round.rows.filter((row) => row.estimate).length;
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              sample,
              study,
              report,
              date: round.date,
              perceptions,
              definitions: catalog,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    link.download = `${sample ? "sample-" : ""}${study.location.name}-${round.date}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  return (
    <div className="report">
      <div className="actions">
        <button className="primary" onClick={() => window.print()}>
          <Printer />
          چاپ / ذخیره PDF
        </button>
        <button className="secondary" onClick={download}>
          دریافت داده و محاسبات JSON
        </button>
      </div>
      <h2>
        کارت تصمیم محله {study.location.name}، {study.location.city}
      </h2>
      <p>
        {dateLabel(round.date)} · {fa(report.count)} شاخص از ۴۰ ·{" "}
        {fa(estimates)} مشاهده برآوردی · {fa(round.surveys.length)} پاسخ ادراکی
      </p>
      <p className="note">
        {sample
          ? "نمونه آموزشی؛ غیرقابل استناد برای این محله."
          : report.count < 40
            ? "عدم کفایت شواهد برای حکم کامل."
            : "غربال اولیه؛ کالیبراسیون مستقل و ارزیابی شواهد لازم است."}{" "}
        {report.type}
      </p>
      {axes.map((name, index) => (
        <p key={name}>
          <b style={{ color: bandColor(report.axis[index]) }}>
            {name}: {fa(report.axis[index], 1)} · {band(report.axis[index])}
          </b>{" "}
          · روند: {delta(report.axis[index], previous?.axis[index])}
        </p>
      ))}
      <p className="note">
        کیفیت محقق‌شده {band(report.axis[0])}، توان تبدیل {band(report.axis[1])}
        ، بازتولید {band(report.axis[2])}.
      </p>
      <h3>هشت سرمایه و اهرم‌ها</h3>
      {capitals.map((name, index) => (
        <p key={name}>
          {name}: {fa(report.capital[index], 1)} (
          {delta(report.capital[index], previous?.capital[index])}) ·{" "}
          {levers[index]} · یادگیری: {gate(study.learning, index)}
        </p>
      ))}
      <h3>زنجیره، شکاف و عدالت</h3>
      {stages.map((name, index) => (
        <p key={name}>
          {name}: {fa(report.layers[index], 1)} · ادراکی:{" "}
          {fa(perceptions.layers[index], 1)}{" "}
          {index < 4 && ` · شکاف تا حلقه بعد: ${fa(report.gaps[index], 1)}`}
        </p>
      ))}
      <p>
        {gap
          ? `بیشترین شکاف مشاهده‌شده: ${fa(gap.gap, 1)} در ${gap.low.code} بین ${gap.low[gap.dimension]} و ${gap.high[gap.dimension]}`
          : "داده مقایسه‌ای برای عدالت کافی نیست."}
      </p>
      <p>گلوگاه اولیه: {address(report)}</p>
      {report.equity.map((item, index) => (
        <p key={index}>
          {catalog[item.low.index].name} · {item.low[item.dimension]} (
          {fa(item.low.score)}) در برابر {item.high[item.dimension]} (
          {fa(item.high.score)}) · شکاف {fa(item.gap, 1)} · نسبت{" "}
          {fa(item.ratio, 2)} · پراکندگی {fa(item.cv, 1)} · {item.verdict ?? ""}
        </p>
      ))}
      {recommended.map((item, index) => (
        <p key={index} className="note">
          {item.title} · {item.reason}
        </p>
      ))}
      <h3>نقشه علت و برنامه اقدام</h3>
      {hypotheses[step]?.map((name, index) => {
        const key = `${round.date}:${step}:${index}:`;
        return (
          <p key={name}>
            {name} · {evidenceLevel(study.evidence, key)} ·{" "}
            {study.evidence[key + "mechanism"]}
          </p>
        );
      })}
      <p>{prescriptions[step] ?? "ابتدا شواهد گلوگاه را تکمیل کنید."}</p>
      {ranked(study).map(({ plan, index, score }) => (
        <div key={index}>
          <h3>
            {plan.title} · {fa(score, 1)} · {decision(plan)}
          </h3>
          <p>
            {priorityFields
              .map((field) => `${field}: ${plan[field] || "—"}`)
              .join(" · ")}
          </p>
          <p>
            {Object.entries({
              ...planFields,
              baseline: "خط پایه",
              target: "هدف",
              after: "پس از اجرا",
            })
              .map(([key, label]) => `${label}: ${plan[key] || "—"}`)
              .join(" · ")}
          </p>
        </div>
      ))}
      {!study.plans.length && (
        <p>
          اقدامی ثبت نشده است. شناسنامه اقدام و پنج معیار اولویت را پیش از آزمون
          تکمیل کنید.
        </p>
      )}
      <h3>حفاظت و یادگیری</h3>
      <p>{safeguardText(safeguardMetrics(study.learning))}</p>
      <h3>اعتبار و حساسیت</h3>
      <p>
        اندازه‌گیری مستقیم {fa(validityReport.percentReal)}٪ · برآورد{" "}
        {fa(validityReport.estimated)} مشاهده · پوشش{" "}
        {fa(40 - validityReport.missing.length)} از ۴۰ · حساسیت محورها:{" "}
        {sensitivityReport.map((row) => fa(row.maxChange)).join("، ")}
      </p>
      {study.journal.map((entry, index) => (
        <p key={index}>
          {dateLabel(entry.date)} · {entry.response} · {entry.text}
        </p>
      ))}
      <h3>برنامه تکمیل شواهد</h3>
      <p>
        مشاهده رفتاری و پیمایش گروه‌های مختلف، کنترل منابع مستقل و سنجش مجدد پس
        از آزمون محدود ضروری است. امتیازهای ناقص سرمایه‌ها و حلقه‌ها فقط میانگین
        داده موجودند.
      </p>
      {catalog.map((item, index) => (
        <p key={item.code}>
          {item.code} · {item.name} · {fa(report.scores[index], 1)} ·{" "}
          {report.scores[index] === null
            ? `نیازمند ${item.source}`
            : [
                ...new Set(
                  round.rows
                    .filter((row) => row.code === item.code)
                    .map((row) => row.source),
                ),
              ].join("، ")}
        </p>
      ))}
    </div>
  );
}
