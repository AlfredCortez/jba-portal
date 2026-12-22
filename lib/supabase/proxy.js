import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

// Runs before every page. Keeps the login fresh, and sends anyone
// who isn't logged in to the login page.
// The login page and the sign-in link's landing spot stay open to everyone.
const OPEN_PATHS = ["/login", "/auth"];
export async function updateSession(request) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Checks the login is real (not just a cookie someone typed in).
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);

  if (!isLoggedIn && !OPEN_PATHS.some((path) => request.nextUrl.pathname.startsWith(path))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Must be returned as it is, or the fresh login gets lost.
  return response;
}
