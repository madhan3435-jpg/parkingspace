import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { BrandMark } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

const Auth = () => {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const { user, roleLoading, signIn } = useAuth();
  const location = useLocation();
  const isQaSignupRoute = location.pathname === "/signup";
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    if (!user || roleLoading) return;
    const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const back = from?.pathname && !["/auth", "/login", "/signup"].includes(from.pathname)
      ? `${from.pathname}${from.search ?? ""}`
      : "/";
    navigate(back, { replace: true });
  }, [user, roleLoading, navigate, location.state]);

  const handleEmailSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (isQaSignupRoute && normalizedEmail !== "admin123@gmail.com") {
      toast({ title: "Staging QA account only", description: "The signup test route accepts the designated QA email only.", variant: "destructive" });
      return;
    }
    setEmailLoading(true);
    const { error } = await signIn(normalizedEmail, password);
    setEmailLoading(false);
    if (error) {
      toast({ title: "Sign-in failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Signed in", description: "Your staging QA session is ready." });
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + "/auth",
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setGoogleLoading(false);
      toast({ title: "Google sign-in is unavailable", description: error.message, variant: "destructive" });
    }
  };

  return (
    <MainLayout hideFooter hideBottomNav>
      <div className="relative min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 overflow-hidden">
        <div className="absolute inset-0 grid-texture opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <Card className="relative w-full max-w-md rounded-3xl shadow-xl border-border/60">
          <CardHeader className="text-center pb-2 items-center">
            <div className="flex justify-center mb-4"><BrandMark size="lg" /></div>
            <CardTitle className="font-display text-2xl font-bold text-foreground">Welcome to TheParkingSpace</CardTitle>
            <CardDescription className="text-muted-foreground">Sign in or create your account.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-5">
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              {isQaSignupRoute && (
                <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
                  Staging QA access: this route accepts only the designated test email. Authentication is verified by Supabase.
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="auth-email">Email ID</Label>
                <Input id="auth-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Enter email ID" required maxLength={254} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="auth-password">Password</Label>
                <Input id="auth-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter password" required minLength={6} maxLength={128} />
              </div>
              <Button type="submit" className="w-full h-12 rounded-xl font-semibold text-base" disabled={emailLoading || googleLoading}>
                {emailLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Continue with email
              </Button>
            </form>

            <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />OR<span className="h-px flex-1 bg-border" /></div>
            <Button type="button" variant="outline" className="w-full h-12 rounded-xl font-semibold text-base" onClick={handleGoogleSignIn} disabled={googleLoading}>
              {googleLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (
                <svg className="mr-2 h-5 w-5" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z"/>
                  <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z"/>
                  <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8z"/>
                  <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3c1.6-4.9 6.1-8.5 11.4-8.5z"/>
                </svg>
              )}
              Continue with Google
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              By continuing, you agree to our{" "}
              <a href="/terms" className="text-primary hover:underline font-medium">Terms</a>{" "}and{" "}
              <a href="/privacy" className="text-primary hover:underline font-medium">Privacy Policy</a>.
            </p>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default Auth;
