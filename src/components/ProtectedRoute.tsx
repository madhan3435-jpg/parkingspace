import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: ("admin" | "driver" | "owner")[];
}

export const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { user, role, loading, roleLoading, isFirstLogin, profilePhone } = useAuth();
  const location = useLocation();

  // Pages for certain roles (admin) wait until the role is known
  if (loading || (user && roleLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (!profilePhone?.trim() && location.pathname !== "/complete-profile") return <Navigate to="/complete-profile" state={{ from: location }} replace />;
  if (profilePhone?.trim() && location.pathname === "/complete-profile") return <Navigate to="/" replace />;

  // Redirect to role selection if first login (except for the select-role page itself)
  // One account does both (park and list), so nobody is sent to pick a role any more.
  void isFirstLogin;

  // No role, or the wrong one: never show the page
  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
