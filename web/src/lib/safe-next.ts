// Resolve like the browser does (it reads "\" as "/" and drops tabs), then keep only same-origin paths.
export function safeNextPath(next: string | null, origin: string) {
  try {
    const url = new URL(next ?? "/", origin);
    if (url.origin === origin) return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    // Unparseable input falls through to the dashboard.
  }
  return "/";
}
