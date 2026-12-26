"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type AuthState = {
  user: User | null;
  profile: { username: string; full_name: string; role: "user" | "super_admin" } | null;
  loading: boolean;
  configured: boolean;
  kicked: boolean;
  kickNoticeReady: boolean;
  clearKickNotice: () => void;
  client: ReturnType<typeof getSupabaseBrowserClient>;
};

const kickedSessionKey = "meja-ukur-kicked-session";

const AuthContext = createContext<AuthState>({
  user: null,
  profile: null,
  loading: true,
  configured: false,
  kicked: false,
  kickNoticeReady: false,
  clearKickNotice: () => undefined,
  client: null,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthState["profile"]>(null);
  const [kicked, setKicked] = useState(false);
  const [kickNoticeReady, setKickNoticeReady] = useState(false);
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const [loading, setLoading] = useState(configured);

  const markKicked = useCallback(() => {
    try {
      window.sessionStorage.setItem(kickedSessionKey, "1");
    } catch {
      // Keep the notice available for the current render if storage is unavailable.
    }
    setKicked(true);
    setKickNoticeReady(true);
  }, []);

  const clearKickNotice = useCallback(() => {
    try {
      window.sessionStorage.removeItem(kickedSessionKey);
    } catch {
      // The notice can still be cleared from in-memory state.
    }
    setKicked(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setKicked(window.sessionStorage.getItem(kickedSessionKey) === "1");
      } catch {
        setKicked(false);
      }
      setKickNoticeReady(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!client) return;
    const supabase = client;
    let active = true;

    async function markIfCurrentSessionWasKicked() {
      try {
        const { data, error } = await supabase.rpc("was_current_session_kicked");
        if (active && !error && data === true) markKicked();
      } catch {
        // Session lookup can fail during a network outage; logout still proceeds.
      }
    }

    async function loadProfile(nextUser: User | null, attempt = 0) {
      if (!nextUser) {
        if (active) {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("username,full_name,role")
        .eq("user_id", nextUser.id)
        .maybeSingle();

      if (!active) return;
      if (error) {
        // A network or server hiccup is not a revoked session: keep it and retry.
        if (attempt < 3) {
          window.setTimeout(() => { if (active) void loadProfile(nextUser, attempt + 1); }, 3_000);
          return;
        }
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      if (!data) {
        // No visible profile row: not on the roster, or RLS hides it because the session was revoked.
        await markIfCurrentSessionWasKicked();
        if (!active) return;
        setUser(null);
        setProfile(null);
        setLoading(false);
        void supabase.auth.signOut({ scope: "local" });
        return;
      }

      setUser(nextUser);
      setProfile(data as AuthState["profile"]);
      setLoading(false);
    }

    supabase.auth.getUser()
      .then(({ data, error }) => {
        if (error) throw error;
        return loadProfile(data.user);
      })
      .catch(() => {
        if (active) {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Token can refresh when a background tab becomes active again. The user and
      // profile are unchanged, so keep the mounted dashboard and its local state.
      if (event === "TOKEN_REFRESHED") return;

      const nextUser = session?.user ?? null;
      if (nextUser) clearKickNotice();
      setLoading(Boolean(nextUser));
      window.setTimeout(() => { void loadProfile(nextUser); }, 0);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [clearKickNotice, client, markKicked]);

  useEffect(() => {
    if (!client || !user) return;
    const supabase = client;
    let active = true;

    async function sendHeartbeat() {
      const { data, error } = await supabase.rpc("heartbeat_user");
      if (active && !error && data === false) {
        try {
          const { data: wasKicked, error: kickCheckError } = await supabase.rpc("was_current_session_kicked");
          if (active && !kickCheckError && wasKicked === true) markKicked();
        } catch {
          // Local sign-out still prevents use of a revoked session.
        }
        await supabase.auth.signOut({ scope: "local" });
      }
    }

    void sendHeartbeat();
    const intervalId = window.setInterval(() => { void sendHeartbeat(); }, 15_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [client, markKicked, user]);

  return <AuthContext.Provider value={{ user, profile, loading, configured, kicked, kickNoticeReady, clearKickNotice, client }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
