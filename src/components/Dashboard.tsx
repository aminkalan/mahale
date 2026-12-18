import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  ClipboardList,
  Database,
  Download,
  LayoutDashboard,
  LockKeyhole,
  MapPin,
  Menu,
  Plus,
  RefreshCw,
  Target,
  UsersRound,
  X,
} from "lucide-react";
import { axes, catalog, letters } from "../lib/catalog";
import { example } from "../lib/example";
import {
  analyze,
  band,
  dateLabel,
  emptyRound,
  fa,
  newStudy,
  sameRow,
  today,
  type Place,
  type Study,
} from "../lib/model";
import { fetchPublic, getCase, listCases, saveCase } from "../lib/requests";
import { Overview } from "./Overview";
import { Create, Indicators, Modal, Surveys } from "./Inputs";
import { DecisionReport, Diagnosis, Learning } from "./Decision";

const tabs = [
  "داشبورد",
  "داده‌ها و شاخص‌ها",
  "پیمایش",
  "تشخیص و مداخله",
  "دفتر یادگیری",
];
const icons = [LayoutDashboard, Database, ClipboardList, Target, BookOpen];
const dialogs = {
  create: "ارزیابی جدید",
  places: "پرونده‌های ارزیابی",
  period: "انتخاب دوره ارزیابی",
  team: "تیم ارزیابی",
  help: "راهنمای محله‌سنج",
  report: "دریافت گزارش محله",
  axis: "جزئیات امتیاز",
  refresh: "دریافت داده‌های آنلاین",
};
type Dialog = keyof typeof dialogs | "";
type RecordState = { id?: string; revision: number; content: Study };
const demo = { revision: 0, content: example };

