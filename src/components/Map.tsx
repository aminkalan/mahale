import { useEffect, useRef, useState } from "react";
import {
  BusFront,
  ChevronDown,
  GraduationCap,
  Hospital,
  Layers3,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Trees,
} from "lucide-react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { fa, type Place, type Round } from "../lib/model";

const categories = ["فضای سبز", "آموزشی", "درمانی", "حمل‌ونقل", "سایر خدمات"];
const hues = ["#299e64", "#8360cf", "#e77c46", "#4386d9", "#697d91"];
const icons = [Trees, GraduationCap, Hospital, BusFront];
const locations: [number, number, number, string][] = [
  [544, 235, 0, "بوستان ساعی"],
  [348, 154, 1, "مرکز آموزشی شمال"],
  [302, 255, 0, "فضای سبز غرب"],
  [497, 307, 2, "مرکز درمانی جنوب"],
  [397, 356, 3, "ایستگاه جنوب"],
  [479, 146, 3, "ایستگاه شمال"],
  [246, 202, 2, "درمانگاه غرب"],
  [593, 337, 1, "مرکز آموزشی شرق"],
  [197, 315, 3, "ایستگاه غرب"],
  [391, 279, 1, "مدرسه محله"],
  [630, 163, 0, "بوستان شرق"],
  [279, 354, 0, "بوستان جنوب غربی"],
];
const labels: [number, number, string, number][] = [
  [171, 58, "والفجر", 0],
  [430, 38, "نظامی گنجوی", 0],
  [653, 106, "ساعی", 0],
  [112, 223, "امیرآباد", 0],
  [733, 253, "عباس‌آباد", 0],
  [695, 381, "بهجت‌آباد", 0],
  [389, 427, "جهاد", 0],
  [561, 278, "بوستان ساعی", 0],
  [138, 392, "دانشگاه تهران", 0],
  [234, 113, "بزرگراه همت", 12],
  [546, 125, "ولیعصر", 73],
  [338, 319, "اسدآبادی", -65],
  [148, 292, "کارگر شمالی", -81],
  [628, 272, "وزرا", 76],
  [739, 154, "بزرگراه مدرس", -80],
  [461, 385, "فتحی شقاقی", -17],
];

function SampleMap({
  zoom,
  visible,
  outline,
  reset,
}: {
  zoom: number;
  visible: boolean[];
  outline: boolean;
  reset: number;
}) {
  const [offset, move] = useState([0, 0]);
  const [selected, select] = useState("");
  const drag = useRef<number[]>([]);
  useEffect(() => {
    move([0, 0]);
    select("");
  }, [reset]);
  return (
    <div
      className="sample-map"
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("button")) return;
        drag.current = [event.clientX - offset[0], event.clientY - offset[1]];
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!drag.current.length) return;
        const bound = 100 + Math.max(0, zoom - 1) * 130;
        move(
          drag.current.map((start, index) =>
            Math.min(
              bound,
              Math.max(-bound, (index ? event.clientY : event.clientX) - start),
            ),
          ),
        );
      }}
      onLostPointerCapture={() => (drag.current = [])}
    >
      <div
        className="map-plane"
        style={{
          transform: `translate(${offset[0]}px,${offset[1]}px) scale(${zoom})`,
        }}
      >
        <svg
          viewBox="0 0 840 478"
          preserveAspectRatio="none"
          className="cartography"
        >
          <image
            href="/yousefabad.webp"
            width="1365"
            height="1365"
            x="-259"
            y="-469"
          />
          {outline && (
            <path
              d="M213 155 L298 127 345 124 366 82 430 85 476 101 497 130 514 178 559 171 570 214 594 255 610 298 564 317 508 341 450 362 399 378 356 377 314 352 278 333 257 290 272 243 232 230 240 192 207 183Z"
              fill="#0ca18d"
              fillOpacity=".17"
              stroke="#008c7c"
              strokeWidth="2.8"
              strokeDasharray="8 4"
              strokeLinejoin="round"
            />
          )}
          {labels.map(([left, top, text, angle], index) => (
            <text
              key={text}
              x={left}
              y={top}
              transform={`rotate(${angle} ${left} ${top})`}
              fontSize={index < 7 ? 16 : 12}
              fontWeight={index < 7 ? 650 : 500}
              fill={index === 7 ? "#457e55" : "#697475"}
              stroke="#ffffffce"
              strokeWidth="3"
              paintOrder="stroke"
              textAnchor="middle"
            >
              {text}
            </text>
          ))}
        </svg>
        {locations.map(([left, top, kind, name]) => {
          const Icon = icons[kind];
          return (
            visible[kind] && (
              <button
                key={name}
                title={name}
                aria-label={name}
                className="poi"
                style={{
                  background: hues[kind],
                  left: `${left / 8.4}%`,
                  top: `${top / 4.78}%`,
                  transform: `translate(-50%,-50%) scale(${1 / zoom})`,
                }}
                onClick={() => select(selected === name ? "" : name)}
              >
                <Icon size={15} />
                {selected === name && <span>{name} · نمونه</span>}
              </button>
            )
          );
        })}
        <div
          className="pin"
          style={{ transform: `translate(-50%,-50%) scale(${1 / zoom})` }}
        >
          <MapPin size={48} fill="#008b7b" color="white" strokeWidth={1.5} />
          <b>یوسف‌آباد</b>
        </div>
      </div>
    </div>
  );
}

