import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: ("admin" | "driver" | "owner")[];
  requiredPermission?: string;
}

export const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { user, role, loading, roleLoading, isFirstLogin } = useAuth();
  const location = useLocation();

  // Pages for certain roles (admin) wait until the role is known
  if (loading || (allowedRoles && user && roleLoading) || (requiredPermission && user && permissionAllowed === null)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // Redirect to role selection if first login (except for the select-role page itself)
  // One account does both (park and list), so nobody is sent to pick a role any more.
  void isFirstLogin;

  // No role, or the wrong one: never show the page
  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return <Navigate to="/" replace />;
  }

  if (requiredPermission && !isFounder && permissionAllowed !== true) return <Navigate to="/" replace />;\n\n  return <>{children}</>;
};
