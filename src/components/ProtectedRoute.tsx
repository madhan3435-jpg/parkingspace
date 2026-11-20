import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: ("admin" | "driver" | "owner")[];
  requiredPermission?: string;
}

export const ProtectedRoute = ({ children, allowedRoles, requiredPermission }: ProtectedRouteProps) => {
  const { user, role, loading, roleLoading, isFirstLogin, isFounder } = useAuth();
  const location = useLocation();
  const [permissionAllowed, setPermissionAllowed] = useState<boolean | null>(requiredPermission ? null : true);

  useEffect(() => {
    let active = true;
    if (!requiredPermission || !user || isFounder) {
      setPermissionAllowed(true);
      return;
    }
    setPermissionAllowed(null);
    supabase.rpc("has_admin_permission" as never, { _permission: requiredPermission } as never).then(({ data, error }) => {
      if (active) setPermissionAllowed(!error && data === true);
    });
    return () => { active = false; };
  }, [requiredPermission, user, isFounder]);

  if (loading || (allowedRoles && user && roleLoading) || (requiredPermission && user && permissionAllowed === null)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" state={{ from: location }} replace />;
  void isFirstLogin;
  if (allowedRoles && (!role || !allowedRoles.includes(role))) return <Navigate to="/" replace />;
  if (requiredPermission && !isFounder && permissionAllowed !== true) return <Navigate to="/" replace />;
  return <>{children}</>;
};
