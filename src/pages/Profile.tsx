import { isPhoneLoginEmail, realEmail } from "@/lib/phoneLogin";
import { VerifiedTick } from "@/components/VerifiedTick";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, User, Mail, Phone, ArrowLeft, Save, Shield, Lock, Eye, EyeOff, Search, ParkingCircle, Check, BadgeCheck, AlertTriangle, LogOut, Star, UserX, Camera } from "lucide-react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RateAppDialog } from "@/components/rating/RateAppDialog";
import { rpc } from "@/lib/rpc";
import { NotificationSettings } from "@/components/push/NotificationSettings";
import { profileSchema, normalizeIndianPhone } from "@/lib/validation";
import { useAppSettings } from "@/hooks/useAppSettings";
import OwnerVerification from "@/components/OwnerVerification";
import { cn } from "@/lib/utils";

interface ProfileData {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
  phone_verified: boolean;
  govt_id_type: string | null;
  govt_id_number: string | null;
  govt_id_verified: boolean;
  email_verified?: boolean;
  email_verified_at?: string | null;
  date_of_birth?: string | null;
}

const Profile = () => {
  const { user, role, preferredRole, setPreferredRole, signOut, refreshProfile } = useAuth();
  // Signed up with only a mobile number: that number is the login, so it is not edited here
  const phoneIsLogin = isPhoneLoginEmail(user?.email);
  const [rateOpen, setRateOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeText, setCloseText] = useState("");
  const [closing, setClosing] = useState(false);

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  const handleCloseAccount = async () => {
    setClosing(true);
    const { error } = await rpc("close_my_account");
    setClosing(false);
    if (error) {
      toast({ title: "Couldn't close your account", description: error.message, variant: "destructive" });
      return;
    }
    setCloseOpen(false);
    await signOut();
    toast({ title: "Your account is closed", description: "Your details have been removed. Thanks for using TheParkingSpace." });
    navigate("/");
  };
  const navigate = useNavigate();
  const { toast } = useToast();
  const { settings } = useAppSettings();
  const phoneRequired = settings.requiredFields.profile_phone;
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [updatingEmail, setUpdatingEmail] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"driver" | "owner">(preferredRole || "driver");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  
  const [formData, setFormData] = useState({
    full_name: "",
    first_name: "",
    last_name: "",
    date_of_birth: "",
    phone: "",
    email: "",
  });

  const [passwordData, setPasswordData] = useState({
    newPassword: "",
    confirmPassword: "",
  });

  // By account id, so coming back to the tab doesn't reload the form and lose edits
  useEffect(() => {
    if (user) {
      fetchProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (preferredRole) {
      setSelectedRole(preferredRole);
    }
  }, [preferredRole]);

  const handleSwitchRole = async (newRole: "driver" | "owner") => {
    if (newRole === preferredRole) return;
    
    setSwitchingRole(true);
    const { error } = await setPreferredRole(newRole);
    
    if (error) {
      toast({
        title: "Error",
        description: "Failed to switch role. Please try again.",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Role Updated",
        description: `You are now using TheParkingSpace as a ${newRole === "owner" ? "Parking Owner" : "Driver"}`,
      });
      setSelectedRole(newRole);
    }
    
    setSwitchingRole(false);
  };

  const fetchProfile = async (quiet = false) => {
    if (!quiet) setLoading(true);
    
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", user?.id)
      .maybeSingle();

    if (!error && data) {
      setProfile(data);
      setFormData({
        full_name: data.full_name || "",
        first_name: (data.full_name || "").trim().split(/\s+/)[0] || "",
        last_name: (data.full_name || "").trim().split(/\s+/).slice(1).join(" "),
        date_of_birth: data.date_of_birth || "",
        phone: data.phone || "",
        // Show a real Auth email when present; phone-only accounts can add one here.
        email: realEmail(user?.email) || realEmail(data.email),
      });
    } else {
      // If no profile exists, use user email
      setFormData(prev => ({
        ...prev,
        email: realEmail(user?.email),
      }));
    }
    
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const fullName = `${formData.first_name.trim()} ${formData.last_name.trim()}`.trim();
    const phone = normalizeIndianPhone(phoneIsLogin ? profile?.phone || formData.phone : formData.phone);
    // Phone may be left empty only when the admin has made it optional
    const skipPhone = !phoneRequired && !phone;
    const schema = skipPhone ? profileSchema.pick({ full_name: true }) : profileSchema;
    const validation = schema.safeParse({ full_name: fullName, phone });
    if (!validation.success) {
      toast({
        title: "Please check your details",
        description: validation.error.errors[0].message,
        variant: "destructive",
      });
      return;
    }

    setSaving(true);

    // Email is managed by Supabase Auth and saved to profiles only after optional verification.
    // upsert: an old account with no profile record gets one now, instead of saving nothing
    const { data: saved, error } = await supabase
      .from("profiles")
      .upsert({
        user_id: user!.id,
        full_name: fullName,
        phone: phone || null,
        date_of_birth: formData.date_of_birth || null,
      } as never, { onConflict: "user_id" })
      .select("full_name, phone, date_of_birth")
      .maybeSingle();

    if (error || !saved) {
      toast({
        title: "Couldn't save your details",
        description: error?.message ?? "Nothing was saved. Please try again, or contact support@theparkingspace.in.",
        variant: "destructive",
      });
    } else {
      // Keep the login account's name in sync (used in greetings and headers)
      await supabase.auth.updateUser({ data: { full_name: fullName } });
      toast({
        title: "Success!",
        description: "Your profile has been updated.",
      });
      fetchProfile(true);
      refreshProfile();
    }

    setSaving(false);
  };

  const handleResendEmailVerification = async () => {
    if (!user?.id || !formData.email.trim()) {
      toast({ title: "Enter an email address", description: "Add the email address you want to verify.", variant: "destructive" });
      return;
    }
    if (profile?.email_verified) {
      toast({ title: "Email already verified", description: "Your email address has been verified." });
      return;
    }
    setResendingVerification(true);
    const { data, error } = await supabase.functions.invoke("optional-email-verification", {
      body: { action: "send", email: formData.email.trim().toLowerCase() },
    });
    setResendingVerification(false);
    if (error || data?.error) {
      toast({ title: "Couldn't send verification email", description: data?.error || error?.message || "Please try again later.", variant: "destructive" });
      return;
    }
    toast({ title: "Verification email sent", description: `We sent a verification link to ${formData.email}. It expires in 24 hours.` });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPasswordData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (passwordData.newPassword.length < 6) {
      toast({
        title: "Error",
        description: "Password must be at least 6 characters long",
        variant: "destructive",
      });
      return;
    }

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast({
        title: "Error",
        description: "Passwords do not match",
        variant: "destructive",
      });
      return;
    }

    setChangingPassword(true);

    const { error } = await supabase.auth.updateUser({
      password: passwordData.newPassword,
    });

    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success!",
        description: "Your password has been changed.",
      });
      setPasswordData({ newPassword: "", confirmPassword: "" });
    }

    setChangingPassword(false);
  };

  const getInitials = (name: string | null) => {
    if (!name) return "U";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="container py-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container max-w-2xl py-8">
        <Button
          variant="ghost"
          className="mb-6"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        <div className="flex items-center gap-4 mb-6">
          <Avatar className="h-16 w-16">
            <AvatarImage src={profile?.avatar_url || undefined} />
            <AvatarFallback className="text-lg bg-primary text-primary-foreground">
              {getInitials(`${formData.first_name} ${formData.last_name}`)}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              My Profile
              <VerifiedTick show={!!(profile as { is_verified?: boolean } | null)?.is_verified} label />
            </h1>
            <p className="text-muted-foreground">
              Manage your personal information and verification
            </p>
          </div>
        </div>

        <Tabs defaultValue="profile" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="profile" className="flex items-center gap-2">
              <User className="h-4 w-4" />
              Profile
            </TabsTrigger>
            <TabsTrigger value="security" className="flex items-center gap-2">
              <Lock className="h-4 w-4" />
              Security
            </TabsTrigger>
            <TabsTrigger value="verification" className="flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Verification
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <Card>
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>Update your profile details</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* What is really stored, so a failed save can never look like a success */}
                  <div className="rounded-lg bg-muted/60 p-3 text-sm">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Saved details</p>
                    <p>Name: <span className="font-medium">{profile?.full_name?.trim() || "not added"}</span></p>
                    <p>Mobile: <span className="font-medium tabular-nums">{profile?.phone ? profile.phone.replace(/^\+91/, "").replace(/(\d{5})(\d{5})/, "$1 $2") : "not added"}</span></p>
                    <p>Email: <span className="font-medium">{formData.email || "not added"}</span></p>
                  </div>
                  {phoneRequired && !profile?.phone && (
                    <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                      <AlertTriangle className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
                      <p>Please add your mobile number so Space Providers and Space Seekers can reach you about bookings.</p>
                    </div>
                  )}

                  <div className="flex flex-col items-center gap-3 rounded-xl border p-4">
                    <Avatar className="h-24 w-24"><AvatarImage src={profile?.avatar_url || undefined} /><AvatarFallback>{getInitials(`${formData.first_name} ${formData.last_name}`)}</AvatarFallback></Avatar>
                    <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (event) => {
                      const file = event.target.files?.[0]; event.target.value = "";
                      if (!file || !user?.id) return;
                      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) { toast({ title: "Choose a JPG, PNG or WebP image under 5 MB", variant: "destructive" }); return; }
                      setUploadingAvatar(true);
                      const path = `${user.id}/${crypto.randomUUID()}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
                      const { error: uploadError } = await supabase.storage.from("profile-avatars").upload(path, file, { upsert: false, contentType: file.type });
                      if (uploadError) { toast({ title: "Could not upload profile picture", description: uploadError.message, variant: "destructive" }); setUploadingAvatar(false); return; }
                      const { data: publicData } = supabase.storage.from("profile-avatars").getPublicUrl(path);
                      const { error: saveError } = await supabase.from("profiles").update({ avatar_url: publicData.publicUrl }).eq("user_id", user.id);
                      setUploadingAvatar(false); if (saveError) { toast({ title: "Could not save profile picture", description: saveError.message, variant: "destructive" }); return; }
                      await fetchProfile(true); await refreshProfile(); toast({ title: "Profile picture updated" });
                    }} />
                    <Button type="button" variant="outline" size="sm" disabled={uploadingAvatar} onClick={() => avatarInputRef.current?.click()}>{uploadingAvatar ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}{uploadingAvatar ? "Uploading..." : "Edit profile picture"}</Button>
                    <p className="text-xs text-muted-foreground">JPG, PNG or WebP · Maximum 5 MB</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label htmlFor="first_name">First name *</Label><Input id="first_name" name="first_name" autoComplete="given-name" value={formData.first_name} onChange={handleChange} maxLength={60} required /></div>
                    <div className="space-y-2"><Label htmlFor="last_name">Last name</Label><Input id="last_name" name="last_name" autoComplete="family-name" value={formData.last_name} onChange={handleChange} maxLength={60} /></div>
                  </div>
                  <div className="space-y-2"><Label htmlFor="date_of_birth">Date of birth (optional)</Label><Input id="date_of_birth" name="date_of_birth" type="date" autoComplete="bday" value={formData.date_of_birth} max={new Date().toISOString().slice(0, 10)} onChange={handleChange} /></div>

                  {/* Email */}
                  <div className="space-y-2">
                    <Label htmlFor="email" className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      Email Address
                    </Label>
                    <div className="relative">
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        value={formData.email}
                        placeholder="Mobile-number sign-in (no email)"
                        onChange={handleChange}
                        readOnly={!!profile?.email_verified}
                        autoComplete="email"
                        className="min-w-0 w-full pr-24 text-xs sm:text-sm"
                      />
                      {profile?.email_verified && formData.email && (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <BadgeCheck className="h-4 w-4" />
                          Verified
                        </span>
                      )}
                    </div>
                    {!profile?.email_verified && <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingEmail || !formData.email.trim() || formData.email.trim().toLowerCase() === (realEmail(user?.email) || "").toLowerCase()}
                        onClick={async () => {
                          const nextEmail = formData.email.trim().toLowerCase();
                          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail) || nextEmail.length > 254) {
                            toast({ title: "Enter a valid email address", variant: "destructive" });
                            return;
                          }
                          setUpdatingEmail(true);
                          const { data, error } = await supabase.functions.invoke("optional-email-verification", {
                            body: { action: "send", email: nextEmail },
                          });
                          setUpdatingEmail(false);
                          if (error || data?.error) {
                            toast({ title: "Couldn't send verification email", description: data?.error || error?.message || "Please try again later.", variant: "destructive" });
                            return;
                          }
                          toast({
                            title: "Check your inbox",
                            description: "We sent a verification link to " + nextEmail + ". Your mobile sign-in will continue to work until you verify it."
                          });
                        }}
                      >
                        {updatingEmail ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                        {updatingEmail ? "Updating..." : "Update Email"}
                    </Button>}
                    {phoneIsLogin && !realEmail(user?.email) && (
                      <p className="text-xs text-muted-foreground">Add an email address and confirm it from your inbox. Your mobile number will continue to work for sign-in.</p>
                    )}
                    {formData.email && !phoneIsLogin && !profile?.email_verified && formData.email.trim().toLowerCase() === (realEmail(user?.email) || "").toLowerCase() && (
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                        <div className="text-sm">
                          <p className="font-medium text-amber-700">Email not verified</p>
                          <p className="text-xs text-muted-foreground">Email verification is optional. Click below to receive a verification link.</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" onClick={handleResendEmailVerification} disabled={resendingVerification} className="shrink-0">
                          {resendingVerification ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                          {resendingVerification ? "Sending..." : "Verify Email"}
                        </Button>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Email verification is optional and does not affect your ability to sign in.
                    </p>
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      Phone Number {phoneRequired ? "*" : <span className="text-muted-foreground font-normal">(optional)</span>}
                    </Label>
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="98765 43210"
                      value={formData.phone}
                      onChange={handleChange}
                      required={phoneRequired}
                      disabled={phoneIsLogin}
                    />
                    {phoneIsLogin && (
                      <p className="text-xs text-muted-foreground">
                        You log in with this number. To change it, write to{" "}
                        <a href="mailto:support@theparkingspace.in" className="font-medium text-primary">support@theparkingspace.in</a>.
                      </p>
                    )}
                    {profile?.phone_verified && formData.phone !== profile.phone && (
                      <p className="text-xs text-amber-600">
                        Changing your number will remove its verified status.
                      </p>
                    )}
                  </div>

                  <Button type="submit" className="w-full" disabled={saving}>
                    {saving ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    Save Changes
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="security">
            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
                <CardDescription>Update your account password</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleChangePassword} className="space-y-6">
                  {/* New Password */}
                  <div className="space-y-2">
                    <Label htmlFor="newPassword" className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-muted-foreground" />
                      New Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="newPassword"
                        name="newPassword"
                        type={showNewPassword ? "text" : "password"}
                        placeholder="Enter new password"
                        value={passwordData.newPassword}
                        onChange={handlePasswordChange}
                        minLength={6}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        )}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Password must be at least 6 characters long
                    </p>
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword" className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-muted-foreground" />
                      Confirm New Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Confirm new password"
                        value={passwordData.confirmPassword}
                        onChange={handlePasswordChange}
                        minLength={6}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={changingPassword}>
                    {changingPassword ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Lock className="mr-2 h-4 w-4" />
                    )}
                    Change Password
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="verification">
            <OwnerVerification
              userId={user?.id || ""}
              phoneVerified={profile?.phone_verified || false}
              govtIdVerified={profile?.govt_id_verified || false}
              govtIdType={profile?.govt_id_type || null}
              govtIdNumber={profile?.govt_id_number || null}
              phone={profile?.phone || null}
              onUpdate={fetchProfile}
            />
          </TabsContent>
        </Tabs>

        {/* Account actions */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <NotificationSettings />
            <Button variant="outline" className="h-12 w-full justify-start rounded-xl" onClick={() => setRateOpen(true)}>
              <Star className="mr-2 h-4 w-4" />Rate the app
            </Button>
            <Button variant="outline" className="h-12 w-full justify-start rounded-xl" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" />Log out
            </Button>
            <button
              type="button"
              onClick={() => { setCloseText(""); setCloseOpen(true); }}
              className="flex w-full items-center gap-2 px-1 pt-2 text-sm text-destructive hover:underline underline-offset-4"
            >
              <UserX className="h-4 w-4" />Close my account
            </button>
          </CardContent>
        </Card>
      </div>

      <RateAppDialog open={rateOpen} onOpenChange={setRateOpen} />

      <AlertDialog open={closeOpen} onOpenChange={(o) => !closing && setCloseOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close your account?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>This can't be undone. We will:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>cancel your upcoming bookings and requests</li>
                  <li>hide your listed spaces</li>
                  <li>remove your name, phone and ID details</li>
                  <li>log you out for good</li>
                </ul>
                <p>Finished bookings are kept without your details, so the other person's records stay correct.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="close-confirm">Type <span className="font-semibold">CLOSE</span> to confirm</Label>
            <Input id="close-confirm" value={closeText} onChange={(e) => setCloseText(e.target.value)} autoComplete="off" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closing}>Keep my account</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={closeText.trim().toUpperCase() !== "CLOSE" || closing}
              onClick={handleCloseAccount}
            >
              {closing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Close account
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
};

export default Profile;
