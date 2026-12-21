import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2, Phone, ShieldCheck } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { normalizeIndianPhone, phoneSchema, PHONE_ERROR } from "@/lib/validation";

const CompleteProfile = () => {
  const { user, refreshProfile } = useAuth();
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const normalized = normalizeIndianPhone(phone);
    if (!phoneSchema.safeParse(normalized).success) {
      toast({ title: "Enter a valid mobile number", description: PHONE_ERROR, variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("profiles").upsert(
      { user_id: user.id, phone: normalized },
      { onConflict: "user_id" }
    );
    if (error) {
      toast({ title: "Couldn't save your mobile number", description: error.message, variant: "destructive" });
      setSaving(false);
      return;
    }
    await refreshProfile();
    toast({ title: "Mobile number saved", description: "You can now continue using TheParkingSpace." });
    const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const destination = from?.pathname && from.pathname !== "/complete-profile"
      ? `${from.pathname}${from.search ?? ""}`
      : "/";
    navigate(destination, { replace: true });
    setSaving(false);
  };

  return (
    <MainLayout hideFooter hideBottomNav>
      <div className="container flex min-h-[calc(100vh-5rem)] max-w-lg items-center justify-center py-8">
        <Card className="w-full rounded-2xl">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Phone className="h-6 w-6" /></div>
            <CardTitle className="text-2xl">Add your mobile number</CardTitle>
            <CardDescription>One quick step before you continue. This helps other TPS users contact you about parking and bookings.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="required-phone">Mobile number</Label>
                <Input id="required-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={18} required autoFocus />
                <p className="text-xs text-muted-foreground">Enter your 10-digit Indian mobile number. It will be saved with the +91 country code.</p>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Your number is stored in your TPS profile. OTP verification is not enabled yet, so the number is not verified for ownership.</span>
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {saving ? "Saving..." : "Save and continue"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default CompleteProfile;
