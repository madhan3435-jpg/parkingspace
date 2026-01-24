import React, { createContext, useContext, useEffect, useState } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AppRole = "admin" | "driver" | "owner";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  preferredRole: "driver" | "owner" | null;
  loading: boolean;
  isFirstLogin: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  sendOtp: (phone: string) => Promise<{ error: Error | null; isNew?: boolean }>;
  verifyOtp: (phone: string, otp: string) => Promise<{ error: Error | null; needsName?: boolean }>;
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
  const [preferredRole, setPreferredRoleState] = useState<"driver" | "owner" | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFirstLogin, setIsFirstLogin] = useState(false);

  const fetchUserRole = async (userId: string) => {
    try {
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

  const signUp = async (email: string, password: string, fullName: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: fullName },
        },
      });

      if (error) return { error };

      if (data.user) {
        await supabase.from("user_roles").insert({ user_id: data.user.id, role: 'driver' });
      }

      return { error: null };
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

  const sendOtp = async (phone: string) => {
    try {
      // Check if user exists with this phone
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("phone", phone)
        .single();

      const isNew = !existingProfile;

      // Use Supabase phone auth
      const { error } = await supabase.auth.signInWithOtp({
        phone,
        options: {
          channel: 'sms',
        },
      });

      if (error) return { error, isNew };
      return { error: null, isNew };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const verifyOtp = async (phone: string, otp: string) => {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone,
        token: otp,
        type: 'sms',
      });

      if (error) return { error };

      if (data.user) {
        // Check if profile exists and has a name
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, is_first_login")
          .eq("user_id", data.user.id)
          .single();

        const needsName = !profile?.full_name;
        
        // Create role if doesn't exist
        const { data: existingRole } = await supabase
          .from("user_roles")
          .select("id")
          .eq("user_id", data.user.id)
          .single();

        if (!existingRole) {
          await supabase.from("user_roles").insert({ user_id: data.user.id, role: 'driver' });
        }

        // Update phone in profile
        await supabase
          .from("profiles")
          .update({ phone, phone_verified: true })
          .eq("user_id", data.user.id);

        return { error: null, needsName };
      }

      return { error: null, needsName: false };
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
    setPreferredRoleState(null);
    setIsFirstLogin(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        preferredRole,
        loading,
        isFirstLogin,
        signUp,
        signIn,
        signOut,
        sendOtp,
        verifyOtp,
        updateProfile,
        setPreferredRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
