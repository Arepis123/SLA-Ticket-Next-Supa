import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages anyone can open without logging in.
const PUBLIC_PATHS = ["/login", "/forgot-password", "/auth/confirm"];

/**
 * Runs before every page (Next.js 16 calls this "proxy"; older versions
 * called it "middleware"). It does two things:
 *
 * 1. Refreshes the Supabase session, so an expired access token is renewed
 *    and the new cookies are sent back to the browser.
 * 2. Sends logged-out visitors to /login. This is only a convenience: the
 *    real protection is Row Level Security in the database, plus the checks
 *    in src/lib/auth.ts.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // Update the request too, so the page rendering after this sees
          // the refreshed session rather than the expired one.
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // Cache headers from Supabase, so a page with a fresh session is
          // never cached and shown to someone else.
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  // getClaims() verifies the login token and refreshes it if needed. Do not
  // put other code between createServerClient and this call.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  if (!loggedIn && !PUBLIC_PATHS.some((publicPath) => path.startsWith(publicPath))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Everything except Next.js internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
