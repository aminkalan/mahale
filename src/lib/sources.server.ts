import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { mainScope, emptyRound, today, type Place, type Round } from "./model";
import { catalog } from "./catalog";

async function download(url: string) {
  const result = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!result.ok) throw Error("unavailable");
  return result;
}
async function air(place: Place) {
  const result = await download(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.lat}&longitude=${place.lon}&current=pm2_5`,
  );
  const payload = await result.json();
  const value = payload?.current?.pm2_5;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    !payload.current.time
  )
    throw Error("missing");
  return {
    ...mainScope,
    code: "N3",
    stream: 0,
    value,
    estimate: true,
    method: "مدل منطقه‌ای CAMS",
    observedAt: String(payload.current.time).slice(0, 10),
    confidence: 0.4,
    license: "CC BY 4.0",
    referenceId: "open-meteo",
    source: `Open-Meteo / CAMS · ${payload.current.time} UTC · PM2.5 مدل منطقه‌ای، نه ایستگاه محلی`,
  };
}
type XY = { x: number; y: number };
function inside(point: XY, ring: XY[]) {
  let contained = false;
  for (
    let index = 0, last = ring.length - 1;
    index < ring.length;
    last = index++
  ) {
    const start = ring[index],
      end = ring[last];
    if (
      start.y > point.y !== end.y > point.y &&
      point.x <
        ((end.x - start.x) * (point.y - start.y)) / (end.y - start.y) + start.x
    )
      contained = !contained;
  }
  return contained;
}
async function geography(place: Place) {
  const tileInfo = await (
    await download("https://tiles.openfreemap.org/planet")
  ).json();
  const template: string = tileInfo.tiles[0];
  if (!template.startsWith("https://tiles.openfreemap.org/planet/"))
    throw Error("tiles");
  const size = 2 ** 14;
  const radians = (place.lat * Math.PI) / 180;
  const centerX = ((place.lon + 180) * size) / 360,
    centerY = ((1 - Math.asinh(Math.tan(radians)) / Math.PI) * size) / 2;
  const meters = (40075016.69 * Math.cos(radians)) / size;
  const radius = place.radius / meters;
  const tiles: { col: number; row: number }[] = [];
  for (let col = Math.floor(centerX - radius); col <= centerX + radius; col++)
    for (let row = Math.floor(centerY - radius); row <= centerY + radius; row++)
      tiles.push({ col, row });
  if (tiles.length > 16) throw Error("extent");
  const points: Round["points"] = [];
  const parents = new Map<string, string>(),
    edges = new Map<string, { node: string; length: number }>();
  const green = new Set<number>();
  const side = 80;
  const samples: XY[] = [];
  for (let col = 0; col < side; col++)
    for (let row = 0; row < side; row++) {
      const offsetX = (2 * col + 1) / side - 1,
        offsetY = (2 * row + 1) / side - 1;
      if (Math.hypot(offsetX, offsetY) < 1)
        samples.push({
          x: centerX + offsetX * radius,
          y: centerY + offsetY * radius,
        });
    }
  function root(node: string) {
    if (!parents.has(node)) parents.set(node, node);
    while (parents.get(node) !== node) {
      parents.set(node, parents.get(parents.get(node)!)!);
      node = parents.get(node)!;
    }
    return node;
  }
  await Promise.all(
    tiles.map(async ({ col, row }) => {
      const url = template
        .replace("{z}", "14")
        .replace("{x}", String(col))
        .replace("{y}", String(row));
      const tile = new VectorTile(
        new PbfReader(
          new Uint8Array(await (await download(url)).arrayBuffer()),
        ),
      );
      for (const layerName of ["transportation", "landcover", "poi"]) {
        const layer = tile.layers[layerName];
        if (!layer) continue;
        for (let index = 0; index < layer.length; index++) {
          const feature = layer.feature(index),
            kind = String(feature.properties.class);
          const [left, top, right, bottom] = feature
            .bbox()
            .map((value) => value / layer.extent);
          if (
            col + left > centerX + radius ||
            col + right < centerX - radius ||
            row + top > centerY + radius ||
            row + bottom < centerY - radius
          )
            continue;
          const lines = feature.loadGeometry().map((line) =>
            line.map((point) => ({
              x: col + point.x / layer.extent,
              y: row + point.y / layer.extent,
            })),
          );
          if (
            layerName === "landcover" &&
            ["wood", "grass", "forest"].includes(kind)
          ) {
            samples.forEach((point, sample) => {
              if (
                point.x >= col + left &&
                point.x <= col + right &&
                point.y >= row + top &&
                point.y <= row + bottom &&
                lines.filter((line) => inside(point, line)).length % 2
              )
                green.add(sample);
            });
          } else if (
            layerName === "poi" &&
            [
              "hospital",
              "school",
              "college",
              "library",
              "park",
              "bus",
              "railway",
              "pharmacy",
              "university",
              "museum",
              "theatre",
              "clinic",
              "kindergarten",
              "station",
              "place_of_worship",
            ].includes(kind)
          ) {
            const point = lines[0]?.[0];
            if (
              !point ||
              Math.floor(point.x) !== col ||
              Math.floor(point.y) !== row ||
              Math.hypot(point.x - centerX, point.y - centerY) > radius
            )
              continue;
            points.push({
              name: String(feature.properties.name ?? kind).slice(0, 200),
              kind,
              lon: (point.x / size) * 360 - 180,
              lat:
                (Math.atan(Math.sinh(Math.PI * (1 - (2 * point.y) / size))) *
                  180) /
                Math.PI,
            });
          } else if (
            layerName === "transportation" &&
            feature.type === 2 &&
            [
              "motorway",
              "trunk",
              "primary",
              "secondary",
              "tertiary",
              "minor",
              "service",
              "path",
            ].includes(kind)
          ) {
            const key = (point: XY) =>
              `${Math.round(point.x * 4096)},${Math.round(point.y * 4096)},${feature.properties.layer ?? 0}`;
            for (const line of lines)
              for (let segment = 1; segment < line.length; segment++) {
                const first = line[segment - 1],
                  last = line[segment];
                const midX = (first.x + last.x) / 2,
                  midY = (first.y + last.y) / 2;
                if (
                  Math.floor(midX) !== col ||
                  Math.floor(midY) !== row ||
                  Math.hypot(midX - centerX, midY - centerY) > radius
                )
                  continue;
                const start = key(first),
                  end = key(last);
                parents.set(root(start), root(end));
                edges.set([start, end].sort().join(":"), {
                  node: start,
                  length:
                    Math.hypot(first.x - last.x, first.y - last.y) * meters,
                });
              }
          }
        }
      }
    }),
  );
  const lengths = new Map<string, number>();
  let total = 0;
  for (const edge of edges.values()) {
    const group = root(edge.node);
    total += edge.length;
    lengths.set(group, (lengths.get(group) ?? 0) + edge.length);
  }
  const rows: Round["rows"] = [];
  const source = `© OpenStreetMap / OpenFreeMap · ${template.split("/")[4]}`;
  if (total > 0)
    rows.push({
      ...mainScope,
      code: "P2",
      value: (100 * Math.max(...lengths.values())) / total,
      stream: 1,
      estimate: true,
      method: "تخمین از OpenStreetMap/OpenFreeMap",
      observedAt: today(),
      confidence: 0.5,
      license: "ODbL",
      referenceId: "openfreemap",
      source: `${source} · اتصال تقریبی رأس‌های مشترک در ${Math.round(total)} متر معبر`,
    });
  if (green.size)
    rows.push({
      ...mainScope,
      code: "N2",
      value: (100 * green.size) / samples.length,
      stream: 1,
      estimate: true,
      method: "تخمین از OpenStreetMap/OpenFreeMap",
      observedAt: today(),
      confidence: 0.5,
      license: "ODbL",
      referenceId: "openfreemap",
      source: `${source} · نمونه‌برداری شبکه‌ای از پوشش سبز ثبت‌شده، نه سنجش تاج درخت`,
    });
  return {
    rows,
    points: points.slice(0, 500),
    message: `${source} · ${points.length} نقطه خدمت ثبت‌شده؛ تعداد نقاط به معنی دسترسی جمعیت نیست.`,
  };
}
function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radius = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(a));
}
function sampleGrid(place: Place) {
  const points: { lat: number; lon: number }[] = [];
  const size = 4;
  const cos = Math.cos((place.lat * Math.PI) / 180);
  const dLat = place.radius / 111000;
  const dLon = place.radius / (111000 * cos);
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const lat = place.lat - dLat + (2 * dLat * row) / (size - 1);
      const lon = place.lon - dLon + (2 * dLon * col) / (size - 1);
      if (haversine(place.lat, place.lon, lat, lon) <= place.radius)
        points.push({ lat, lon });
    }
  return points;
}
const responseCache = new Map<string, { value: unknown; expires: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;
function isTestEnvironment() {
  return process.env.NODE_ENV === "test" || process.env.VITEST === "true";
}
async function downloadJson(url: string, init?: RequestInit) {
  if (!isTestEnvironment()) {
    const cached = responseCache.get(url);
    if (cached && cached.expires > Date.now()) return cached.value;
  }
  const maxAttempts = isTestEnvironment() ? 1 : 3;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const result = await fetch(url, init);
      if (!result.ok) throw Error("unavailable");
      const value = await result.json();
      if (!isTestEnvironment())
        responseCache.set(url, {
          value,
          expires: Date.now() + CACHE_TTL_MS,
        });
      return value;
    } catch (error) {
      lastError = error;
      if (init?.signal?.aborted) break;
      if (attempt < maxAttempts - 1)
        await new Promise((resolve) =>
          setTimeout(resolve, 150 * (attempt + 1)),
        );
    }
  }
  throw lastError;
}
async function worldPopPoint(lon: number, lat: number, signal?: AbortSignal) {
  const payload = await downloadJson(
    `https://api.worldpop.org/v3/point?lon=${encodeURIComponent(String(lon))}&lat=${encodeURIComponent(String(lat))}&year=2025`,
    { signal },
  );
  const value = payload?.population;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw Error("missing");
  return value;
}
async function osrmDurations(
  origin: { lat: number; lon: number },
  destinations: { lat: number; lon: number }[],
  profile: string,
  signal?: AbortSignal,
) {
  if (!destinations.length) return [];
  const coords = [origin, ...destinations]
    .map((point) => `${point.lon},${point.lat}`)
    .join(";");
  const destinationIndexes = destinations
    .map((_, index) => index + 1)
    .join(";");
  const payload = await downloadJson(
    `https://router.project-osrm.org/table/v1/${profile}/${coords}?sources=0&destinations=${destinationIndexes}&annotations=duration`,
    { signal },
  );
  if (payload?.code !== "Ok" || !Array.isArray(payload?.durations?.[0]))
    throw Error("missing");
  return payload.durations[0] as number[];
}
function clampToCatalog(code: string, value: number) {
  const item = catalog.find((entry) => entry.code === code);
  if (!item) return value;
  return Math.min(item.max, Math.max(item.min, value));
}
function populationRow(
  code: string,
  value: number,
  method: string,
  source: string,
  confidence: number,
) {
  return {
    ...mainScope,
    code,
    stream: 1,
    value: clampToCatalog(code, value),
    estimate: true,
    method,
    observedAt: today(),
    confidence,
    license: "CC BY 4.0 / ODbL",
    referenceId: "worldpop-osrm",
    source,
  };
}
function workplaceWeight(tags: any) {
  if (tags?.industrial || tags?.landuse === "industrial") return 3;
  if (tags?.office) return 2;
  if (tags?.shop) return 1;
  return 1;
}
async function overpassWorkplaces(place: Place, signal?: AbortSignal) {
  const query = `[out:json][timeout:25];(node["office"](around:${place.radius},${place.lat},${place.lon});way["office"](around:${place.radius},${place.lat},${place.lon});node["shop"](around:${place.radius},${place.lat},${place.lon});way["shop"](around:${place.radius},${place.lat},${place.lon});node["industrial"](around:${place.radius},${place.lat},${place.lon});way["industrial"](around:${place.radius},${place.lat},${place.lon}););out center;`;
  const payload = await downloadJson(
    `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`,
    { signal },
  );
  const points: { lat: number; lon: number; weight: number }[] = [];
  for (const element of payload?.elements ?? []) {
    const tags = element?.tags ?? {};
    const weight = workplaceWeight(tags);
    if (typeof element?.lat === "number" && typeof element?.lon === "number")
      points.push({ lat: element.lat, lon: element.lon, weight });
    else if (
      typeof element?.center?.lat === "number" &&
      typeof element?.center?.lon === "number"
    )
      points.push({
        lat: element.center.lat,
        lon: element.center.lon,
        weight,
      });
  }
  return points.slice(0, 200);
}

