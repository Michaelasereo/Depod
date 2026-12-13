import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { STEP_COOKIE, readStep } from "@/lib/security/step-token";

/*
 * Keeps the Supabase session fresh and guards signed-in pages.
 * Signed-in pages need both a Supabase session and the second step on this device.
 * Pages still check again on the server (verifiedUser); this is the fast, optimistic check.
 */
const PROTECTED = ["/settings", "/home", "/projects", "/shared", "/m/", "/p/", "/new-team", "/invite/", "/billing/", "/try/save", "/oauth/authorize"];
const SECOND_STEP = ["/verify"];

export async function proxy(request: NextRequest) {
  // The MCP server and its OAuth endpoints (64) are called by apps with bearer tokens or none; no browser session to refresh.
  const p0 = request.nextUrl.pathname;
  if (p0.startsWith("/mcp") || p0.startsWith("/.well-known/") || p0 === "/oauth/token" || p0 === "/oauth/register") return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const path = request.nextUrl.pathname;

  const redirect = (to: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    // Keep the query: an agent's sign-in request (/oauth/authorize?…) must survive signing in.
    if ((to === "/sign-in" || to === "/auth/continue") && path !== "/") url.searchParams.set("next", path + request.nextUrl.search);
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  // The root is the marketing site (M1). Supabase falls back to it when a redirect URL isn't allowed: finish or report the sign-in.
  if (path === "/") {
    const q = request.nextUrl.searchParams;
    if (q.get("code")) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/callback";
      return NextResponse.redirect(url);
    }
    if (q.get("error")) {
      const url = request.nextUrl.clone();
      url.pathname = "/link-not-working";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return response;
  }

  const needsAuth = PROTECTED.some((p) => path.startsWith(p));
  const isStep = SECOND_STEP.some((p) => path.startsWith(p));
  if (!user && (needsAuth || isStep)) return redirect("/sign-in");
  if (user && needsAuth && !readStep(request.cookies.get(STEP_COOKIE)?.value, user.id, process.env.DEPOD_SECRET ?? "")) {
    return redirect("/auth/continue");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
