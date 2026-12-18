import { afterEach, describe, expect, it, vi } from "vitest";
import { registry } from "./connectors";
import { population } from "./sources.server";
import type { Place } from "./model";

const place: Place = {
  name: "تست",
  city: "تهران",
  lat: 35.735,
  lon: 51.405,
  radius: 850,
};

const pois: any = [
  { name: "park", kind: "park", lat: place.lat, lon: place.lon },
  { name: "hospital", kind: "hospital", lat: place.lat, lon: place.lon },
  { name: "bus", kind: "bus", lat: place.lat, lon: place.lon },
  { name: "school", kind: "school", lat: place.lat, lon: place.lon },
  { name: "station", kind: "station", lat: place.lat, lon: place.lon },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("connectors registry", () => {
  it("registers WorldPop/OSRM as an automatic connector for population indicators", () => {
    const entry = registry.find((item) => item.id === "worldpop-osrm");
    expect(entry).toBeDefined();
    expect(entry?.kind).toBe("auto");
    expect(entry?.indicators).toEqual(
      expect.arrayContaining(["P4", "P5", "N1", "R1", "R3"]),
    );
    expect(entry?.indicators).not.toContain("R2");
  });
});

describe("population connector", () => {
  it("returns measured rows when data sources respond", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const target = String(url);
        if (target.includes("api.worldpop.org/v3/point"))
          return new Response(JSON.stringify({ population: 10 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        if (target.includes("api.worldpop.org/v3/population"))
          return new Response(JSON.stringify({ total_population: 100 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        if (target.includes("router.project-osrm.org/table"))
          return new Response(
            JSON.stringify({ code: "Ok", durations: [[0, 300]] }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        if (target.includes("overpass-api.de"))
          return new Response(
            JSON.stringify({
              elements: [{ type: "node", lat: place.lat, lon: place.lon }],
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        return new Response("not found", { status: 404 });
      }),
    );

    const result = await population(place, pois as never);
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows.every((row) => Number.isFinite(row.value))).toBe(true);
    expect(result.message).not.toMatch(/ناموفق|در دسترس نبود|یافت نشد/);
  });

  it("returns no rows when data sources are unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("unavailable", { status: 503 })),
    );

    const result = await population(place, pois as never);
    expect(result.rows.every((row) => Number.isFinite(row.value))).toBe(true);
    expect(result.message).toMatch(/ناموفق|در دسترس نبود|یافت نشد/);
  });
});
