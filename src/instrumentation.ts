import type { Instrumentation } from "next";
import { reportError } from "@/lib/monitoring";

/* Server errors go to Sentry when NEXT_PUBLIC_SENTRY_DSN is set. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  reportError(error, { path: request.path, method: request.method, route: context.routePath, kind: context.routeType });
};
