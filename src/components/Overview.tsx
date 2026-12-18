import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  Info,
  MoveLeft,
  TrendingUp,
} from "lucide-react";
import { axes, capitals, colors, letters, stages } from "../lib/catalog";
import {
  analyze,
  band,
  dateLabel,
  fa,
  type Score,
  type Study,
} from "../lib/model";
import { StreetMap } from "./Map";

export type Report = ReturnType<typeof analyze>;
export type ViewProps = {
  study: Study;
  sample: boolean;
  period: number;
  report: Report;
  go: (index: number) => void;
};
const pointAt = (index: number, radius: number) => [
  190 + radius * Math.sin((Math.PI * index) / 4),
  143 - radius * Math.cos((Math.PI * index) / 4),
];
const polygon = (values: Score[], radius: number) =>
  values
    .map((value, index) =>
      pointAt(index, (radius * (value ?? 0)) / 100).join(","),
    )
    .join(" ");

function Radar({ values, previous }: { values: Score[]; previous?: Score[] }) {
  const [focus, highlight] = useState<number | null>(null);
  const filled = values.every((value) => value != null);
  return (
    <div className="radar">
      <svg
        viewBox="0 0 380 282"
        role="img"
        aria-label="نمودار راداری هشت سرمایه"
      >
        {[100, 80, 60, 40, 20].map((level) => (
          <polygon
            key={level}
            points={polygon(
              capitals.map(() => level),
              105,
            )}
            fill={level === 100 ? "#f9fcfc" : "none"}
            stroke="#dbe5e8"
          />
        ))}
        {capitals.map((name, index) => {
          const [endX, endY] = pointAt(index, 105),
            [left, top] = pointAt(index, index % 2 === 0 ? 128 : 126);
          return (
            <g key={name}>
              <line x1="190" y1="143" x2={endX} y2={endY} stroke="#dde5e8" />
              <text
                x={left}
                y={top + 4}
                textAnchor={
                  index % 4 === 0 ? "middle" : index < 4 ? "end" : "start"
                }
                fill="#475665"
                fontSize="13"
                fontWeight="550"
              >
                {name}
              </text>
            </g>
          );
        })}
        {previous?.every((item) => item != null) && (
          <polygon
            points={polygon(previous, 105)}
            stroke="#99a8b5"
            strokeWidth="1.8"
            strokeDasharray="5 4"
            fill="none"
          />
        )}
        {filled && (
          <polygon
            points={polygon(values, 105)}
            fill="#0da895"
            fillOpacity=".2"
            stroke="#049683"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {values.map((value, index) => {
          if (value === null) return null;
          const [left, top] = pointAt(index, 1.05 * value);
          return (
            <circle
              key={index}
              cx={left}
              cy={top}
              r={focus === index ? 7 : 4.7}
              fill="#009985"
              stroke="white"
              strokeWidth="1.7"
              onMouseEnter={() => highlight(index)}
              onMouseLeave={() => highlight(null)}
              onClick={() => highlight(index)}
            />
          );
        })}
      </svg>
      {focus !== null && (
        <span className="radar-tip">
          {capitals[focus]} · {fa(values[focus], 1)}
        </span>
      )}
      {!filled && (
        <small>تا تکمیل داده‌ها فقط نقاط موجود نمایش داده می‌شوند.</small>
      )}
    </div>
  );
}
function line(points: number[][]) {
  return points
    .map(([left, top], index) => {
      if (!index) return `M${left} ${top}`;
      const last = points[index - 1],
        middle = (last[0] + left) / 2;
      return `C${middle} ${last[1]} ${middle} ${top} ${left} ${top}`;
    })
    .join(" ");
}
function Spark({ data, axis }: { data: Score[]; axis: number }) {
  const values = data.filter((value): value is number => value !== null);
  if (values.length < 2 || values.length !== data.length) return null;
  const color = colors[axis],
    low = Math.min(...values),
    high = Math.max(...values);
  const points = values.map((value, index) => [
    (index * 125) / (values.length - 1) + 3,
    high === low ? 23 : 40 - (33 * (value - low)) / (high - low),
  ]);
  return (
    <svg
      className="spark"
      viewBox="0 0 132 49"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`s${axis}`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".2" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line(points) + " L128 49 H3 Z"} fill={`url(#s${axis})`} />
      <path
        d={line(points)}
        stroke={color}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="128" cy={points.at(-1)![1]} fill={color} r="3.4" />
    </svg>
  );
}
function Trend({ history, dates }: { history: Report[]; dates: string[] }) {
  const [range, setRange] = useState(12);
  const [hidden, toggle] = useState([false, false, false]);
  const [hover, choose] = useState<number | null>(null);
  const data = history.slice(-range),
    labels = dates.slice(-range);
  const left = (index: number) =>
    34 + (index * 602) / Math.max(1, data.length - 1);
  const top = (score: number) => 211 - score * 1.96;
  const focus = hover == null ? null : data[hover];
  return (
    <section className="panel trend">
      <div className="panel-heading">
        <h2>روند تغییرات کیفیت</h2>
        <select
          aria-label="بازه روند"
          value={range}
          onChange={(event) => {
            setRange(Number(event.target.value));
            choose(null);
          }}
        >
          {[3, 6, 12, 24].map((period) => (
            <option key={period} value={period}>
              {fa(period)} دوره اخیر
            </option>
          ))}
        </select>
      </div>
      <div className="chart-key">
        {axes.map((name, index) => (
          <button
            key={name}
            aria-pressed={!hidden[index]}
            onClick={() =>
              toggle(
                hidden.map((flag, axis) => (index === axis ? !flag : flag)),
              )
            }
          >
            <i style={{ background: colors[index] }} />
            {name}
          </button>
        ))}
      </div>
      {data.some((row) => row.axis.some((value) => value != null)) ? (
        <div className="plot" onMouseLeave={() => choose(null)}>
          <svg
            viewBox="0 0 655 247"
            preserveAspectRatio="none"
            role="img"
            aria-label="امتیاز سه محور به تفکیک دوره"
          >
            <defs>
              <linearGradient id="quality" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#10aa96" stopOpacity=".14" />
                <stop offset="1" stopColor="#10aa96" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 20, 40, 60, 80, 100].map((score) => (
              <g key={score}>
                <text x="21" y={top(score) + 4} textAnchor="middle">
                  {fa(score)}
                </text>
                <line
                  x1="34"
                  x2="636"
                  y1={top(score)}
                  y2={top(score)}
                  stroke="#e1e7e9"
                  strokeDasharray="4 4"
                />
              </g>
            ))}
            {axes.map((axis, index) => {
              if (hidden[index]) return null;
              const segments: number[][][] = [[]];
              data.forEach((entry, number) => {
                const score = entry.axis[index];
                if (score === null) segments.push([]);
                else segments.at(-1)!.push([left(number), top(score)]);
              });
              return (
                <g key={axis}>
                  {segments
                    .filter((points) => points.length)
                    .map((points, part) => (
                      <g key={part}>
                        {!index && (
                          <path
                            d={line(points) + ` V211 H${points[0][0]} Z`}
                            fill="url(#quality)"
                          />
                        )}
                        <path
                          d={line(points)}
                          fill="none"
                          stroke={colors[index]}
                          strokeWidth="2.8"
                        />
                        {points.map(([position, height]) => (
                          <circle
                            key={position}
                            cx={position}
                            cy={height}
                            r="3.8"
                            fill="white"
                            strokeWidth="2.1"
                            stroke={colors[index]}
                          />
                        ))}
                      </g>
                    ))}
                </g>
              );
            })}
            {labels.map((date, index) => (
              <g key={date}>
                {index % Math.ceil(labels.length / 12) === 0 && (
                  <text x={left(index)} y="238" textAnchor="middle">
                    {dateLabel(date, true)}
                  </text>
                )}
                <rect
                  x={left(index) - 301 / Math.max(1, data.length - 1)}
                  y="0"
                  width={602 / Math.max(1, data.length - 1)}
                  height="236"
                  fill="transparent"
                  onMouseEnter={() => choose(index)}
                  onClick={() => choose(index)}
                />
              </g>
            ))}
          </svg>
          {focus && hover !== null && (
            <div
              className="plot-tip"
              style={{
                left: `${Math.min(75, Math.max(3, left(hover) / 6.55 - 10))}%`,
              }}
            >
              <b>{dateLabel(labels[hover])}</b>
              {axes.map(
                (name, index) =>
                  !hidden[index] && (
                    <div key={name}>
                      {name} : {fa(focus.axis[index], 1)}
                    </div>
                  ),
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="blank">
          <TrendingUp />
          <b>روند هنوز قابل محاسبه نیست</b>شاخص‌های هر محور را در دوره‌های
          متوالی کامل کنید.
        </div>
      )}
    </section>
  );
}

export function Overview({
  study,
  sample,
  period,
  report,
  go,
  history,
  inspect,
}: ViewProps & { history: Report[]; inspect: (axis: number) => void }) {
  const round = study.rounds[period];
  const previous = history.at(-2);
  return (
    <>
      <div className="main-grid">
        <div className="metrics">
          {axes.map((name, index) => {
            const score = report.axis[index],
              past = previous?.axis[index];
            const change = score == null || past == null ? null : score - past;
            const color = colors[index],
              values = report.axisSets[index];
            return (
              <button
                key={name}
                className="panel metric"
                onClick={() => inspect(index)}
                style={{ "--accent": color } as React.CSSProperties}
              >
                <div className="gauge">
                  <svg viewBox="0 0 90 90">
                    <circle
                      cx="45"
                      cy="45"
                      r="39"
                      fill="none"
                      stroke="#edf1f3"
                      strokeWidth="7"
                    />
                    <circle
                      cx="45"
                      cy="45"
                      r="39"
                      fill="none"
                      stroke={color}
                      strokeWidth="7"
                      strokeDasharray={`${(score ?? 0) * 2.45} 246`}
                      strokeLinecap={score ? "round" : "butt"}
                      transform="rotate(-90 45 45)"
                    />
                  </svg>
                  <strong>{fa(score)}</strong>
                </div>
                <div className="metric-title">
                  <h3>
                    {name} <span dir="ltr">({letters[index]})</span>
                  </h3>
                  <div className="metric-status">
                    <span className="status">{band(score)}</span>
                    {change !== null && (
                      <small className={change < 0 ? "down" : "up"} dir="ltr">
                        {change < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
                        {fa(Math.abs(change), 1)}
                      </small>
                    )}
                  </div>
                </div>
                <div className="metric-visual">
                  {score === null ? (
                    <span>
                      {fa(values.filter((value) => value != null).length)} از{" "}
                      {fa(values.length)} شاخص
                    </span>
                  ) : (
                    <Spark
                      axis={index}
                      data={history.slice(-12).map((item) => item.axis[index])}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
        <StreetMap
          sample={sample}
          place={study.location}
          points={round.points}
        />
      </div>
      {!sample && (
        <section className="panel evidence-summary">
          <div>
            <h3>{fa(report.count)} از ۴۰ شاخص ثبت شده</h3>
            <p>
              برآورد نقشه و مدل هوا جایگزین مشاهده و پیمایش نیست. تا تکمیل هر
              محور، امتیاز آن منتشر نمی‌شود.
            </p>
            {round.sources.map((message) => (
              <small key={message}>{message}</small>
            ))}
          </div>
          <button className="secondary" onClick={() => go(1)}>
            تکمیل داده‌ها <ChevronLeft />
          </button>
        </section>
      )}
      <div className="main-grid charts">
        <section className="panel radar-panel">
          <div className="panel-heading">
            <h2>پروفایل هشت سرمایه</h2>
            <button className="text-button" onClick={() => go(1)}>
              مشاهده جزئیات <ChevronLeft size={16} />
            </button>
          </div>
          <div className="chart-key">
            <span>
              <i style={{ background: colors[0] }} />
              دوره جاری
            </span>
            {previous && (
              <span>
                <i className="dashed" />
                دوره قبل
              </span>
            )}
          </div>
          <Radar values={report.capital} previous={previous?.capital} />
        </section>
        <Trend
          history={history}
          dates={study.rounds.slice(0, period + 1).map((entry) => entry.date)}
        />
      </div>
      <section className="panel block">
        <div className="panel-heading">
          <h2>زنجیره تبدیل سرمایه‌ها</h2>
          <button className="text-button" onClick={() => go(3)}>
            تحلیل گلوگاه <ChevronLeft />
          </button>
        </div>
        <div className="chain">
          {stages.map((stage, index) => (
            <div key={stage}>
              <span>{stage}</span>
              <strong>{fa(report.layers[index], 1)}</strong>
              {index < 4 && (
                <small>
                  <MoveLeft />
                  شکاف {fa(report.gaps[index], 1)}
                </small>
              )}
            </div>
          ))}
        </div>
        <p className="note">
          <Info />
          {report.count === 40
            ? `گلوگاه اولیه: ${report.transition} · ${report.type}`
            : "شواهد ناقص است؛ میانگین حلقه‌ها فقط بر اساس مقادیر موجود محاسبه می‌شود."}
        </p>
      </section>
    </>
  );
}
