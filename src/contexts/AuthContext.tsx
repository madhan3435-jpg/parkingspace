import React, { createContext, useContext, useEffect, useState } from "react";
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
  isFirstLogin: boolean;
  signUp: (email: string, password: string, fullName: string, phone: string) => Promise<{ error: Error | null; needsConfirmation?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateProfile: (data: { full_name?: string; phone?: string }) => Promise<{ error: Error | null }>;
  setPreferredRole: (role: "driver" | "owner") => Promise<{ error: Error | null }>;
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
  const [isFirstLogin, setIsFirstLogin] = useState(false);

  const fetchUserRole = async (userId: string) => {
    try {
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
        .select("preferred_role, is_first_login")
        .eq("user_id", userId)
        .single();

      if (error || !data) {
        return { preferredRole: null, isFirstLogin: true };
      }

      return {
        preferredRole: data.preferred_role as "driver" | "owner" | null,
        isFirstLogin: data.is_first_login ?? true
      };
    } catch (error) {
      console.error("Error fetching preferred role:", error);
      return { preferredRole: null, isFirstLogin: true };
    }
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          setTimeout(async () => {
            const userRole = await fetchUserRole(session.user.id);
            setRole(userRole);
            
            const { preferredRole: prefRole, isFirstLogin: firstLogin } = await fetchPreferredRole(session.user.id);
            setPreferredRoleState(prefRole);
            setIsFirstLogin(firstLogin);
          }, 0);
        } else {
          setRole(null);
          setIsFounder(false);
          setPreferredRoleState(null);
          setIsFirstLogin(false);
        }
        setLoading(false);
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        fetchUserRole(session.user.id).then(setRole);
        fetchPreferredRole(session.user.id).then(({ preferredRole: prefRole, isFirstLogin: firstLogin }) => {
          setPreferredRoleState(prefRole);
          setIsFirstLogin(firstLogin);
        });
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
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

      // Update user_roles table
      const { error: roleError } = await supabase
        .from("user_roles")
        .update({ role: newRole })
        .eq("user_id", user.id);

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
    setUser(null);
    setSession(null);
    setRole(null);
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
        isFirstLogin,
        signUp,
        signIn,
        signOut,
        updateProfile,
        setPreferredRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