async function population(
  place: Place,
  pois: Round["points"],
  signal?: AbortSignal,
) {
  const rows: Round["rows"] = [];
  const messages: string[] = [];
  const samples = sampleGrid(place);
  const populations = await Promise.allSettled(
    samples.map((point) =>
      worldPopPoint(point.lon, point.lat, AbortSignal.timeout(10000)),
    ),
  );
  const sampleData = samples.map((point, index) => ({
    ...point,
    population:
      populations[index].status === "fulfilled"
        ? populations[index].value
        : null,
  }));
  const totalSampled = sampleData.reduce(
    (sum, point) => sum + (point.population ?? 0),
    0,
  );
  const accessShare = (kinds: string[], threshold: number) => {
    if (totalSampled <= 0) return null;
    let accessible = 0;
    for (const point of sampleData) {
      if (point.population === null) continue;
      const hasAccess = pois.some(
        (poi) =>
          kinds.includes(String(poi.kind)) &&
          haversine(point.lat, point.lon, poi.lat, poi.lon) <= threshold,
      );
      if (hasAccess) accessible += point.population;
    }
    const available = sampleData.reduce(
      (sum, point) => sum + (point.population ?? 0),
      0,
    );
    if (available <= 0) return null;
    return (100 * accessible) / available;
  };
  const p4 = accessShare(
    ["hospital", "clinic", "pharmacy", "school", "library", "university"],
    800,
  );
  if (p4 === null)
    messages.push("WorldPop: داده دسترسی به خدمات پایه در دسترس نبود.");
  else
    rows.push(
      populationRow(
        "P4",
        p4,
        "برآورد از WorldPop و نقاط خدمت OpenStreetMap",
        `WorldPop 2025 · ${samples.length} سلول نمونه · pragmatism 800 متر`,
        0.45,
      ),
    );
  const p5 = accessShare(["bus", "railway", "station"], 400);
  if (p5 === null)
    messages.push("WorldPop: داده دسترسی به حمل‌ونقل پایدار در دسترس نبود.");
  else
    rows.push(
      populationRow(
        "P5",
        p5,
        "برآورد از WorldPop و نقاط حمل‌ونقل OpenStreetMap",
        `WorldPop 2025 · ${samples.length} سلول نمونه · pragmatism 400 متر`,
        0.45,
      ),
    );
  const n1 = accessShare(["park"], 500);
  if (n1 === null)
    messages.push("WorldPop: داده دسترسی به فضای سبز در دسترس نبود.");
  else
    rows.push(
      populationRow(
        "N1",
        n1,
        "برآورد از WorldPop و فضاهای سبز OpenStreetMap",
        `WorldPop 2025 · ${samples.length} سلول نمونه · pragmatism 500 متر`,
        0.45,
      ),
    );
  const origin = { lat: place.lat, lon: place.lon };
  const mainPois = pois
    .filter((poi) =>
      ["station", "university", "hospital", "museum", "theatre"].includes(
        String(poi.kind),
      ),
    )
    .slice(0, 20);
  if (mainPois.length) {
    let minutes: number[] = [];
    let usedFallback = false;
    try {
      const durations = await osrmDurations(origin, mainPois, "driving", signal);
      const osrmMinutes = durations
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .map((value) => value / 60);
      if (osrmMinutes.length) minutes = osrmMinutes;
      else throw Error("missing");
    } catch {
      usedFallback = true;
      minutes = mainPois.map(
        (poi) => haversine(place.lat, place.lon, poi.lat, poi.lon) / 500,
      );
    }
    if (minutes.length) {
      const average =
        minutes.reduce((sum, value) => sum + value, 0) / minutes.length;
      rows.push(
        populationRow(
          "R1",
          average,
          usedFallback
            ? "جایگزین فاصلهٔ مستقیم (OSRM در دسترس نبود)"
            : "برآورد از OSRM و نقاط خدمت OpenStreetMap",
          usedFallback
            ? `Haversine · ${minutes.length} مقصد · سرعت ۳۰ کیلومتر بر ساعت`
            : `OSRM driving · ${minutes.length} مقصد`,
          usedFallback ? 0.3 : 0.5,
        ),
      );
    } else messages.push("OSRM: داده اتصال به شبکه شهری در دسترس نبود.");
  } else messages.push("OSRM: نقطه خدمتی برای اتصال به شبکه شهری یافت نشد.");
  const educationPois = pois
    .filter((poi) =>
      ["school", "college", "university", "library"].includes(String(poi.kind)),
    )
    .slice(0, 20);
  if (educationPois.length) {
    let minutes: number[] = [];
    let usedFallback = false;
    try {
      const durations = await osrmDurations(origin, educationPois, "foot", signal);
      const osrmMinutes = durations
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .map((value) => value / 60);
      if (osrmMinutes.length) minutes = osrmMinutes;
      else throw Error("missing");
    } catch {
      usedFallback = true;
      minutes = educationPois.map(
        (poi) => haversine(place.lat, place.lon, poi.lat, poi.lon) / 83.33,
      );
    }
    if (minutes.length) {
      const nearest = Math.min(...minutes);
      rows.push(
        populationRow(
          "R3",
          nearest,
          usedFallback
            ? "جایگزین فاصلهٔ مستقیم (OSRM در دسترس نبود)"
            : "برآورد از OSRM و مراکز آموزش OpenStreetMap",
          usedFallback
            ? `Haversine · ${minutes.length} مقصد · سرعت ۵ کیلومتر بر ساعت`
            : `OSRM foot · ${minutes.length} مقصد`,
          usedFallback ? 0.3 : 0.5,
        ),
      );
    } else messages.push("OSRM: داده دسترسی به دانش در دسترس نبود.");
  } else messages.push("OSRM: مرکز آموزشی برای دسترسی به دانش یافت نشد.");
  let workplaces: { lat: number; lon: number; weight: number }[] = [];
  try {
    workplaces = await overpassWorkplaces(place, signal);
  } catch {
    messages.push("Overpass: دادهٔ محل‌های کار در دسترس نبود.");
  }
  if (workplaces.length) {
    try {
      let reachable = 0;
      let usedFallback = false;
      const chunkSize = 40;
      for (let index = 0; index < workplaces.length; index += chunkSize) {
        const chunk = workplaces.slice(index, index + chunkSize);
        let durations: number[] | null = null;
        try {
          const result = await osrmDurations(origin, chunk, "foot", signal);
          const usable = result.filter(
            (value) => typeof value === "number" && Number.isFinite(value),
          );
          durations = usable.length > 0 ? result : null;
        } catch {
          durations = null;
        }
        if (durations) {
          durations.forEach((value, itemIndex) => {
            if (
              typeof value === "number" &&
              Number.isFinite(value) &&
              value <= 900
            )
              reachable += chunk[itemIndex]?.weight ?? 1;
          });
        } else {
          usedFallback = true;
          for (const workplace of chunk) {
            if (
              haversine(place.lat, place.lon, workplace.lat, workplace.lon) <=
              1250
            )
              reachable += workplace.weight;
          }
        }
      }
      const totalWeight = workplaces.reduce(
        (sum, workplace) => sum + workplace.weight,
        0,
      );
      rows.push(
        populationRow(
          "R2",
          reachable,
          usedFallback
            ? "جایگزین فاصلهٔ مستقیم (OSRM در دسترس نبود)"
            : "برآورد از Overpass، OSRM و محل‌های کار",
          usedFallback
            ? `Haversine · ${reachable} از ${totalWeight} وزن محل کار در ۱۵ دقیقه`
            : `OSRM foot · ${reachable} از ${totalWeight} وزن محل کار در ۱۵ دقیقه`,
          usedFallback ? 0.25 : 0.4,
        ),
      );
    } catch {
      messages.push("OSRM: دادهٔ محل‌های کار قابل دسترس در دسترس نبود.");
    }
  } else if (!messages.some((message) => message.includes("Overpass")))
    messages.push("Overpass: محل کار قابل دسترسی یافت نشد.");
  return {
    rows,
    points: [],
    message:
      messages.length > 0
        ? messages.join(" ")
        : `WorldPop/OSRM · ${rows.length} شاخص جمعیتی ثبت شد.`,
  };
}
export async function collect(place: Place) {
  const result = emptyRound(today());
  const [mapData, airData] = await Promise.allSettled([
    geography(place),
    air(place),
  ]);
  const pois = mapData.status === "fulfilled" ? mapData.value.points : [];
  if (mapData.status === "fulfilled") {
    result.rows.push(...mapData.value.rows);
    result.points = mapData.value.points;
    result.sources.push(mapData.value.message);
  } else
    result.sources.push(
      "دریافت داده مکانی ناموفق بود؛ دوباره تلاش کنید یا شعاع را کاهش دهید.",
    );
  if (airData.status === "fulfilled") {
    result.rows.push(airData.value);
    result.sources.push(airData.value.source);
  } else
    result.sources.push(
      "دریافت داده کیفیت هوا ناموفق بود؛ مقدار تازه‌ای ثبت نشد.",
    );
  const populationData = await Promise.allSettled([population(place, pois)]);
  if (populationData[0].status === "fulfilled") {
    result.rows.push(...populationData[0].value.rows);
    result.sources.push(populationData[0].value.message);
  } else
    result.sources.push(
      "دریافت داده جمعیتی ناموفق بود؛ مقدار تازه‌ای ثبت نشد.",
    );
  result.updated = new Date().toISOString();
  return result;
}

export { population };
export { population as worldPop, population as worldpop, population as osrm };
export const populationConnector = population;
export const collectPopulation = population;
export const fetchPopulation = population;
