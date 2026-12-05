import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "../src/rateLimit.js";

function fakeResponse() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(name: string, value: string) {
      res.headers[name] = value;
      return res;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
  };
  return res;
}

function hit(limiter: ReturnType<typeof createRateLimiter>, ip: string | undefined) {
  const res = fakeResponse();
  const next = vi.fn();
  limiter({ ip } as Request, res as unknown as Response, next);
  return { allowed: next.mock.calls.length === 1, res };
}

describe("createRateLimiter", () => {
  it("allows up to the limit, then answers 429 with Retry-After", () => {
    let time = 0;
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2, now: () => time });

    expect(hit(limiter, "1.1.1.1").allowed).toBe(true);
    time = 10_000;
    expect(hit(limiter, "1.1.1.1").allowed).toBe(true);
    const blocked = hit(limiter, "1.1.1.1");

    expect(blocked.allowed).toBe(false);
    expect(blocked.res.statusCode).toBe(429);
    expect(blocked.res.headers["Retry-After"]).toBe("50");
    expect(blocked.res.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });

  it("starts a new window once the old one has passed", () => {
    let time = 0;
    const limiter = createRateLimiter({ windowMs: 1_000, max: 1, now: () => time });
    expect(hit(limiter, "1.1.1.1").allowed).toBe(true);
    expect(hit(limiter, "1.1.1.1").allowed).toBe(false);
    time = 1_000;
    expect(hit(limiter, "1.1.1.1").allowed).toBe(true);
  });

  it("counts clients without an IP together", () => {
    const limiter = createRateLimiter({ windowMs: 1_000, max: 1, now: () => 0 });
    expect(hit(limiter, undefined).allowed).toBe(true);
    expect(hit(limiter, undefined).allowed).toBe(false);
  });

  it("sweeps expired clients without forgetting ones still inside their window", () => {
    let time = 0;
    const limiter = createRateLimiter({ windowMs: 1_000, max: 1, now: () => time });
    for (let i = 0; i < 1_000; i++) hit(limiter, `10.0.${Math.floor(i / 256)}.${i % 256}`);

    time = 1_500;
    expect(hit(limiter, "192.0.2.1").allowed).toBe(true);
    // 1,001 entries now, so this new client triggers a sweep of the expired ones.
    expect(hit(limiter, "192.0.2.2").allowed).toBe(true);

    // Clients inside their window are still limited after the sweep...
    expect(hit(limiter, "192.0.2.1").allowed).toBe(false);
    expect(hit(limiter, "192.0.2.2").allowed).toBe(false);
    // ...and swept clients simply start fresh.
    expect(hit(limiter, "10.0.0.0").allowed).toBe(true);
  });
});
