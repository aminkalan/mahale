import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ClipboardList,
  Database,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  all,
  area,
  capitals,
  catalog,
  follow,
  questions,
  roles,
  stages,
  streams,
} from "../lib/catalog";
import {
  bandColor,
  caseSchema,
  dateLabel,
  fa,
  mainScope,
  normalize,
  overall,
  sameRow,
  surveyScores,
  type Assessment,
  type Observation,
  type Place,
  type Round,
  type Study,
} from "../lib/model";
import { mapImport } from "../lib/import";
import { surveyTriggers } from "../lib/survey";
import { findPlace } from "../lib/requests";
import { StreetMap } from "./Map";
import type { ViewProps } from "./Overview";

export type EditorProps = ViewProps & {
  save: (content: Study) => Promise<boolean>;
  busy: boolean;
  create: () => void;
};
export function Modal({
  title,
  children,
  close,
  large = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  large?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={large ? "wide" : ""}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) close();
      }}
    >
      <div>
        <div className="panel-heading modal-top">
          <h2>{title}</h2>
          <button className="icon-btn" title="بستن" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  );
}
export function Create({
  submit,
  busy,
}: {
  submit: (place: Place) => void;
  busy: boolean;
}) {
  const [place, update] = useState<Place>({
    name: "",
    city: "",
    lat: 35.735,
    lon: 51.405,
    radius: 850,
  });
  const [query, search] = useState("");
  const [results, setResults] = useState<Awaited<ReturnType<typeof findPlace>>>(
    [],
  );
  const [finding, wait] = useState(false);
  const [message, notify] = useState("");
  async function lookup() {
    wait(true);
    notify("");
    setResults([]);
    try {
      const rows = await findPlace({ data: query });
      setResults(rows);
      if (!rows.length)
        notify("نتیجه‌ای پیدا نشد. نقطه را روی نقشه انتخاب کنید.");
    } catch {
      notify("جست‌وجو در دسترس نیست. مختصات یا نقطه روی نقشه را وارد کنید.");
    } finally {
      setTimeout(() => wait(false), 1000);
    }
  }
  return (
    <>
      <form
        className="search"
        onSubmit={(event) => {
          event.preventDefault();
          void lookup();
        }}
      >
        <input
          required
          minLength={2}
          maxLength={120}
          value={query}
          onChange={(event) => search(event.target.value)}
          placeholder="جست‌وجوی محله و شهر در OpenStreetMap"
        />
        <button className="secondary" disabled={finding}>
          <Search />
          {finding ? "در حال جست‌وجو" : "جست‌وجو"}
        </button>
      </form>
      {message && <p>{message}</p>}
      {results.map((row) => (
        <button
          className="result"
          key={row.display_name}
          onClick={() => {
            update({
              ...place,
              name: row.name || row.display_name.split("،")[0],
              city: row.display_name.split(/,|،/).slice(1, 2).join("").trim(),
              lat: row.lat,
              lon: row.lon,
            });
            setResults([]);
          }}
        >
          <MapPin />
          {row.display_name}
        </button>
      ))}
      <p>
        مرکز محدوده را روی نقشه انتخاب کنید. دایره، محدوده مطالعه است و الزاماً
        مرز رسمی محله نیست.
      </p>
      {Number.isFinite(place.lat) &&
        Number.isFinite(place.lon) &&
        place.radius >= 200 &&
        place.radius <= 1500 &&
        Math.abs(place.lat) <= 80 &&
        Math.abs(place.lon) <= 180 && (
          <StreetMap
            place={place}
            onPick={(lat, lon) => update({ ...place, lat, lon })}
          />
        )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (place.name.trim()) submit(place);
        }}
      >
        <div className="form-grid">
          {(["name", "city"] as const).map((key, index) => (
            <label key={key}>
              {index ? "شهر" : "نام محله"}
              <input
                required
                maxLength={90}
                pattern=".*\S.*"
                value={place[key]}
                onChange={(event) =>
                  update({ ...place, [key]: event.target.value })
                }
              />
            </label>
          ))}
        </div>
        <div className="form-grid three">
          {(["lat", "lon", "radius"] as const).map((key, index) => (
            <label key={key}>
              {["عرض جغرافیایی", "طول جغرافیایی", "شعاع (متر)"][index]}
              <input
                type="number"
                required
                step={index === 2 ? 1 : "any"}
                min={[-80, -180, 200][index]}
                max={[80, 180, 1500][index]}
                value={Number.isFinite(place[key]) ? place[key] : ""}
                onChange={(event) =>
                  update({ ...place, [key]: event.target.valueAsNumber })
                }
              />
            </label>
          ))}
        </div>
        <p>
          از نقشه عمومی و مدل هوای منطقه‌ای برای برآورد اولیه استفاده می‌شود.
          پرونده واقعی بدون داده نمونه ساخته می‌شود.
        </p>
        <button className="primary full" disabled={busy}>
          {busy
            ? "در حال دریافت و ثبت شواهد…"
            : "ایجاد پرونده و دریافت داده‌های آنلاین"}
        </button>
      </form>
    </>
  );
}
export function updateRound(study: Study, period: number, round: Round) {
  return {
    ...study,
    rounds: study.rounds.map((entry, index) =>
      index === period ? round : entry,
    ),
  };
}
function Scope({ row = mainScope }: { row?: typeof mainScope }) {
  return (
    <div className="form-grid three">
      {(["group", "place", "time"] as const).map((key, index) => (
        <label key={key}>
          {["گروه اجتماعی", "زیرمکان", "بازه زمانی"][index]}
          <input
            required
            maxLength={100}
            name={key}
            defaultValue={row[key]}
            list={key}
          />
          <datalist id={key}>
            {[
              [
                all,
                "زنان",
                "مردان",
                "سالمندان",
                "کودکان",
                "کم‌درآمد",
                "دارای معلولیت",
                "مستأجر",
                "خانوار تک‌نفره",
              ],
              [area, "شمال", "جنوب", "شرق", "غرب"],
              ["کل دوره", "صبح", "عصر", "شب"],
            ][index].map((label) => (
              <option key={label} value={label} />
            ))}
          </datalist>
        </label>
      ))}
    </div>
  );
}
export const fieldsOf = (form: HTMLFormElement) =>
  Object.fromEntries(
    Array.from(new FormData(form), ([key, value]) => [
      key,
      String(value).trim(),
    ]),
  );
