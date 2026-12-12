import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useAzureMonitor = vi.hoisted(() => vi.fn());
const recordException = vi.hoisted(() => vi.fn());
const logError = vi.hoisted(() => vi.fn());

vi.mock("@azure/monitor-opentelemetry", () => ({ useAzureMonitor }));
vi.mock("@opentelemetry/api", () => ({ trace: { getActiveSpan: () => ({ recordException }) } }));
vi.mock("@/lib/logger", () => ({ logger: { error: logError } }));

import { onRequestError, register } from "../instrumentation";

const ENV_KEYS = ["NEXT_RUNTIME", "APPLICATIONINSIGHTS_CONNECTION_STRING"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  vi.clearAllMocks();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("register", () => {
  it("starts Azure Monitor on the Node runtime when a connection string is set", async () => {
    // Given: the App Service environment
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.APPLICATIONINSIGHTS_CONNECTION_STRING = "InstrumentationKey=test";
    // When: the server starts
    await register();
    // Then: telemetry export is switched on
    expect(useAzureMonitor).toHaveBeenCalledTimes(1);
  });

  it("does nothing locally where no connection string is configured", async () => {
    // Given: a local Node server without App Insights
    process.env.NEXT_RUNTIME = "nodejs";
    delete process.env.APPLICATIONINSIGHTS_CONNECTION_STRING;
    // When: the server starts
    await register();
    // Then: no exporter is started
    expect(useAzureMonitor).not.toHaveBeenCalled();
  });

  it("skips the edge runtime even when configured", async () => {
    // Given: the edge runtime (proxy.ts)
    process.env.NEXT_RUNTIME = "edge";
    process.env.APPLICATIONINSIGHTS_CONNECTION_STRING = "InstrumentationKey=test";
    // When: the edge instance starts
    await register();
    // Then: the Node-only distro is not loaded
    expect(useAzureMonitor).not.toHaveBeenCalled();
  });
});

describe("onRequestError", () => {
  it("logs the error without the query string and records it on the active span", async () => {
    // Given: a server action that threw on the Node runtime
    process.env.NEXT_RUNTIME = "nodejs";
    const error = new Error("boom");
    // When: Next.js reports it
    await onRequestError(
      error,
      { path: "/habits?token=secret", method: "POST", headers: {} },
      { routerKind: "App Router", routePath: "/habits", routeType: "action", renderSource: undefined, revalidateReason: undefined },
    );
    // Then: the log carries the path only, and the span gets the exception
    expect(logError).toHaveBeenCalledWith(
      "Unhandled server error",
      expect.objectContaining({ path: "/habits", routeType: "action", error }),
    );
    expect(recordException).toHaveBeenCalledWith(error);
  });
});
