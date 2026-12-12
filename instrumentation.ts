/**
 * Server instrumentation — runs once when a Next.js server instance starts.
 *
 * In Azure the App Service sets APPLICATIONINSIGHTS_CONNECTION_STRING. When it
 * is present we start the Azure Monitor OpenTelemetry distro so incoming
 * requests, outgoing dependencies (Postgres, fetch) and server exceptions show
 * up in Application Insights. Locally and in tests the variable is unset, so
 * nothing is started and there is no overhead.
 */

import type { Instrumentation } from "next";

export async function register() {
  // The distro uses Node-only APIs; the edge runtime (proxy.ts) skips it.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) return;

  // Aliased: despite the "use" prefix this is not a React hook.
  const { useAzureMonitor: startAzureMonitor } = await import("@azure/monitor-opentelemetry");
  startAzureMonitor();
}

/**
 * Called by Next.js for every uncaught server error (render, route handler,
 * server action, proxy). We write it to the structured log and attach it to
 * the active trace span so Application Insights records it as an exception
 * linked to the failing request.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { logger } = await import("@/lib/logger");
  logger.error("Unhandled server error", {
    module: "instrumentation",
    event: "server.request_error",
    method: request.method,
    // Drop the query string: it can carry user input we must not log.
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
    error,
  });

  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { trace } = await import("@opentelemetry/api");
    trace.getActiveSpan()?.recordException(error instanceof Error ? error : String(error));
  }
};
