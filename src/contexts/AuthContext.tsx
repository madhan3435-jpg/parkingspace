import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";

type AppRole = "admin" | "driver" | "owner";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  /** Founder: has every admin right and sees the founder summary */
  isFounder: boolean;
  preferredRole: "driver" | "owner" | null;
  loading: boolean;
  isPasswordRecovery: boolean;
  /** true until the role of the logged-in person is known (admin pages wait for this) */
  roleLoading: boolean;
  isFirstLogin: boolean;
  /** Name from the Profile page (used for "Good morning, Madhan") */
  profileName: string | null;
  profilePhone: string | null;
  signUp: (email: string, password: string, fullName: string, phone: string, city: string, state: string) => Promise<{ error: Error | null; needsConfirmation?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateProfile: (data: { full_name?: string; phone?: string }) => Promise<{ error: Error | null }>;
  setPreferredRole: (role: "driver" | "owner") => Promise<{ error: Error | null }>;
  /** Reads the name from the profile again (after it is edited) */
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [isFounder, setIsFounder] = useState(false);
  const [preferredRole, setPreferredRoleState] = useState<"driver" | "owner" | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profilePhone, setProfilePhone] = useState<string | null>(null);
  const [isFirstLogin, setIsFirstLogin] = useState(false);
  const [roleLoading, setRoleLoading] = useState(false);
  // The account whose role and profile are loaded (or loading) right now
  const loadedFor = useRef<string | null>(null);

  const fetchUserRole = async (userId: string) => {
    try {
      // Account check at login: a missing profile or role is put back, and the
      // founder's admin role is restored. Harmless if the database function
      // is not installed yet.
      try { await rpc("expire_my_suspension"); } catch { /* older database */ }
      try { await rpc("ensure_my_account"); } catch { /* older database */ }

      // Founders always count as admin (checked in the database)
      const { data: founder } = await rpc("is_founder");
      setIsFounder(founder === true);
      if (founder === true) return "admin";

      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);

      if (error) {
        console.error("Error fetching user role:", error);
        return null;
      }
      
      if (!data || data.length === 0) return null;
      
      const roles = data.map(r => r.role as AppRole);
      if (roles.includes('admin')) return 'admin';
      if (roles.includes('owner')) return 'owner';
      return roles[0];
    } catch (error) {
      console.error("Error fetching user role:", error);
      return null;
    }
  };

  const fetchPreferredRole = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("preferred_role, is_first_login, full_name, phone, closed_at, is_blocked, blocked_until")
        .eq("user_id", userId)
        .single();

      if (error || !data) {
        return { preferredRole: null, isFirstLogin: true, fullName: null, phone: null, closed: false, suspended: false };
      }

      const row = data as unknown as { preferred_role: string | null; is_first_login: boolean | null; full_name: string | null; phone: string | null; closed_at: string | null; is_blocked: boolean | null; blocked_until: string | null };
      return {
        preferredRole: row.preferred_role as "driver" | "owner" | null,
        isFirstLogin: row.is_first_login ?? true,
        fullName: row.full_name,
        phone: row.phone,
        closed: !!row.closed_at,
        suspended: !!row.is_blocked && (!row.blocked_until || new Date(row.blocked_until).getTime() > Date.now()),
      };
    } catch (error) {
      console.error("Error fetching preferred role:", error);
      return { preferredRole: null, isFirstLogin: true, fullName: null, phone: null, closed: false };
    }
  };

  // Role and profile are read once per account, not on every auth event.
  // (Supabase sends "signed in" again each time the tab comes back into view.)
  const loadAccount = useCallback(async (userId: string) => {
    if (loadedFor.current === userId) return;
    loadedFor.current = userId;
    setRoleLoading(true);
    try {
      // Role first: it also repairs the account, so the profile read after it finds a record
      const userRole = await fetchUserRole(userId);
      if (loadedFor.current !== userId) return;
      setRole(userRole);

      const { preferredRole: prefRole, isFirstLogin: firstLogin, fullName, phone, closed, suspended } = await fetchPreferredRole(userId);
      if (loadedFor.current !== userId) return;
      // A closed account never stays logged in
      if (closed || suspended) { await supabase.auth.signOut(); return; }
      setPreferredRoleState(prefRole);
      setIsFirstLogin(firstLogin);
      setProfileName(fullName);
      setProfilePhone(phone);
    } finally {
      if (loadedFor.current === userId) setRoleLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const apply = (next: Session | null, event?: string) => {
      setSession(next);
      setIsPasswordRecovery(event === "PASSWORD_RECOVERY");
      // Keep the same user object while the same person is logged in, so pages
      // don't reload (and lose what was typed) when the tab comes back into view.
      setUser((prev) => {
        const nextUser = next?.user ?? null;
        if (prev && nextUser && prev.id === nextUser.id && event !== "USER_UPDATED") return prev;
        return nextUser;
      });

      if (next?.user) {
        const id = next.user.id;
        if (loadedFor.current !== id) setRoleLoading(true);
        // Keep account loading separate from email delivery. Supabase handles
        // the standard email-verification message; TPS sends no duplicate email.
        setTimeout(() => {
          loadAccount(id);
        }, 0);
      } else {
        loadedFor.current = null;
        setRole(null);
        setIsFounder(false);
        setPreferredRoleState(null);
        setIsFirstLogin(false);
        setProfileName(null);
        setProfilePhone(null);
        setRoleLoading(false);
      }
      // Initial loading is completed only after getSession() has resolved.
      // Auth events can fire before persisted storage has been fully restored;
      // ending loading here can redirect a signed-in user to /auth on refresh.
    };

    // Subscribe first so no auth changes are missed, but keep routes waiting
    // until the initial persisted session lookup has completed.
    let receivedAuthEvent = false;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      receivedAuthEvent = true;
      apply(session, event);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      // A listener event is newer than this storage lookup; never overwrite it.
      if (!receivedAuthEvent) apply(session);
      setLoading(false);
    }).catch((error) => {
      console.error("Could not restore login session:", error);
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadAccount]);

  // End an active session immediately when the Founder suspends this account.
  // The database also revokes refresh sessions and enforces suspension in RLS.
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel("account-suspension-" + user.id)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "profiles",
        filter: "user_id=eq." + user.id,
      }, (payload) => {
        const profile = payload.new as { is_blocked?: boolean | null; blocked_until?: string | null; closed_at?: string | null };
        const suspended = !!profile.is_blocked && (!profile.blocked_until || new Date(profile.blocked_until).getTime() > Date.now());
        if (suspended || profile.closed_at) void supabase.auth.signOut();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id]);

  const refreshProfile = useCallback(async () => {
    const id = loadedFor.current;
    if (!id) return;
    const { fullName, phone } = await fetchPreferredRole(id);
    if (loadedFor.current === id) {
      setProfileName(fullName);
      setProfilePhone(phone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signUp = async (email: string, password: string, fullName: string, phone: string, city: string, state: string) => {
    try {
      // TPS creates the account with email confirmation disabled at the account level.
      // Optional TPS email verification is handled separately from authentication.
      const { data, error } = await supabase.functions.invoke("tps-signup", {
        body: { email, password, fullName, phone, city, state },
      });
      if (error || data?.error || !data?.ok) {
        return { error: new Error(data?.error || error?.message || "Signup failed") };
      }

      // Create the normal client session immediately; no email link is required.
      const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({ email, password });
      if (loginError) return { error: loginError };
      if (loginData.user) { try { await rpc("record_my_login"); } catch { /* analytics must not block login */ } }
      return { error: null, needsConfirmation: false };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { error };
      if (data.user) {
        const { data: profile } = await supabase.from("profiles")
          .select("is_blocked, blocked_until, closed_at")
          .eq("user_id", data.user.id)
          .maybeSingle();
        const suspended = !!profile?.is_blocked && (!profile.blocked_until || new Date(profile.blocked_until).getTime() > Date.now());
        if (suspended || profile?.closed_at) {
          await supabase.auth.signOut();
          return { error: new Error("This account is temporarily suspended or closed. Please contact support@theparkingspace.in.") };
        }
      }
      if (data.user) { try { await rpc("record_my_login"); } catch { /* analytics must not block login */ } }
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const updateProfile = async (data: { full_name?: string; phone?: string }) => {
    try {
      if (!user) return { error: new Error("Not authenticated") };

      const { error } = await supabase
        .from("profiles")
        .update(data)
        .eq("user_id", user.id);

      return { error };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const setPreferredRole = async (newRole: "driver" | "owner") => {
    try {
      if (!user) return { error: new Error("Not authenticated") };

      // Prevent setting admin role from client - admin is backend-only
      if ((newRole as string) === "admin") {
        return { error: new Error("Cannot assign admin role") };
      }

      // Update preferred role in profile
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ preferred_role: newRole, is_first_login: false })
        .eq("user_id", user.id);

      if (profileError) return { error: profileError };

      // An admin keeps the admin role: only the preference above changes
      if (role === "admin") {
        setPreferredRoleState(newRole);
        setIsFirstLogin(false);
        return { error: null };
      }

      // Update user_roles table (never an admin row)
      const { error: roleError } = await supabase
        .from("user_roles")
        .update({ role: newRole })
        .eq("user_id", user.id)
        .neq("role", "admin");

      if (roleError) {
        // If update fails, try insert
        await supabase.from("user_roles").insert({ user_id: user.id, role: newRole });
      }

      setPreferredRoleState(newRole);
      setRole(newRole);
      setIsFirstLogin(false);

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    loadedFor.current = null;
    setUser(null);
    setSession(null);
    setRole(null);
    setRoleLoading(false);
    setProfileName(null);
    setProfilePhone(null);
    setIsFounder(false);
    setPreferredRoleState(null);
    setIsFirstLogin(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        isFounder,
        preferredRole,
        loading,
        isPasswordRecovery,
        roleLoading,
        isFirstLogin,
        profileName,
        profilePhone,
        signUp,
        signIn,
        signOut,
        updateProfile,
        setPreferredRole,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
