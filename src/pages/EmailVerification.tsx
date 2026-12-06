import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, AlertCircle, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { MainLayout } from "@/components/layout/MainLayout";

const EmailVerification = () => {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Checking your verification link...");

  useEffect(() => {
    let active = true;
    if (!token) {
      setStatus("error");
      setMessage("This verification link is incomplete. Please request a new one from your profile.");
      return;
    }
    supabase.functions.invoke("optional-email-verification", {
      body: { action: "verify", token },
    }).then(({ data, error }) => {
      if (!active) return;
      if (error || data?.error) {
        setStatus("error");
        setMessage(data?.error || error?.message || "We couldn't verify this email. Please request a new link.");
      } else {
        setStatus("success");
        setMessage(`Your email address ${data?.email ? `(${data.email}) ` : ""}has been successfully verified.`);
      }
    }).catch(() => {
      if (!active) return;
      setStatus("error");
      setMessage("Something went wrong. Please try again or contact support.");
    });
    return () => { active = false; };
  }, [token]);

  return (
    <MainLayout>
      <div className="container flex min-h-[65vh] max-w-xl items-center justify-center py-10">
        <Card className="w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              {status === "loading" ? <Loader2 className="h-6 w-6 animate-spin" /> : status === "success" ? <CheckCircle2 className="h-6 w-6 text-emerald-600" /> : <AlertCircle className="h-6 w-6 text-destructive" />}
            </div>
            <CardTitle>{status === "loading" ? "Verifying email" : status === "success" ? "Email verified" : "Verification failed"}</CardTitle>
            <CardDescription>{message}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center gap-3">
            {status === "error" && <Button variant="outline" asChild><Link to="/profile"><Mail className="mr-2 h-4 w-4" />Request a new link</Link></Button>}
            <Button asChild><Link to="/profile">Go to Profile</Link></Button>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default EmailVerification;