function groupOf(kind: string) {
  return kind === "park"
    ? 0
    : ["school", "college", "university", "library", "kindergarten"].includes(
          kind,
        )
      ? 1
      : ["hospital", "clinic", "pharmacy"].includes(kind)
        ? 2
        : ["railway", "station", "bus"].includes(kind)
          ? 3
          : 4;
}

export function StreetMap({
  place,
  points = [],
  sample = false,
  onPick,
}: {
  place: Place;
  points?: Round["points"];
  sample?: boolean;
  onPick?: (lat: number, lon: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const callback = useRef(onPick);
  callback.current = onPick;
  const [visible, show] = useState([true, true, true, true, true]);
  const [outline, border] = useState(true);
  const [expanded, expand] = useState(false);
  const [layers, toggle] = useState(false);
  const [zoom, scale] = useState(1);
  const [reset, recenter] = useState(0);
  const [failed, fail] = useState(false);
  const pointKey = JSON.stringify(points);
  useEffect(() => {
    if (sample) return;
    let disposed = false;
    let observer: ResizeObserver | undefined;
    import("leaflet")
      .then((leaflet) => {
        if (!container.current || disposed) return;
        const center: [number, number] = [place.lat, place.lon];
        const instance = leaflet.map(container.current, {
          zoomControl: false,
          attributionControl: false,
          scrollWheelZoom: false,
        });
        map.current = instance;
        leaflet
          .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
          })
          .on("tileerror", () => fail(true))
          .on("tileload", () => fail(false))
          .addTo(instance);
        const circle = leaflet.circle(center, {
          radius: place.radius,
          weight: 2,
          color: "#008877",
          fillOpacity: 0.12,
          dashArray: "7 4",
        });
        if (outline) circle.addTo(instance);
        leaflet
          .circleMarker(center, {
            radius: 8,
            color: "white",
            weight: 3,
            fillColor: "#078a7b",
            fillOpacity: 1,
          })
          .addTo(instance);
        for (const point of points) {
          const kind = groupOf(point.kind);
          if (!visible[kind]) continue;
          const label = document.createElement("span");
          label.textContent = point.name;
          leaflet
            .circleMarker([point.lat, point.lon], {
              radius: 6,
              color: "#fff",
              weight: 2,
              fillColor: hues[kind],
              fillOpacity: 1,
            })
            .bindPopup(label)
            .addTo(instance);
        }
        instance.fitBounds(leaflet.latLng(center).toBounds(place.radius), {
          padding: [10, 10],
          maxZoom: 16,
        });
        instance.on("click", (event) =>
          callback.current?.(
            +event.latlng.lat.toFixed(6),
            +event.latlng.lng.toFixed(6),
          ),
        );
        observer = new ResizeObserver(() => instance.invalidateSize());
        observer.observe(container.current);
      })
      .catch(() => fail(true));
    return () => {
      disposed = true;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [
    sample,
    place.lat,
    place.lon,
    place.radius,
    pointKey,
    visible,
    outline,
    reset,
  ]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        expand(false);
        toggle(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  function zoomBy(amount: number) {
    if (sample)
      scale((current) => Math.max(0.84, Math.min(2.2, current + amount * 0.2)));
    else map.current?.zoomIn(amount);
  }
  const switchLayer = (layer: number) =>
    show((current) =>
      current.map((flag, index) => (index === layer ? !flag : flag)),
    );
  return (
    <div className={`street-map ${expanded ? "expanded" : ""}`}>
      {sample ? (
        <SampleMap {...{ zoom, visible, outline, reset }} />
      ) : (
        <div ref={container} className="tiles" />
      )}
      <div className="zoom">
        <div>
          <button title="بزرگ‌نمایی" onClick={() => zoomBy(1)}>
            <Plus />
          </button>
          <button title="کوچک‌نمایی" onClick={() => zoomBy(-1)}>
            <Minus />
          </button>
        </div>
        <button
          title="مرکز نقشه"
          onClick={() => {
            scale(1);
            recenter((value) => value + 1);
          }}
        >
          <LocateFixed />
        </button>
        {!onPick && (
          <button
            title={expanded ? "بستن" : "تمام‌صفحه"}
            onClick={() => expand(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      </div>
      {!onPick && (
        <div className="layer-box">
          <button className="layer-button" onClick={() => toggle(!layers)}>
            <Layers3 size={17} /> لایه‌های نقشه <ChevronDown size={15} />
          </button>
          {layers && (
            <div className="popover">
              <label>
                <input
                  type="checkbox"
                  checked={outline}
                  onChange={() => border(!outline)}
                />
                محدوده ارزیابی
              </label>
              {categories.slice(0, sample ? 4 : 5).map((label, index) => (
                <label key={label}>
                  <input
                    type="checkbox"
                    checked={visible[index]}
                    onChange={() => switchLayer(index)}
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      {!onPick && (
        <div className="map-key">
          {categories.slice(0, sample ? 4 : 5).map((label, index) => (
            <button
              key={label}
              aria-pressed={visible[index]}
              onClick={() => switchLayer(index)}
            >
              <i style={{ background: hues[index] }} />
              {label}
              {!sample &&
                ` ${fa(points.filter((point) => groupOf(point.kind) === index).length)}`}
            </button>
          ))}
        </div>
      )}
      {failed && (
        <span className="tile-warning">
          نقشه در دسترس نیست؛ مختصات را بررسی کنید.
        </span>
      )}
      <div className="attribution" dir="ltr">
        {sample && "OpenFreeMap · OpenMapTiles · "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
    </div>
  );
}