export function Dashboard() {
  const [file, open] = useState<RecordState>(demo);
  const [period, select] = useState(example.rounds.length - 1);
  const [tab, change] = useState(0);
  const [modal, display] = useState<Dialog>("");
  const [axis, detail] = useState(0);
  const [busy, wait] = useState(false);
  const [menu, toggle] = useState(false);
  const [message, notify] = useState("");
  const [error, warn] = useState("");
  const [cases, store] = useState<{ id: string; name: string }[]>([]);
  const [listing, loading] = useState(false);
  const study = file.content,
    sample = !file.id;
  const round = study.rounds[period];
  const history = useMemo(
    () =>
      study.rounds
        .slice(0, period + 1)
        .map((entry) => analyze(entry, study.bounds, study.references)),
    [study, period],
  );
  const report = history.at(-1)!;
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (modal !== "places") return;
    let active = true;
    loading(true);
    listCases()
      .then((rows) => {
        if (active) store(rows);
      })
      .catch(() => {
        if (active) warn("فهرست پرونده‌ها در دسترس نیست. دوباره تلاش کنید.");
      })
      .finally(() => {
        if (active) loading(false);
      });
    return () => {
      active = false;
    };
  }, [modal]);
  function show(value: Dialog) {
    if (!busy) {
      display(value);
      warn("");
      toggle(false);
    }
  }
  function go(index: number) {
    change(index);
    show("");
    window.scrollTo(0, 0);
  }
  function load(record: RecordState) {
    open(record);
    select(record.content.rounds.length - 1);
    display("");
    change(0);
    window.scrollTo(0, 0);
  }
  async function choose(id: string) {
    if (!id) {
      load(demo);
      return;
    }
    wait(true);
    warn("");
    try {
      const row = await getCase({ data: id });
      if (!row) throw Error();
      load(row);
    } catch {
      warn("پرونده باز نشد. اتصال را بررسی کنید.");
    } finally {
      wait(false);
    }
  }
  async function save(content: Study, fresh = false) {
    if (!fresh && sample) {
      show("create");
      return false;
    }
    wait(true);
    warn("");
    try {
      const response = await saveCase({
        data: {
          content,
          id: fresh ? undefined : file.id,
          revision: fresh ? 0 : file.revision,
        },
      });
      if (!response) {
        warn(
          "همکاری این پرونده را تغییر داده است. برای جلوگیری از بازنویسی، دوباره آن را باز کنید.",
        );
        return false;
      }
      const record = { ...response, content };
      if (fresh) load(record);
      else open(record);
      notify(
        fresh
          ? "پرونده ایجاد شد. وضعیت منابع را بررسی کنید."
          : "تغییرات ذخیره شد.",
      );
      return true;
    } catch {
      warn(
        "ذخیره انجام نشد. اتصال، مقادیر و طول متن‌ها را بررسی و دوباره تلاش کنید.",
      );
      return false;
    } finally {
      wait(false);
    }
  }
  async function online(place: Place, fresh: boolean) {
    wait(true);
    warn("");
    try {
      const observations = await fetchPublic({ data: place });
      const next = fresh
        ? newStudy(place)
        : { ...study, rounds: study.rounds.slice() };
      const index = next.rounds.findIndex(
        (entry) => entry.date === observations.date,
      );
      const target = next.rounds[index] ?? emptyRound(observations.date);
      const rows = target.rows.filter(
        (row) =>
          !row.estimate ||
          !observations.rows.some((entry) => sameRow(row, entry)),
      );
      const merged = {
        ...target,
        updated: observations.updated,
        sources: observations.sources,
        points: observations.points.length
          ? observations.points
          : target.points,
        rows: [
          ...rows,
          ...observations.rows.filter(
            (row) => !rows.some((entry) => sameRow(row, entry)),
          ),
        ],
      };
      if (index >= 0) next.rounds[index] = merged;
      else next.rounds.push(merged);
      if (await save(next, fresh)) {
        select(next.rounds.length - 1);
        display("");
        change(0);
      }
    } catch {
      warn("ارتباط با سرویس دریافت داده برقرار نشد. دوباره تلاش کنید.");
    } finally {
      wait(false);
    }
  }
  async function addPeriod(date: string) {
    if (study.rounds.some((entry) => entry.date === date))
      return warn("این تاریخ از قبل ثبت شده است.");
    const rounds = [...study.rounds, emptyRound(date)].sort((first, last) =>
      first.date.localeCompare(last.date),
    );
    if (await save({ ...study, rounds })) {
      select(rounds.findIndex((entry) => entry.date === date));
      display("");
    }
  }
  const common = {
    study,
    sample,
    period,
    report,
    go,
    save,
    busy,
    create: () => show("create"),
  };
  const Page = [Overview, Indicators, Surveys, Diagnosis, Learning][tab];
  return (
    <>
      <header>
        <div className="wrap nav-wrap">
          <div className="brand-group">
            <button
              onClick={() => toggle(!menu)}
              className="mobile-menu icon-btn"
              title="منو"
            >
              {menu ? <X /> : <Menu />}
            </button>
            <button className="brand" onClick={() => go(0)}>
              <img src="/favicon.svg" alt="" />
              محله‌سنج
            </button>
          </div>
          <nav className={menu ? "opened" : ""}>
            {tabs.map((name, index) => {
              const Icon = icons[index];
              return (
                <button
                  key={name}
                  className={tab === index ? "active" : ""}
                  onClick={() => go(index)}
                >
                  <Icon />
                  {name}
                </button>
              );
            })}
          </nav>
          <div className="team">
            <button
              className="icon-btn"
              title="راهنما"
              onClick={() => show("help")}
            >
              <CircleHelp />
            </button>
            <i />
            <button onClick={() => show("team")}>
              <span>
                <UsersRound />
              </span>
              <b>تیم ارزیابی</b>
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="heading">
          <div>
            <h1>{tab === 0 ? "داشبورد کیفیت محله" : tabs[tab]}</h1>
            <div className="meta">
              <button onClick={() => show("places")}>
                <MapPin />
                {[study.location.name, study.location.city]
                  .filter(Boolean)
                  .join("، ")}
                <ChevronDown />
              </button>
              <i />
              <button onClick={() => show("period")}>
                <CalendarDays />
                {dateLabel(round.date)}
                <ChevronDown />
              </button>
              {sample ? (
                <button className="sample" onClick={() => show("help")}>
                  داده‌های نمونه
                </button>
              ) : (
                <button className="live" onClick={() => show("refresh")}>
                  <RefreshCw />
                  به‌روزرسانی
                </button>
              )}
            </div>
          </div>
          <div className="actions">
            <button className="secondary" onClick={() => show("report")}>
              <Download />
              دریافت گزارش
            </button>
            <button className="primary" onClick={() => show("create")}>
              <Plus />
              ارزیابی جدید
            </button>
          </div>
        </section>
        {error && !modal && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <Page
          key={`${file.id}-${period}-${tab}`}
          {...common}
          history={history}
          inspect={(index: number) => {
            detail(index);
            show("axis");
          }}
        />
        <footer>
          <span>
            <LockKeyhole size={15} /> فضای خصوصی تیم ارزیابی
          </span>
          <button onClick={() => show("help")}>
            روش سنجش و منابع داده <ChevronLeft size={15} />
          </button>
        </footer>
      </main>
      {message && !modal && (
        <div className="toast" role="status">
          <Check /> {message}
        </div>
      )}
      {modal && (
        <Modal
          key={modal}
          title={dialogs[modal]}
          close={() => show("")}
          large={modal === "report" || modal === "create"}
        >
          {modal === "create" && (
            <Create busy={busy} submit={(place) => online(place, true)} />
          )}
          {modal === "places" && (
            <>
              <button
                className={`result ${sample ? "chosen" : ""}`}
                onClick={() => choose("")}
              >
                <MapPin />
                یوسف‌آباد، تهران · داده‌های نمونه
              </button>
              {listing ? (
                <p>در حال خواندن پرونده‌ها…</p>
              ) : (
                cases.map((row) => (
                  <button
                    className={`result ${row.id === file.id ? "chosen" : ""}`}
                    key={row.id}
                    disabled={busy}
                    onClick={() => choose(row.id)}
                  >
                    <MapPin />
                    {row.name}
                    <ChevronLeft />
                  </button>
                ))
              )}
              <button className="primary" onClick={() => show("create")}>
                <Plus />
                ارزیابی جدید
              </button>
            </>
          )}
          {modal === "period" && (
            <>
              {!sample && (
                <form
                  className="search"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void addPeriod(
                      String(new FormData(event.currentTarget).get("date")),
                    );
                  }}
                >
                  <input
                    type="date"
                    name="date"
                    aria-label="تاریخ دوره"
                    required
                    max={today()}
                  />
                  <button className="primary" disabled={busy}>
                    <Plus />
                    دوره جدید
                  </button>
                </form>
              )}
              {study.rounds
                .map((entry, index) => (
                  <button
                    className={`result ${index === period ? "chosen" : ""}`}
                    key={entry.date}
                    onClick={() => {
                      select(index);
                      show("");
                    }}
                  >
                    <CalendarDays />
                    {dateLabel(entry.date)}
                    {index === period && <Check />}
                  </button>
                ))
                .reverse()}
            </>
          )}
          {modal === "refresh" && (
            <>
              <p>
                داده‌های نقشه و کیفیت هوا برای امروز دریافت می‌شوند. داده‌های
                قطعی دستی و دوره‌های قبلی حفظ می‌شوند. در صورت قطع منبع، برآورد
                قبلی امروز با همان شناسنامه باقی می‌ماند.
              </p>
              <button
                disabled={busy}
                className="primary"
                onClick={() => online(study.location, false)}
              >
                <RefreshCw />
                {busy ? "در حال دریافت…" : "دریافت داده‌های امروز"}
              </button>
            </>
          )}
          {modal === "team" && (
            <>
              <p>
                این محیط برای اعضای تیم ارزیابی است. پرونده‌ها و پاسخ‌های
                ثبت‌شده میان افراد دارای دسترسی به پروژه مشترک‌اند.
              </p>
              <button className="result" onClick={() => show("places")}>
                <Database />
                پرونده‌های تیم
                <ChevronLeft />
              </button>
              <button className="result" onClick={() => show("help")}>
                <CircleHelp />
                راهنما و روش سنجش
                <ChevronLeft />
              </button>
            </>
          )}
          {modal === "help" && <Help />}
          {modal === "report" && (
            <DecisionReport {...common} previous={history.at(-2)} />
          )}
          {modal === "axis" && (
            <>
              <h3>
                {axes[axis]} ({letters[axis]}) · {fa(report.axis[axis], 1)} ·{" "}
                {band(report.axis[axis])}
              </h3>
              <p>
                میانگین ساده شاخص‌های زیر، فقط پس از تکمیل همه آن‌ها. تغییر نسبت
                به دوره قبل بر حسب واحد امتیاز است.
              </p>
              {catalog.map(
                (item, index) =>
                  [...["AUEO", "T", "R"][axis]].some((tag) =>
                    item.tags.includes(tag),
                  ) && (
                    <div className="result" key={item.code}>
                      {item.code} · {item.name}
                      <b>{fa(report.scores[index], 1)}</b>
                    </div>
                  ),
              )}
              <button className="primary" onClick={() => go(1)}>
                بررسی داده‌ها
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}

function Help() {
  return (
    <article>
      <h3>شروع ارزیابی واقعی</h3>
      <p>
        داشبورد اولیه مثال آموزشی است. امتیازها، مرز و نقاط خدماتی آن فرضی‌اند و
        درباره یوسف‌آباد ادعایی ندارند. از «ارزیابی جدید» شروع کنید. برای
        بازکردن پرونده‌های ذخیره‌شده روی نام محله بزنید و برای افزودن خط پایه یا
        سنجش مجدد از تاریخ استفاده کنید.
      </p>
      <h3>منابع و محدودیت‌ها</h3>
      <p>
        جست‌وجو با Nominatim، نقشه و معابر با OpenStreetMap و OpenFreeMap و
        برآورد ذرات معلق با Open-Meteo و CAMS انجام می‌شود. با ایجاد پرونده،
        مختصات مرکز برای دریافت داده ارسال می‌شود. پاسخ‌های پیمایش به این
        سرویس‌ها فرستاده نمی‌شوند.
      </p>
      <p>
        اتصال معابر از طول قطعات با رأس مشترک و نقطه میانی داخل محدوده، و پوشش
        سبز از نمونه‌برداری شبکه‌ای روی عوارض ثبت‌شده تخمین زده می‌شود. نقیصه
        نقشه، پل و تقاطع و تفکیک مکانی مدل هوا بر نتیجه اثر دارند. پوشش ثبت‌نشده
        صفر نیست.
      </p>
      <h3>امتیاز و اتکا</h3>
      <p>
        امتیاز مثبت برابر صد برابر نسبت فاصله از حد پایین به دامنه، و امتیاز
        معکوس برابر صد منهای آن است. نتیجه بین صفر و صد محدود می‌شود. میانگین
        سرمایه و حلقه از مقادیر موجود است. Q از دسترسی، استفاده، تجربه و پیامد،
        T از تبدیل و R از بازتولید محاسبه می‌شود.
      </p>
      <p>
        کمتر از ۴۰ بحرانی، ۴۰ تا زیر ۶۰ ضعیف، ۶۰ تا زیر ۷۵ متوسط، ۷۵ تا زیر ۹۰
        خوب، و ۹۰ به بالا ممتاز است. حدود، اوزان برابر و ماتریس اولویت برای
        غربال اولیه‌اند و قبل از تصمیم بودجه‌ای به کالیبراسیون چندمحله‌ای نیاز
        دارند. آزمون قبل و بعد به تنهایی اثبات علیت نیست.
      </p>
      <p>
        برای شواهد گروهی، در جزئیات شاخص «ثبت مشاهده جدید» را انتخاب کنید. هیچ
        داده شخصی در پرونده یا دفترچه ننویسید. خروجی JSON شامل همه پاسخ‌هاست و
        باید داخل تیم بماند.
      </p>
    </article>
  );
}
