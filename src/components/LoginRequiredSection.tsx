import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface LoginRequiredSectionProps {
  title?: string;
  message?: string;
  children: React.ReactNode;
  className?: string;
}

export const LoginRequiredSection = ({
  title = "Login Required",
  message = "Sign in to view this information",
  children,
  className = "",
}: LoginRequiredSectionProps) => {
  const { user } = useAuth();

  if (user) return <>{children}</>;

  return (
    <div className={`p-4 border rounded-lg text-center bg-muted/30 ${className}`}>
      <Lock className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />
      <p className="font-medium mb-1">{title}</p>
      <p className="text-sm text-muted-foreground mb-3">{message}</p>
      <Button size="sm" asChild>
        <Link to="/login">Login</Link>
      </Button>
    </div>
  );
};
