import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Lock, User, ArrowRight, Phone } from "lucide-react";
import { normalizeIndianPhone, phoneSchema, PHONE_ERROR } from "@/lib/validation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrandMark } from "@/components/Brand";
import { AuthHelpDialog } from "@/components/AuthHelpDialog";

const Auth = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"login" | "signup">("login");
  const [lastError, setLastError] = useState("");
  
  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    if (user) {
      navigate("/select-role");
    }
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast({
        title: "Missing Fields",
        description: "Please enter both email and password",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    const { error } = await signIn(email, password);
    
    if (error) {
      setLastError(error.message || "");
      toast({
        title: "Login Failed",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setLastError("");
      toast({
        title: "Welcome back!",
        description: "You have successfully signed in.",
      });
    }
    
    setLoading(false);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password || !fullName || !phone) {
      toast({
        title: "Missing Fields",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }

    const normalizedPhone = normalizeIndianPhone(phone);
    if (!phoneSchema.safeParse(normalizedPhone).success) {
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
    const { error, needsConfirmation } = await signUp(email, password, fullName, normalizedPhone);
    
    if (error) {
      const msg = error.message || "";
      setLastError(msg);
      const description = /weak|easy to guess|pwned/i.test(msg)
        ? "This password has appeared in data leaks and isn't safe. Try a longer, unique one — e.g. mix words, numbers and symbols."
        : /already registered|already exists/i.test(msg)
        ? "An account with this email already exists. Please sign in instead."
        : msg;
      toast({
        title: "Signup Failed",
        description,
        variant: "destructive",
      });
    } else {
      setLastError("");
      toast(
        needsConfirmation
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
            <CardTitle className="font-display text-2xl font-bold text-foreground">Welcome to TheParkingSpace</CardTitle>
            <CardDescription className="text-muted-foreground">
              Sign in to your account or create a new one
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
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
                <form onSubmit={handleLogin} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="login-email" className="flex items-center gap-2 text-foreground font-medium">
                      <Mail className="h-4 w-4 text-primary" />
                      Email
                    </Label>
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password" className="flex items-center gap-2 text-foreground font-medium">
                      <Lock className="h-4 w-4 text-primary" />
                      Password
                    </Label>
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
              </TabsContent>

              <TabsContent value="signup">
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
                      Mobile Number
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
                  <div className="space-y-2">
                    <Label htmlFor="signup-email" className="flex items-center gap-2 text-foreground font-medium">
                      <Mail className="h-4 w-4 text-primary" />
                      Email
                    </Label>
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-11 bg-background border-border focus:border-primary focus:ring-primary/20"
                    />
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
              </TabsContent>
            </Tabs>

            <div className="mt-3 text-center">
              <AuthHelpDialog action={activeTab === "login" ? "login" : "signup"} lastError={lastError} />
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
