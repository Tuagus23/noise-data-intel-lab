"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type AuthState = {
  user: User | null;
  loading: boolean;
  configured: boolean;
  client: ReturnType<typeof getSupabaseBrowserClient>;
};

const AuthContext = createContext<AuthState>({ user: null, loading: true, configured: false, client: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(client));

  useEffect(() => {
    if (!client) return;
    let active = true;
    client.auth.getUser().then(({ data }) => {
      if (active) {
        setUser(data.user);
        setLoading(false);
      }
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);

  return <AuthContext.Provider value={{ user, loading, configured: Boolean(client), client }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
