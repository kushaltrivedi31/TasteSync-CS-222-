import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loader = vi.hoisted(() => ({
  setOptions: vi.fn(),
  importLibrary: vi.fn(async (name: string) => {
    if (name === "maps") return { Map: "MapClass" };
    if (name === "core") return { LatLngBounds: "BoundsClass" };
    if (name === "marker") return { AdvancedMarkerElement: "MarkerClass", PinElement: "PinClass" };
    throw new Error(`unexpected library ${name}`);
  }),
}));

vi.mock("@googlemaps/js-api-loader", () => loader);

// A fresh module per test, because the loader remembers the configured key.
async function freshModule() {
  vi.resetModules();
  return import("../src/maps/googleMaps");
}

beforeEach(() => {
  loader.setOptions.mockClear();
  loader.importLibrary.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getMapsConfig", () => {
  it("reads the public browser key and map ID from Vite env vars, trimmed", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "  browser-key  ");
    vi.stubEnv("VITE_GOOGLE_MAPS_MAP_ID", " my-map ");
    const { getMapsConfig } = await freshModule();
    expect(getMapsConfig()).toEqual({ apiKey: "browser-key", mapId: "my-map" });
  });

  it("treats a blank key as missing and falls back to Google's DEMO_MAP_ID", async () => {
    vi.stubEnv("VITE_GOOGLE_MAPS_API_KEY", "   ");
    vi.stubEnv("VITE_GOOGLE_MAPS_MAP_ID", "");
    const { getMapsConfig } = await freshModule();
    expect(getMapsConfig()).toEqual({ apiKey: undefined, mapId: "DEMO_MAP_ID" });
  });
});

describe("loadMapsLibraries", () => {
  it("configures the documented loader once and returns the classes the map needs", async () => {
    const { loadMapsLibraries } = await freshModule();

    const libraries = await loadMapsLibraries("browser-key");
    await loadMapsLibraries("browser-key");

    expect(loader.setOptions).toHaveBeenCalledTimes(1);
    expect(loader.setOptions).toHaveBeenCalledWith({ key: "browser-key", v: "weekly" });
    expect(loader.importLibrary.mock.calls.map(([name]) => name).sort()).toEqual([
      "core",
      "core",
      "maps",
      "maps",
      "marker",
      "marker",
    ]);
    expect(libraries).toEqual({
      Map: "MapClass",
      LatLngBounds: "BoundsClass",
      AdvancedMarkerElement: "MarkerClass",
      PinElement: "PinClass",
    });
  });

  it("passes loading failures to the caller", async () => {
    const { loadMapsLibraries } = await freshModule();
    loader.importLibrary.mockRejectedValueOnce(new Error("network"));
    await expect(loadMapsLibraries("browser-key")).rejects.toThrow("network");
  });
});

describe("onMapsAuthFailure", () => {
  it("registers Google's gm_authFailure hook and removes only its own callback", async () => {
    const { onMapsAuthFailure } = await freshModule();
    const first = vi.fn();
    const unsubscribeFirst = onMapsAuthFailure(first);
    window.gm_authFailure?.();
    expect(first).toHaveBeenCalledTimes(1);

    const second = vi.fn();
    const unsubscribeSecond = onMapsAuthFailure(second);
    unsubscribeFirst();
    expect(window.gm_authFailure).toBe(second);

    unsubscribeSecond();
    expect(window.gm_authFailure).toBeUndefined();
  });
});