export function Indicators(props: EditorProps) {
  const { report, study, period, sample, save, busy, create } = props;
  const round = study.rounds[period];
  const [category, setCategory] = useState(-1);
  const [filter, search] = useState("");
  const [missing, onlyMissing] = useState(false);
  const [active, edit] = useState(-1);
  const [record, select] = useState<Observation>();
  const [error, alert] = useState("");
  const [importMessage, setImportMessage] = useState("");
  async function submitAudit(form: HTMLFormElement) {
    const fields = fieldsOf(form);
    const criteriaLabels = ["کیفیت فضای عمومی", "تعامل اجتماعی", "امنیت ذهنی"];
    const criteria = Object.fromEntries(
      criteriaLabels
        .map((label, index) => [label, fields[`c${index}`]])
        .filter(([, value]) => value),
    );
    const assessment: Assessment = {
      group: all,
      place: area,
      time: "کل دوره",
      code: item.code,
      assessor: fields.assessor,
      score: +fields.score,
      criteria,
      observedAt: fields.observedAt || undefined,
      note: fields.note || undefined,
    };
    const next = updateRound(study, period, {
      ...round,
      assessments: [...(round.assessments ?? []), assessment],
    });
    if (await save(next)) form.reset();
  }
  async function importCsv(file: File) {
    setImportMessage("");
    const text = await file.text();
    const result = mapImport(text);
    if (result.errors.length)
      setImportMessage(
        result.errors
          .map((item) => `خط ${item.line}: ${item.message}`)
          .join("؛ "),
      );
    if (!result.rows.length) return;
    const merged = [...round.rows];
    for (const row of result.rows) {
      const existing = merged.findIndex((entry) => sameRow(entry, row));
      if (existing >= 0) merged[existing] = row;
      else merged.push(row);
    }
    const next = updateRound(study, period, { ...round, rows: merged });
    if (await save(next))
      setImportMessage(
        `${result.rows.length} رکورد وارد شد.${result.errors.length ? ` ${result.errors.length} خط رد شد.` : ""}`,
      );
  }
  const item = catalog[active];
  const entries = catalog
    .map((entry, index) => ({ ...entry, index }))
    .filter(
      (entry) =>
        (category === -1 || entry.capital === category) &&
        (!missing || report.scores[entry.index] === null) &&
        (entry.name + entry.code + entry.definition)
          .toLowerCase()
          .includes(filter.toLowerCase()),
    );
  const [low, high] = item
    ? (study.bounds[item.code] ?? [item.min, item.max])
    : [0, 100];
  async function submit(form: HTMLFormElement) {
    const fields = fieldsOf(form);
    const row: Observation = {
      code: item.code,
      group: fields.group,
      place: fields.place,
      time: fields.time,
      value: +fields.value,
      source: fields.source,
      stream: +fields.stream,
      estimate: fields.estimate === "yes",
      method: fields.method || undefined,
      observedAt: fields.observedAt || undefined,
      confidence: fields.confidence ? +fields.confidence : undefined,
    };
    if (round.rows.some((entry) => entry !== record && sameRow(entry, row)))
      return alert(
        "برای این گروه، مکان و زمان داده ثبت شده است. رکورد موجود را ویرایش کنید.",
      );
    const next = updateRound(study, period, {
      ...round,
      rows: [...round.rows.filter((entry) => entry !== record), row],
    });
    next.bounds = { ...study.bounds, [item.code]: [+fields.low, +fields.high] };
    if (!caseSchema.safeParse(next).success)
      return alert(
        "مقدار خام، مشخصات و حدود استانداردسازی را بررسی کنید. حد بالا باید بیشتر از حد پایین باشد.",
      );
    if (await save(next)) edit(-1);
  }
  return (
    <section className="panel block">
      <div className="panel-heading">
        <h2>
          <Database /> فهرست ۴۰ شاخص
        </h2>
        <b>{fa(report.count)} از ۴۰ ثبت شده</b>
        <label className="secondary">
          ورود CSV
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCsv(file);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {importMessage && <p className="note">{importMessage}</p>}
      <p>
        دوره {dateLabel(round.date)} · فقط مشاهدات کل جمعیت، کل محله و کل دوره
        در امتیاز اصلی وارد می‌شوند. داده‌های تفکیکی برای تحلیل عدالت‌اند.
      </p>
      <div className="filters">
        <input
          placeholder="جست‌وجوی نام یا کد شاخص…"
          value={filter}
          onChange={(event) => search(event.target.value)}
        />
        <select
          value={category}
          onChange={(event) => setCategory(+event.target.value)}
        >
          <option value={-1}>همه سرمایه‌ها</option>
          {capitals.map((name, index) => (
            <option value={index} key={name}>
              {name} · {fa(report.capital[index], 1)}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={missing}
            onChange={() => onlyMissing(!missing)}
          />
          فقط شاخص‌های ناقص
        </label>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "کد",
                "شاخص",
                "سرمایه",
                "نقش",
                "مقدار خام",
                "امتیاز",
                "ثبت و بررسی",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const row = round.rows.find(
                (value) => value.code === entry.code && overall(value),
              );
              const open = () => {
                edit(entry.index);
                select(row);
                alert("");
              };
              return (
                <tr key={entry.code} onClick={open}>
                  <td dir="ltr">{entry.code}</td>
                  <td>{entry.name}</td>
                  <td>{capitals[entry.capital]}</td>
                  <td>{[...entry.tags].map((tag) => roles[tag]).join("، ")}</td>
                  <td>
                    {row
                      ? `${fa(row.value, 2)} ${entry.unit}${row.estimate ? " (برآورد)" : ""}`
                      : "—"}
                  </td>
                  <td style={{ color: bandColor(report.scores[entry.index]) }}>
                    <b>{fa(report.scores[entry.index], 1)}</b>
                  </td>
                  <td>
                    <button className="text-button">
                      {row ? "جزئیات" : "ثبت داده"}
                      <ChevronLeft />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {entries.length === 0 && <p>شاخصی مطابق فیلترها پیدا نشد.</p>}
      {item && (
        <Modal title={`${item.code} · ${item.name}`} close={() => edit(-1)}>
          <p>
            {item.definition} · {item.reverse ? "کمتر بهتر" : "بیشتر بهتر"} ·
            منبع پیشنهادی: {item.source}
          </p>
          {round.rows
            .filter((row) => row.code === item.code)
            .map((row, index) => (
              <button
                key={index}
                className={`result ${row === record ? "chosen" : ""}`}
                onClick={() => {
                  select(row);
                  alert("");
                }}
              >
                {[
                  row.group,
                  row.place,
                  row.time,
                  fa(row.value, 2),
                  row.source,
                ].join(" · ")}
              </button>
            ))}
          {!sample && (
            <button
              className="text-button"
              onClick={() => {
                select(undefined);
                alert("");
              }}
            >
              <Plus /> ثبت مشاهده جدید
            </button>
          )}
          <form
            key={round.rows.indexOf(record!)}
            onSubmit={(event) => {
              event.preventDefault();
              void submit(event.currentTarget);
            }}
          >
            <fieldset disabled={sample || busy}>
              <Scope row={record} />
              <div className="form-grid">
                <label>
                  مقدار خام ({item.unit})
                  <input
                    required
                    name="value"
                    min={item.min}
                    max={
                      ["لیکرت", "درصد", "امتیاز"].includes(item.unit)
                        ? item.max
                        : undefined
                    }
                    type="number"
                    step="any"
                    defaultValue={record?.value}
                  />
                </label>
                <label>
                  جریان شواهد
                  <select name="stream" defaultValue={record?.stream}>
                    {streams.map((label, index) => (
                      <option key={label} value={index}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                منبع، زمان برداشت و روش
                <input
                  name="source"
                  maxLength={500}
                  required
                  defaultValue={record?.source}
                />
              </label>
              <label className="inline">
                <input
                  type="checkbox"
                  name="estimate"
                  value="yes"
                  defaultChecked={record?.estimate}
                />
                مقدار برآوردی است
              </label>
              <div className="form-grid three">
                <label>
                  روش برداشت
                  <input
                    name="method"
                    maxLength={100}
                    defaultValue={record?.method}
                  />
                </label>
                <label>
                  تاریخ برداشت
                  <input
                    type="date"
                    name="observedAt"
                    defaultValue={record?.observedAt}
                  />
                </label>
                <label>
                  اطمینان (۰ تا ۱)
                  <input
                    type="number"
                    name="confidence"
                    min={0}
                    max={1}
                    step="any"
                    defaultValue={record?.confidence}
                  />
                </label>
              </div>
              <details>
                <summary>حدود استانداردسازی · همه دوره‌ها</summary>
                <div className="form-grid">
                  <label>
                    حد پایین
                    <input
                      required
                      name="low"
                      type="number"
                      step="any"
                      defaultValue={low}
                    />
                  </label>
                  <label>
                    حد بالا
                    <input
                      required
                      name="high"
                      type="number"
                      step="any"
                      defaultValue={high}
                    />
                  </label>
                </div>
                <p>
                  حدود اولیه کالیبره نیستند. تنها با داده مرجع معتبر تغییر دهید.
                </p>
              </details>
              {record && (
                <p>
                  امتیاز فعلی:{" "}
                  {fa(normalize(record.value, active, study.bounds), 2)}
                </p>
              )}
              {error && <p className="error">{error}</p>}
              {!sample && (
                <div className="actions">
                  <button className="primary">ذخیره مشاهده</button>
                  {record && (
                    <button
                      type="button"
                      className="danger"
                      onClick={async () => {
                        if (
                          window.confirm("این مشاهده حذف شود؟") &&
                          (await save(
                            updateRound(study, period, {
                              ...round,
                              rows: round.rows.filter((row) => row !== record),
                            }),
                          ))
                        )
                          edit(-1);
                      }}
                    >
                      <Trash2 />
                      حذف
                    </button>
                  )}
                </div>
              )}
            </fieldset>
          </form>
          {["P3", "C2"].includes(item.code) && (
            <section className="panel block">
              <h3>ممیزی میدانی</h3>
              <p>
                {
                  (round.assessments ?? []).filter(
                    (entry) => entry.code === item.code,
                  ).length
                }{" "}
                ارزیاب ثبت شده
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitAudit(event.currentTarget);
                }}
              >
                <fieldset disabled={sample || busy}>
                  <div className="form-grid">
                    <label>
                      ارزیاب
                      <input required name="assessor" maxLength={100} />
                    </label>
                    <label>
                      امتیاز (۰ تا ۱۰۰)
                      <input
                        required
                        type="number"
                        name="score"
                        min={0}
                        max={100}
                      />
                    </label>
                    <label>
                      تاریخ
                      <input type="date" name="observedAt" />
                    </label>
                  </div>
                  <div className="form-grid three">
                    {["کیفیت فضای عمومی", "تعامل اجتماعی", "امنیت ذهنی"].map(
                      (label, index) => (
                        <label key={label}>
                          {label}
                          <input name={`c${index}`} />
                        </label>
                      ),
                    )}
                  </div>
                  <label>
                    توضیح
                    <input name="note" maxLength={500} />
                  </label>
                  <button className="primary">ثبت ارزیابی</button>
                </fieldset>
              </form>
            </section>
          )}
          {sample && (
            <button className="primary" onClick={create}>
              شروع ارزیابی واقعی
            </button>
          )}
        </Modal>
      )}
    </section>
  );
}
export function Surveys({
  study,
  period,
  sample,
  save,
  busy,
  create,
}: EditorProps) {
  const round = study.rounds[period];
  const [answers, answer] = useState<number[]>([]);
  const [error, notify] = useState("");
  const [group, filter] = useState("");
  const responses = round.surveys.filter(
    (row) => !group || row.group === group,
  );
  const aggregate = surveyScores(responses);
  const triggers = surveyTriggers(responses);
  const followUp = (index: number) =>
    follow[index] &&
    ([2, 13].includes(index) ? answers[index] >= 4 : answers[index] <= 2);
  async function submit(form: HTMLFormElement) {
    const { group, place, time, ...notes } = fieldsOf(form);
    if (
      !group ||
      !place ||
      !time ||
      questions.some((_, index) => !answers[index])
    )
      return notify("به هر ۱۵ گویه پاسخ دهید و محدوده را تکمیل کنید.");
    if (
      await save(
        updateRound(study, period, {
          ...round,
          surveys: [...round.surveys, { group, place, time, answers, notes }],
        }),
      )
    ) {
      form.reset();
      answer([]);
      notify("");
      filter("");
      window.scrollTo(0, 0);
    }
  }
  return (
    <>
      <section className="panel block">
        <div className="panel-heading">
          <h2>
            <ClipboardList /> پروفایل ادراکی · {fa(responses.length)} پاسخ
          </h2>
          <select
            value={group}
            onChange={(event) => filter(event.target.value)}
          >
            <option value="">همه پاسخ‌ها</option>
            {[...new Set(round.surveys.map((row) => row.group))].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className="chain">
          {stages.map((name, index) => (
            <div key={name}>
              {name}
              <strong>{fa(aggregate.layers[index], 1)}</strong>
            </div>
          ))}
        </div>
        <p>
          تنهایی (معکوس، فقط مکمل): {fa(aggregate.supplement, 1)} · این پیمایش
          جای داده عینی را نمی‌گیرد و با آن جمع نمی‌شود.
        </p>
        {triggers.length
          ? triggers.map((trigger) => (
              <p key={trigger.question} className="note">
                {follow[trigger.question]} · {trigger.count} پاسخ ·{" "}
                {trigger.hypotheses.join("، ")}
              </p>
            ))
          : null}
        {!!responses.length && (
          <details>
            <summary>مشاهده پاسخ‌ها و شواهد تشخیصی</summary>
            {responses.map((row, index) => (
              <div className="row-text" key={index}>
                <b>{[row.group, row.place, row.time].join(" · ")}</b>
                <p>{row.answers.map((value) => fa(value)).join("، ")}</p>
                {Object.entries(row.notes).map(
                  ([key, text]) =>
                    text && (
                      <p key={key}>
                        {follow[+key]} {text}
                      </p>
                    ),
                )}
              </div>
            ))}
          </details>
        )}
      </section>
      <form
        className="panel block"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(event.currentTarget);
        }}
      >
        <h2>ثبت پیمایش ساکنان</h2>
        <p>
          هیچ نام یا نشانی شخصی ثبت نکنید. ۱ = کاملاً مخالفم، ۵ = کاملاً موافقم
        </p>
        <Scope />
        {questions.map((question, index) => (
          <div key={question} className="question">
            <div>
              <span>
                {fa(index + 1)}. {question}
              </span>
              <div className="rating" dir="ltr">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={answers[index] === value}
                    onClick={() => {
                      const next = answers.slice();
                      next[index] = value;
                      answer(next);
                    }}
                  >
                    {fa(value)}
                  </button>
                ))}
              </div>
            </div>
            {followUp(index) && (
              <label>
                {follow[index]}
                <input name={String(index)} maxLength={500} />
              </label>
            )}
          </div>
        ))}
        {error && <p className="error">{error}</p>}
        {sample ? (
          <button className="primary" type="button" onClick={create}>
            برای ثبت، پرونده واقعی ایجاد کنید
          </button>
        ) : (
          <button className="primary" disabled={busy}>
            ثبت پاسخ ناشناس
          </button>
        )}
      </form>
    </>
  );
}
