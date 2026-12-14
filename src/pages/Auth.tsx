import { useState, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import { useToast } from "@/hooks/use-toast";
import { firstName, timeGreeting } from "@/lib/greeting";
import { Loader2, Mail, Lock, User, ArrowRight, Phone, ChevronRight, Facebook } from "lucide-react";
import { normalizeIndianPhone, phoneSchema, PHONE_ERROR } from "@/lib/validation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrandMark } from "@/components/Brand";
import { supabase } from "@/integrations/supabase/client";
import { useAppSettings } from "@/hooks/useAppSettings";
import { AuthHelpDialog } from "@/components/AuthHelpDialog";
import { AI_ENABLED } from "@/lib/features";
import { looksLikePhone, phoneLoginEmail } from "@/lib/phoneLogin";
import { CityStateFields } from "@/components/CityStateFields";

const Auth = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<"login" | "signup">(location.pathname === "/signup" ? "signup" : "login");
  const [showSignupChoices, setShowSignupChoices] = useState(location.pathname === "/signup");
  const [lastError, setLastError] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const { settings } = useAppSettings();
  const phoneRequired = settings.requiredFields.profile_phone;
  
  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    if (user) {
      // After sign-up or login, everyone lands on the home screen.
      // (Admins can open Admin from the menu.)
      const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
      const back = from?.pathname && !["/auth", "/login", "/signup"].includes(from.pathname)
        ? `${from.pathname}${from.search ?? ""}`
        : "/";
      navigate(back, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navigate]);

  const handleFacebookSignIn = async () => {
    setGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "facebook",
      options: { redirectTo: window.location.origin + "/auth" },
    });
    if (error) {
      setGoogleLoading(false);
      toast({ title: "Facebook sign-up is unavailable", description: error.message, variant: "destructive" });
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/auth", queryParams: { prompt: "select_account" } },
    });
    if (error) {
      setGoogleLoading(false);
      toast({ title: "Google sign-in is unavailable", description: error.message, variant: "destructive" });
    }
  };

  const GoogleButton = () => (
    <Button type="button" variant="outline" className="w-full h-12 rounded-xl font-semibold text-base" onClick={handleGoogleSignIn} disabled={loading || googleLoading}>
      {googleLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <svg className="mr-2 h-5 w-5" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z"/>
        <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z"/>
        <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8z"/>
        <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.8 15.1l6.8 5.3c1.6-4.9 6.1-8.5 11.4-8.5z"/>
      </svg>}
      Continue with Google
    </Button>
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email.trim() || !password) {
      toast({
        title: "Missing Fields",
        description: "Enter your mobile number (or email) and password",
        variant: "destructive",
      });
      return;
    }

    // A mobile number logs in with its hidden login address
    const byPhone = looksLikePhone(email);
    if (byPhone && !phoneSchema.safeParse(normalizeIndianPhone(email)).success) {
      toast({ title: "Invalid Phone Number", description: PHONE_ERROR, variant: "destructive" });
      return;
    }
    const loginEmail = byPhone ? phoneLoginEmail(email) : email.trim();

    setLoading(true);
    const { error } = await signIn(loginEmail, password);
    
    if (error) {
      setLastError(error.message || "");
      toast({
        title: "Login Failed",
        description: /invalid login credentials/i.test(error.message || "")
          ? byPhone
            ? "Wrong mobile number or password. If you signed up with an email, log in with that email."
            : "Wrong email or password. If you signed up with only a mobile number, log in with that number."
          : error.message,
        variant: "destructive",
      });
    } else {
      setLastError("");
      // Greet by name ("Good evening, Madhan"), or stop a closed account
      const { data: { user: signedIn } } = await supabase.auth.getUser();
      const { data: prof } = signedIn
        ? await supabase.from("profiles").select("full_name, closed_at").eq("user_id", signedIn.id).maybeSingle()
        : { data: null };
      const p = prof as { full_name: string | null; closed_at: string | null } | null;
      if (p?.closed_at) {
        await supabase.auth.signOut();
        toast({ title: "This account was closed", description: "Sign up again to use TheParkingSpace.", variant: "destructive" });
      } else {
        const name = firstName(p?.full_name, signedIn?.email);
        toast({
          title: `${timeGreeting()}${name ? `, ${name}` : ""}! 👋`,
          description: "You're logged in.",
        });
      }
    }
    
    setLoading(false);
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast({ title: "Enter your email", description: "Type the email you signed up with.", variant: "destructive" });
      return;
    }
    if (looksLikePhone(email)) {
      toast({
        title: "Reset by SMS isn't available yet",
        description: "If you signed up with only a mobile number, email support@theparkingspace.in and we'll help you set a new password.",
      });
      return;
    }
    setLoading(true);
    const { error } = await supabase.functions.invoke("verified-email-password-recovery", {
      body: { email: email.trim().toLowerCase() },
    });
    setLoading(false);
    if (error) {
      toast({
        title: "Couldn't process the request",
        description: "Please try again later. If the issue continues, contact support@theparkingspace.in.",
        variant: "destructive",
      });
      return;
    }
    // The endpoint always returns the same response to prevent account/email enumeration.
    setResetSent(true);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Email is optional. Without it, the mobile number is how they log in.
    // Full name, mobile number and password are always required. Email stays optional.
    const mobileNeeded = true;
    if (!password || !fullName.trim() || fullName.trim().length < 2 || (mobileNeeded && !phone) || city.trim().length < 2 || state.trim().length < 2) {
      toast({
        title: "Missing Fields",
        description: fullName.trim().length < 2 ? "Please enter your full name" : !phone && mobileNeeded ? "Please enter your mobile number" : city.trim().length < 2 ? "Please enter your city" : state.trim().length < 2 ? "Please enter your state" : "Please choose a password",
        variant: "destructive",
      });
      return;
    }

    const normalizedPhone = normalizeIndianPhone(phone);
    if ((mobileNeeded || normalizedPhone) && !phoneSchema.safeParse(normalizedPhone).success) {
      toast({
        title: "Invalid Phone Number",
        description: PHONE_ERROR,
        variant: "destructive",
      });
      return;
    }

    if (password.length < 6) {
      toast({
        title: "Weak Password",
        description: "Password must be at least 6 characters",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    const signupEmail = email.trim() || phoneLoginEmail(normalizedPhone);
    const { error, needsConfirmation } = await signUp(signupEmail, password, fullName.trim(), normalizedPhone, city.trim(), state.trim());
    
    if (error) {
      const msg = error.message || "";
      setLastError(msg);
      const description = /weak|easy to guess|pwned/i.test(msg)
        ? "This password has appeared in data leaks and isn't safe. Try a longer, unique one — e.g. mix words, numbers and symbols."
        : /already registered|already exists/i.test(msg)
        ? email.trim()
          ? "An account with this email already exists. Please sign in instead."
          : "An account with this mobile number already exists. Please log in instead."
        : msg;
      toast({
        title: "Signup Failed",
        description,
        variant: "destructive",
      });
    } else {
      setLastError("");
      toast(
        needsConfirmation && !email.trim()
          ? {
              title: "Account created, but it needs switching on",
              description: "Sign-up with only a mobile number isn't fully set up yet. Please contact support@theparkingspace.in.",
            }
          : needsConfirmation
          ? {
              title: "Check your email",
              description: "We've sent you a confirmation link. Click it to activate your account, then sign in.",
            }
          : {
              title: "Welcome to TheParkingSpace!",
              description: "Your account has been created.",
            }
      );
    }
    
    setLoading(false);
  };

  return (
    <MainLayout hideFooter hideBottomNav>
      <div className="relative min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 overflow-hidden">
        <div className="absolute inset-0 grid-texture opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <Card className="relative w-full max-w-md rounded-3xl shadow-xl border-border/60">
          <CardHeader className="text-center pb-2 items-center">
            <div className="flex justify-center mb-4">
              <BrandMark size="lg" />
            </div>
            <CardTitle className="font-display text-2xl font-bold text-foreground">{showSignupChoices ? "How do you want to sign up?" : "Welcome to TheParkingSpace"}</CardTitle>
            <CardDescription className="text-muted-foreground">
              {showSignupChoices ? "Choose an option to create your account." : "Sign in to your account or create a new one"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {showSignupChoices ? (
              <div className="space-y-2">
                <button type="button" onClick={() => { setShowSignupChoices(false); setActiveTab("signup"); }} className="flex min-h-20 w-full items-center justify-between border-b border-border px-1 py-5 text-left text-lg font-semibold text-foreground transition-colors hover:text-primary">
                  <span>Sign up with your email</span><ChevronRight className="h-7 w-7 text-muted-foreground" />
                </button>
                <button type="button" onClick={handleFacebookSignIn} disabled={googleLoading} className="flex min-h-20 w-full items-center gap-4 border-b border-border px-1 py-5 text-left text-lg font-semibold text-foreground transition-colors hover:text-primary">
                  <Facebook className="h-8 w-8 fill-current text-[#4267B2]" /><span className="flex-1">Continue with Facebook</span><ChevronRight className="h-7 w-7 text-muted-foreground" />
                </button>
                <button type="button" onClick={handleGoogleSignIn} disabled={googleLoading} className="flex min-h-16 w-full items-center gap-4 px-1 py-4 text-left text-lg font-semibold text-foreground transition-colors hover:text-primary">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-base font-bold text-primary">G</span><span className="flex-1">Continue with Google</span><ChevronRight className="h-7 w-7 text-muted-foreground" />
                </button>
                <p className="pt-6 text-center text-base text-muted-foreground">Already a member?{" "}
                  <button type="button" onClick={() => { setShowSignupChoices(false); setActiveTab("login"); }} className="font-semibold text-primary hover:underline">Log in</button>
                </p>
              </div>
            ) : (
            <>
            <div className="mb-3 text-right">
              {location.pathname === "/signup" && <button type="button" onClick={() => setShowSignupChoices(true)} className="text-sm font-medium text-primary hover:underline">Back to sign-up options</button>}
            </div>
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "login" | "signup")}>
              <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="login">
                  Login
                </TabsTrigger>
                <TabsTrigger value="signup">
                  Sign Up
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                {forgotMode ? (
                  resetSent ? (
                    <div className="space-y-4 text-center">
                      <Mail className="h-10 w-10 mx-auto text-primary" />
                      <p className="text-sm text-muted-foreground">
                        If an account exists for <span className="font-medium text-foreground">{email}</span>, we've sent a link to reset your password. Check your inbox (and spam folder).
                      </p>
                      <Button type="button" variant="outline" className="w-full h-11 rounded-xl" onClick={() => setForgotMode(false)}>
                        Back to sign in
                      </Button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgot} className="space-y-5">
                      <p className="text-sm text-muted-foreground">
                        Enter your email and we'll send you a link to set a new password.
                      </p>
                      <div className="space-y-2">
                        <Label htmlFor="forgot-email" className="flex items-center gap-2 text-foreground font-medium">
                          <Mail className="h-4 w-4 text-primary" />
                          Email
                        </Label>
                        <Input
                          id="forgot-email"
                          type="text"
                          inputMode="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                        />
                      </div>
                      <Button type="submit" className="w-full h-12 rounded-xl font-semibold text-base bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity" disabled={loading}>
                        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                        Send reset link
                      </Button>
                      <p className="text-center text-xs text-muted-foreground">
                        Using a mobile-only account? Add and verify an email in your Profile first. If you cannot access your account, contact{" "}
                        <a href="mailto:support@theparkingspace.in" className="font-medium text-primary">support@theparkingspace.in</a> from your phone and we'll help.
                      </p>
                      <button type="button" onClick={() => setForgotMode(false)} className="w-full text-sm text-muted-foreground hover:text-foreground">
                        Back to sign in
                      </button>
                    </form>
                  )
                ) : (
                <div className="space-y-4">
                  <GoogleButton />
                  <div className="flex items-center gap-3"><div className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">OR USE MOBILE NUMBER / PASSWORD</span><div className="h-px flex-1 bg-border" /></div>
                <form onSubmit={handleLogin} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="login-email" className="flex items-center gap-2 text-foreground font-medium">
                      <Phone className="h-4 w-4 text-primary" />
                      Mobile number or email
                    </Label>
                    <Input
                      id="login-email"
                      type="text"
                      autoComplete="username"
                      placeholder="98765 43210 or you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password" className="flex items-center gap-2 text-foreground font-medium">
                        <Lock className="h-4 w-4 text-primary" />
                        Password
                      </Label>
                      <button
                        type="button"
                        onClick={() => { setForgotMode(true); setResetSent(false); }}
                        className="text-xs text-primary hover:underline font-medium"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                  </div>
                  <Button type="submit" className="w-full h-12 rounded-xl font-semibold text-base bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity" disabled={loading}>
                    {loading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="mr-2 h-4 w-4" />
                    )}
                    Sign In
                  </Button>
                </form>
                </div>
                )}
              </TabsContent>

              <TabsContent value="signup">
                <div className="space-y-4">
                  <GoogleButton />
                  <div className="flex items-center gap-3"><div className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">OR CREATE WITH MOBILE NUMBER</span><div className="h-px flex-1 bg-border" /></div>
                <form onSubmit={handleSignup} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="signup-name" className="flex items-center gap-2 text-foreground font-medium">
                      <User className="h-4 w-4 text-primary" />
                      Full Name
                    </Label>
                    <Input
                      id="signup-name"
                      type="text"
                      placeholder="John Doe"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-phone" className="flex items-center gap-2 text-foreground font-medium">
                      <Phone className="h-4 w-4 text-primary" />
                      Mobile Number *
                    </Label>
                    <Input
                      id="signup-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="98765 43210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                  </div>
                  <CityStateFields city={city} state={state} idPrefix="signup" onChange={({ city, state }) => { setCity(city); setState(state); }} />
                  <div className="space-y-2">
                    <Label htmlFor="signup-email" className="flex items-center gap-2 text-foreground font-medium">
                      <Mail className="h-4 w-4 text-primary" />
                      Email <span className="text-muted-foreground font-normal">(optional)</span>
                    </Label>
                    <Input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                    <p className="text-xs text-muted-foreground">
                      You can skip this and log in with your mobile number.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password" className="flex items-center gap-2 text-foreground font-medium">
                      <Lock className="h-4 w-4 text-primary" />
                      Password
                    </Label>
                    <Input
                      id="signup-password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                    <p className="text-xs text-muted-foreground">
                      Password must be at least 6 characters
                    </p>
                  </div>
                  <Button type="submit" className="w-full h-12 rounded-xl font-semibold text-base bg-gradient-primary shadow-primary hover:opacity-95 transition-opacity" disabled={loading}>
                    {loading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="mr-2 h-4 w-4" />
                    )}
                    Create Account
                  </Button>
                </form>
                </div>
              </TabsContent>
            </Tabs>
            </>
            )}

            <div className="mt-3 text-center">
              {AI_ENABLED && <AuthHelpDialog action={activeTab === "login" ? "login" : "signup"} lastError={lastError} />}
            </div>

            <div className="mt-6 text-center">
              <p className="text-sm text-muted-foreground">
                By continuing, you agree to our{" "}
                <Link to="/terms" className="text-primary hover:underline font-medium">Terms</Link>
                {" "}and{" "}
                <Link to="/privacy" className="text-primary hover:underline font-medium">Privacy Policy</Link>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default Auth;
