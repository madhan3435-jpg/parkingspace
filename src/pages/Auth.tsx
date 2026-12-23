import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MainLayout } from "@/components/layout/MainLayout";
import { BrandMark } from "@/components/Brand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";


declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (config: { client_id: string; nonce: string; context: "signin"; auto_select: false; ux_mode: "popup"; callback: (response: { credential?: string }) => void }) => void;
      renderButton: (parent: HTMLElement, options: { type: "standard"; theme: "outline"; size: "large"; text: "continue_with"; shape: "rectangular"; width: number; logo_alignment: "left" }) => void;
      cancel: () => void;
    } } };
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

const loadGoogleIdentityScript = () => new Promise<void>((resolve, reject) => {
  if (window.google?.accounts?.id) return resolve();
  const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
  if (existing) {
    existing.addEventListener("load", () => resolve(), { once: true });
    existing.addEventListener("error", () => reject(new Error("Google Sign-In could not load.")), { once: true });
    return;
  }
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  script.defer = true;
  script.onload = () => resolve();
  script.onerror = () => reject(new Error("Google Sign-In could not load."));
  document.head.appendChild(script);
});

const createGoogleNonce = async () => {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const nonce = btoa(String.fromCharCode(...random));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  const hashedNonce = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { nonce, hashedNonce };
};

const Auth = () => {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const { user, roleLoading, signIn } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    const setupGoogleButton = async () => {
      if (!GOOGLE_CLIENT_ID || !googleButtonRef.current) return;
      try {
        await loadGoogleIdentityScript();
        if (cancelled || !googleButtonRef.current || !window.google?.accounts?.id) return;
        const { nonce, hashedNonce } = await createGoogleNonce();
        if (cancelled || !googleButtonRef.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashedNonce,
          context: "signin",
          auto_select: false,
          ux_mode: "popup",
          callback: async (response) => {
            try {
              if (!response.credential) throw new Error("Google did not return an identity token.");
              setGoogleLoading(true);
              const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: response.credential, nonce });
              if (error) throw error;
            } catch (error) {
              toast({ title: "Google sign-in failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
            } finally {
              setGoogleLoading(false);
            }
          },
        });
        googleButtonRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "rectangular",
          width: Math.min(360, Math.max(240, Math.floor(googleButtonRef.current.clientWidth))), logo_alignment: "left",
        });
      } catch (error) {
        if (!cancelled) toast({ title: "Google sign-in is unavailable", description: error instanceof Error ? error.message : "Please refresh and try again.", variant: "destructive" });
      }
    };
    void setupGoogleButton();
    return () => {
      cancelled = true;
      window.google?.accounts?.id.cancel();
    };
  }, [toast]);

  const handleEmailSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmailLoading(true);
    const identifier = emailOrUsername.trim();
    const email = identifier.toLowerCase() === "admin123" ? "test@gmail.com" : identifier;
    try {
      const { error } = await signIn(email, password);
      if (error) {
        toast({ title: "Sign-in failed", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Sign-in failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setEmailLoading(false);
    }
  };

  useEffect(() => {
    if (!user || roleLoading) return;
    const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const back = from?.pathname && !["/auth", "/login", "/signup"].includes(from.pathname)
      ? `${from.pathname}${from.search ?? ""}`
      : "/";
    navigate(back, { replace: true });
  }, [user, roleLoading, navigate, location.state]);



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
            <form onSubmit={handleEmailSignIn} className="space-y-3" aria-label="Sign in with email and password">
              <div className="space-y-1.5">
                <Label htmlFor="login-identifier">Email or username</Label>
                <Input id="login-identifier" type="text" autoComplete="username" placeholder="Email address or admin username" value={emailOrUsername} onChange={(event) => setEmailOrUsername(event.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <Input id="login-password" type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={emailLoading || googleLoading}>
                {emailLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                Sign in with email
              </Button>
            </form>\n\n            <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><span>OR</span><span className="h-px flex-1 bg-border" /></div>\n\n            <div className="relative w-full min-h-12 flex items-center justify-center" aria-label="Continue with Google">
              <div ref={googleButtonRef} className="w-full flex justify-center" />
              {googleLoading && <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/70 pointer-events-none"><Loader2 className="h-5 w-5 animate-spin" /></div>}
            </div>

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
