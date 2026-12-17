import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { BrandMark } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";


declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (config: { client_id: string; nonce: string; context: "signin"; auto_select: false; callback: (response: { credential?: string }) => void }) => void;
      prompt: (callback?: (notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean; isDismissedMoment: () => boolean }) => void) => void;
    } } };
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

const loadGoogleIdentityScript = () => new Promise<void>((resolve, reject) => {
  if (window.google?.accounts?.id) return resolve();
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
  const googleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const googleAttemptRef = useRef(0);

  const finishGoogleAttempt = (attempt: number) => {
    if (googleAttemptRef.current !== attempt) return;
    if (googleTimeoutRef.current) clearTimeout(googleTimeoutRef.current);
    googleTimeoutRef.current = null;
    setGoogleLoading(false);
  };
  const { user, roleLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    // Clear any pending watchdog when this page is left or unmounted.
    return () => {
      googleAttemptRef.current += 1;
      if (googleTimeoutRef.current) clearTimeout(googleTimeoutRef.current);
      googleTimeoutRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!user || roleLoading) return;
    const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const back = from?.pathname && !["/auth", "/login", "/signup"].includes(from.pathname)
      ? `${from.pathname}${from.search ?? ""}`
      : "/";
    navigate(back, { replace: true });
  }, [user, roleLoading, navigate, location.state]);

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    if (!GOOGLE_CLIENT_ID) {
      toast({ title: "Google sign-in is not configured", description: "VITE_GOOGLE_CLIENT_ID is missing from the deployment environment.", variant: "destructive" });
      return;
    }

    const attempt = ++googleAttemptRef.current;
    setGoogleLoading(true);
    // Google Identity Services may fail to call its prompt callback on some
    // mobile browsers. Never leave the user with a permanently disabled button.
    googleTimeoutRef.current = setTimeout(() => {
      finishGoogleAttempt(attempt);
      toast({
        title: "Google sign-in timed out",
        description: "Google did not respond. Check your connection and try again, or use another sign-in method.",
        variant: "destructive",
      });
    }, 45000);

    try {
      await loadGoogleIdentityScript();
      if (googleAttemptRef.current !== attempt) return;
      if (!window.google?.accounts?.id) throw new Error("Google Sign-In did not initialize.");

      const { nonce, hashedNonce } = await createGoogleNonce();
      if (googleAttemptRef.current !== attempt) return;

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hashedNonce,
        context: "signin",
        auto_select: false,
        callback: async (response) => {
          if (googleAttemptRef.current !== attempt) return;
          try {
            if (!response.credential) throw new Error("Google did not return an identity token.");
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: response.credential, nonce });
            if (error) throw error;
          } catch (error) {
            finishGoogleAttempt(attempt);
            toast({ title: "Google sign-in failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
          }
        },
      });

      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment() || notification.isDismissedMoment()) {
          finishGoogleAttempt(attempt);
          toast({
            title: "Google sign-in was not opened",
            description: "Your browser did not display the Google sign-in prompt. Please try again or use another sign-in method.",
            variant: "destructive",
          });
        }
      });
    } catch (error) {
      finishGoogleAttempt(attempt);
      toast({ title: "Google sign-in is unavailable", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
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
