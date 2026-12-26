import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null | undefined;

function createEphemeralStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

function getTabStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return createEphemeralStorage();
  }
}

export function getSupabaseBrowserClient() {
  if (typeof window === "undefined") return null;
  if (browserClient !== undefined) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  browserClient = url && key
    ? createClient(url, key, {
      auth: {
        storage: getTabStorage(),
        persistSession: true,
        autoRefreshToken: true,
      },
    })
    : null;
  return browserClient;
}
