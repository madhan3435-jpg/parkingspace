import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";
import { isPhoneLoginEmail } from "@/lib/phoneLogin";

type AppRole = "admin" | "driver" | "owner";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  /** Founder: has every admin right and sees the founder summary */
  isFounder: boolean;
  preferredRole: "driver" | "owner" | null;
  loading: boolean;
  /** true until the role of the logged-in person is known (admin pages wait for this) */
  roleLoading: boolean;
  isFirstLogin: boolean;
  /** Name from the Profile page (used for "Good morning, Madhan") */
  profileName: string | null;
  signUp: (email: string, password: string, fullName: string, phone: string) => Promise<{ error: Error | null; needsConfirmation?: boolean }>;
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
  const [profileName, setProfileName] = useState<string | null>(null);
  const [isFirstLogin, setIsFirstLogin] = useState(false);
  const [roleLoading, setRoleLoading] = useState(false);
  // The account whose role and profile are loaded (or loading) right now
  const loadedFor = useRef<string | null>(null);

  const fetchUserRole = async (userId: string) => {
    try {
      // Account check at login: a missing profile or role is put back, and the
      // founder's admin role is restored. Harmless if the database function
      // is not installed yet.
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
        .select("preferred_role, is_first_login, full_name, closed_at")
        .eq("user_id", userId)
        .single();

      if (error || !data) {
        return { preferredRole: null, isFirstLogin: true, fullName: null, closed: false };
      }

      const row = data as unknown as { preferred_role: string | null; is_first_login: boolean | null; full_name: string | null; closed_at: string | null };
      return {
        preferredRole: row.preferred_role as "driver" | "owner" | null,
        isFirstLogin: row.is_first_login ?? true,
        fullName: row.full_name,
        closed: !!row.closed_at,
      };
    } catch (error) {
      console.error("Error fetching preferred role:", error);
      return { preferredRole: null, isFirstLogin: true, fullName: null, closed: false };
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

      const { preferredRole: prefRole, isFirstLogin: firstLogin, fullName, closed } = await fetchPreferredRole(userId);
      if (loadedFor.current !== userId) return;
      // A closed account never stays logged in
      if (closed) { await supabase.auth.signOut(); return; }
      setPreferredRoleState(prefRole);
      setIsFirstLogin(firstLogin);
      setProfileName(fullName);
    } finally {
      if (loadedFor.current === userId) setRoleLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const apply = (next: Session | null, event?: string) => {
      setSession(next);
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
        // Outside the auth callback, as Supabase asks.
        // Once a real email is confirmed, send the one-time success email.
        // The Edge Function records delivery by user ID, so tab focus and repeat
        // logins cannot send duplicate messages.
        setTimeout(() => {
          loadAccount(id);
          if (next.user.email_confirmed_at && !isPhoneLoginEmail(next.user.email)) {
            void supabase.functions.invoke("email-verified-notification").then(({ error }) => {
              if (error) console.error("Email verification confirmation could not be sent:", error.message);
            });
          }
        }, 0);
      } else {
        loadedFor.current = null;
        setRole(null);
        setIsFounder(false);
        setPreferredRoleState(null);
        setIsFirstLogin(false);
        setProfileName(null);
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

  const refreshProfile = useCallback(async () => {
    const id = loadedFor.current;
    if (!id) return;
    const { fullName } = await fetchPreferredRole(id);
    if (loadedFor.current === id) setProfileName(fullName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signUp = async (email: string, password: string, fullName: string, phone: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          // handle_new_user() copies these into the profiles table
          data: { full_name: fullName, phone },
        },
      });

      if (error) return { error };

      // The "driver" role is added by the handle_new_user() database trigger.
      // If Supabase "Confirm email" is ON, there is no session until the link is clicked.
      return { error: null, needsConfirmation: !data.session };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error };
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
        roleLoading,
        isFirstLogin,
        profileName,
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
