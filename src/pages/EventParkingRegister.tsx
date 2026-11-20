import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, Loader2 } from "lucide-react";

type Application = {
  id: string; event_name: string; city: string; starts_on: string; ends_on: string;
  status: "pending" | "approved" | "rejected" | "revoked"; review_note: string | null; created_at: string;
};

const empty = {
  organiser_name: "", organisation_name: "", email: "", phone: "",
  event_name: "", city: "", venue: "", area: "", address: "",
  starts_on: "", ends_on: "", expected_attendance: "", parking_capacity: "",
  parking_locations: "", event_description: "", authorisation_document_url: "",
};

const EventParkingRegister = () => {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState(empty);
  const [applications, setApplications] = useState<Application[]>([]);
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadApplications = async () => {
    if (!user) { setFetching(false); return; }
    const { data, error } = await (supabase.from("event_parking_submissions" as never) as any)
      .select("id,event_name,city,starts_on,ends_on,status,review_note,created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) console.error("Could not load event parking applications:", error);
    setApplications((data ?? []) as Application[]);
    setFetching(false);
  };

  useEffect(() => { void loadApplications(); }, [user?.id]);

  const set = (key: keyof typeof empty, value: string) => setForm((old) => ({ ...old, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (form.ends_on < form.starts_on) {
      toast({ title: "Check the dates", description: "The end date cannot be before the start date.", variant: "destructive" });
      return;
    }
    const capacity = Number(form.parking_capacity);
    if (!Number.isInteger(capacity) || capacity < 1) {
      toast({ title: "Add parking capacity", description: "Enter the number of vehicles this event parking can accommodate.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      ...form,
      user_id: user.id,
      expected_attendance: form.expected_attendance ? Number(form.expected_attendance) : null,
      parking_capacity: capacity,
      area: form.area.trim() || null,
      event_description: form.event_description.trim() || null,
      status: "pending",
    };
    const { error } = await (supabase.from("event_parking_submissions" as never) as any).insert(payload);
    setSaving(false);
    if (error) {
      toast({ title: "Application not submitted", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Application submitted", description: "Your event will not appear publicly until the Founder verifies and approves it." });
    setForm(empty);
    await loadApplications();
  };

  if (loading) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!user) return <div className="container py-16 text-center"><h1 className="text-2xl font-bold">Sign in to register event parking</h1><p className="mt-2 text-muted-foreground">Create an account or sign in before submitting an application.</p><Button asChild className="mt-5"><Link to="/auth">Sign in / Sign up</Link></Button></div>;

  const statusLabel = (status: Application["status"]) => ({
    pending: "Awaiting Founder verification", approved: "Verified and approved", rejected: "Not approved", revoked: "Verification revoked",
  })[status];

  return (
    <main className="container max-w-3xl py-8 sm:py-12">
      <Button asChild variant="ghost" className="mb-4 -ml-3"><Link to="/"><ArrowLeft className="mr-2 h-4 w-4" />Back to TheParkingSpace</Link></Button>
      <div className="mb-7">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">Event parking partner</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Register event parking</h1>
        <p className="mt-2 text-muted-foreground">Submit your event and parking details for review. Your listing stays private until the Founder checks your authorisation and approves it.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>Organiser and event details</CardTitle><CardDescription>Provide accurate details and an official authorisation document link. Do not submit confidential documents through a public link.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="organiser_name">Your full name</Label><Input id="organiser_name" required minLength={2} maxLength={120} value={form.organiser_name} onChange={e => set("organiser_name", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="organisation_name">Organisation / company</Label><Input id="organisation_name" required minLength={2} maxLength={160} value={form.organisation_name} onChange={e => set("organisation_name", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="email">Contact email</Label><Input id="email" type="email" required maxLength={254} value={form.email} onChange={e => set("email", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="phone">Contact phone</Label><Input id="phone" type="tel" required minLength={7} maxLength={25} value={form.phone} onChange={e => set("phone", e.target.value)} /></div>
            </div>
            <div className="border-t pt-5"><h2 className="font-semibold">Event information</h2></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="event_name">Event name</Label><Input id="event_name" required minLength={2} maxLength={120} value={form.event_name} onChange={e => set("event_name", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="city">City</Label><Input id="city" required maxLength={100} value={form.city} onChange={e => set("city", e.target.value)} placeholder="Hyderabad" /></div>
              <div className="space-y-2"><Label htmlFor="venue">Venue</Label><Input id="venue" required maxLength={180} value={form.venue} onChange={e => set("venue", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="area">Area / locality (optional)</Label><Input id="area" maxLength={120} value={form.area} onChange={e => set("area", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="address">Full event / parking address</Label><Input id="address" required minLength={5} maxLength={500} value={form.address} onChange={e => set("address", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="starts_on">Start date</Label><Input id="starts_on" type="date" required value={form.starts_on} onChange={e => set("starts_on", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="ends_on">End date</Label><Input id="ends_on" type="date" required min={form.starts_on || undefined} value={form.ends_on} onChange={e => set("ends_on", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="expected_attendance">Expected attendance (optional)</Label><Input id="expected_attendance" type="number" min="1" max="10000000" value={form.expected_attendance} onChange={e => set("expected_attendance", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="parking_capacity">Parking capacity (vehicles)</Label><Input id="parking_capacity" type="number" min="1" max="1000000" required value={form.parking_capacity} onChange={e => set("parking_capacity", e.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="parking_locations">Parking locations (one per line)</Label><Textarea id="parking_locations" required minLength={3} maxLength={5000} rows={4} value={form.parking_locations} onChange={e => set("parking_locations", e.target.value)} placeholder={"North gate parking\nCommunity ground parking"} /><p className="text-xs text-muted-foreground">These place names will be shown to drivers after approval.</p></div>
            <div className="space-y-2"><Label htmlFor="event_description">Additional details (optional)</Label><Textarea id="event_description" rows={3} maxLength={3000} value={form.event_description} onChange={e => set("event_description", e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="authorisation_document_url">Official authorisation / permission document link</Label><Input id="authorisation_document_url" type="url" required minLength={8} maxLength={2048} value={form.authorisation_document_url} onChange={e => set("authorisation_document_url", e.target.value)} placeholder="https://..." /><p className="text-xs text-muted-foreground">Use a secure link that you can share with the Founder for verification.</p></div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><strong>Important:</strong> Submitting this form does not publish your event. Only the Founder can verify, approve, reject or revoke an application.</div>
            <Button type="submit" disabled={saving} className="h-11 w-full">{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarDays className="mr-2 h-4 w-4" />}Submit for verification</Button>
          </form>
        </CardContent>
      </Card>
      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-bold">Your applications</h2>
        {fetching ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div> : applications.length === 0 ? <p className="text-sm text-muted-foreground">You have not submitted an application yet.</p> : applications.map(a => (
          <Card key={a.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="font-semibold">{a.event_name}</p><p className="text-sm text-muted-foreground">{a.city} · {a.starts_on} to {a.ends_on}</p>{a.review_note && <p className="mt-1 text-sm">Founder note: {a.review_note}</p>}</div>
            <div className="flex items-center gap-2 text-sm">{a.status === "approved" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Clock className="h-4 w-4 text-muted-foreground" />}<span>{statusLabel(a.status)}</span></div>
          </CardContent></Card>
        ))}
      </section>
    </main>
  );
};

export default EventParkingRegister;
