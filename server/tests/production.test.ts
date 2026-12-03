import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ApiErrorResponse } from "../../shared/moods.js";
import { createApp } from "../src/app.js";

let clientDir: string;

beforeAll(() => {
  // A stand-in for client/dist, shaped like Vite's build output.
  clientDir = mkdtempSync(path.join(tmpdir(), "tastesync-client-"));
  writeFileSync(path.join(clientDir, "index.html"), "<!doctype html><title>TasteSync</title>");
  mkdirSync(path.join(clientDir, "assets"));
  writeFileSync(path.join(clientDir, "assets", "index-abc123.js"), "console.log('app');");
});

afterAll(() => {
  rmSync(clientDir, { recursive: true, force: true });
});

describe("serving the built web app", () => {
  it("serves the page at / and asks browsers to revalidate it", async () => {
    const res = await request(createApp({ clientDir })).get("/");
    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain("<title>TasteSync</title>");
    expect(res.headers["cache-control"]).toBe("no-cache");
  });

  it("serves content-hashed assets with a long cache lifetime", async () => {
    const res = await request(createApp({ clientDir })).get("/assets/index-abc123.js");
    expect(res.status).toBe(200);
    expect(res.text).toContain("console.log");
    expect(res.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  });

  it("falls back to the page for other paths, so links and refreshes work", async () => {
    const res = await request(createApp({ clientDir })).get("/some/page");
    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>TasteSync</title>");
  });

  it("returns 404 instead of the page for missing files", async () => {
    const res = await request(createApp({ clientDir })).get("/assets/missing.js");
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("<title>TasteSync</title>");
  });

  it("keeps API routes and JSON errors working", async () => {
    const app = createApp({ clientDir });
    expect((await request(app).get("/api/health")).body).toEqual({ status: "ok" });

    const missing = await request(app).get("/api/nope");
    expect(missing.status).toBe(404);
    expect((missing.body as ApiErrorResponse).error.code).toBe("NOT_FOUND");
  });

  it("doesn't answer non-GET requests with the page", async () => {
    const res = await request(createApp({ clientDir })).post("/some/page");
    expect(res.status).toBe(404);
  });

  it("serves only the API when no client folder is given", async () => {
    const res = await request(createApp()).get("/");
    expect(res.status).toBe(404);
  });
});

describe("trust proxy", () => {
  function appWithLimit(trustProxy?: number) {
    const fetchImpl = vi.fn(async () => Response.json({ places: [] }));
    return createApp({
      places: { apiKey: "k", fetchImpl },
      placesRateLimit: { windowMs: 60_000, max: 1 },
      trustProxy,
    });
  }

  function search(app: ReturnType<typeof createApp>, forwardedFor: string) {
    return request(app)
      .get("/api/places/search")
      .query({ cuisine: "ramen", city: "Chicago" })
      .set("X-Forwarded-For", forwardedFor);
  }

  it("rate limits each visitor separately behind a trusted proxy", async () => {
    const app = appWithLimit(1);
    expect((await search(app, "203.0.113.1")).status).toBe(200);
    expect((await search(app, "203.0.113.1")).status).toBe(429);
    expect((await search(app, "203.0.113.2")).status).toBe(200);
  });

  it("ignores X-Forwarded-For by default, so clients can't dodge the limit", async () => {
    const app = appWithLimit();
    expect((await search(app, "203.0.113.1")).status).toBe(200);
    expect((await search(app, "203.0.113.2")).status).toBe(429);
  });
});
