import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, Loader2, Pencil, X } from "lucide-react";

type Status = "pending" | "approved" | "rejected" | "revoked";
type Application = {
  id: string; organiser_name: string; organisation_name: string; email: string; phone: string;
  event_name: string; city: string; venue: string; area: string | null; address: string;
  maps_link: string | null; starts_on: string; ends_on: string; parking_capacity: number;
  parking_locations: string; vehicle_types: string[]; authorisation_document_url: string;
  status: Status; review_note: string | null; created_at: string;
};
type ParkingSite = { name: string; area: string; address: string; maps_link: string; capacity: string; vehicle_types: string[]; instructions: string };
const emptySite: ParkingSite = { name: "", area: "", address: "", maps_link: "", capacity: "", vehicle_types: ["car"], instructions: "" };
type FormState = {
  organiser_name: string; organisation_name: string; email: string; phone: string;
  event_name: string; city: string; venue: string; area: string; address: string;
  maps_link: string; starts_on: string; ends_on: string; parking_capacity: string;
  parking_locations: string; authorisation_document_url: string;
};
const empty: FormState = {
  organiser_name: "", organisation_name: "", email: "", phone: "",
  event_name: "", city: "", venue: "", area: "", address: "", maps_link: "",
  starts_on: "", ends_on: "", parking_capacity: "", parking_locations: "",
  authorisation_document_url: "",
};

const EventParkingRegister = () => {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(empty);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>(["car"]);
  const [parkingSites, setParkingSites] = useState<ParkingSite[]>([{ ...emptySite }]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const verificationDetailsRef = useRef<HTMLDetailsElement>(null);

  const loadApplications = async () => {
    if (!user) { setFetching(false); return; }
    const { data, error } = await (supabase.from("event_parking_submissions" as never) as any)
      .select("*").eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load your applications", description: error.message, variant: "destructive" });
    setApplications((data ?? []) as Application[]);
    setFetching(false);
  };

  useEffect(() => { void loadApplications(); }, [user?.id]);

  const set = (key: keyof FormState, value: string) => setForm((old) => ({ ...old, [key]: value }));
  const toggleVehicle = (type: string, checked: boolean) => setVehicleTypes((old) =>
    checked ? [...old, type].filter((v, i, a) => a.indexOf(v) === i) : old.filter((v) => v !== type)
  );

  const startEdit = (a: Application) => {
    setEditingId(a.id);
    setForm({
      organiser_name: a.organiser_name, organisation_name: a.organisation_name, email: a.email, phone: a.phone,
      event_name: a.event_name, city: a.city, venue: a.venue, area: a.area ?? "", address: a.address,
      maps_link: a.maps_link ?? "", starts_on: a.starts_on, ends_on: a.ends_on,
      parking_capacity: String(a.parking_capacity), parking_locations: a.parking_locations,
      authorisation_document_url: a.authorisation_document_url ?? "",
    });
    setVehicleTypes(a.vehicle_types?.length ? a.vehicle_types : ["car"]);
    setParkingSites(Array.isArray((a as any).parking_sites) && (a as any).parking_sites.length ? (a as any).parking_sites.map((s: any) => ({ ...s, capacity: String(s.capacity ?? ""), vehicle_types: s.vehicle_types ?? ["car"] })) : [{ ...emptySite, name: a.venue, area: a.area ?? "", address: a.address, maps_link: a.maps_link ?? "", capacity: String(a.parking_capacity), vehicle_types: a.vehicle_types ?? ["car"], instructions: a.parking_locations }]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetForm = () => { setEditingId(null); setForm(empty); setVehicleTypes(["car"]); setParkingSites([{ ...emptySite }]); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (form.ends_on < form.starts_on) {
      toast({ title: "Check the dates", description: "The end date cannot be before the start date.", variant: "destructive" });
      return;
    }
    const capacity = Number(form.parking_capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || vehicleTypes.length === 0) {
      toast({ title: "Complete the parking details", description: "Enter a parking capacity and select car, bike, or both.", variant: "destructive" });
      return;
    }
    if (form.maps_link && !/^https?:\/\//i.test(form.maps_link.trim())) {
      toast({ title: "Check the map link", description: "Paste a complete Google Maps or other https:// link.", variant: "destructive" });
      return;
    }

    setSaving(true);
    let error: { message: string } | null = null;
    if (editingId) {
      const result = await rpc("update_my_verified_event_parking_submission_v2", {
        _submission_id: editingId,
        _event_name: form.event_name.trim(),
        _organiser_name: form.organiser_name.trim(),
        _organisation_name: form.organisation_name.trim(),
        _phone: form.phone.trim(),
        _city: form.city.trim(),
        _venue: form.venue.trim(),
        _area: form.area.trim() || null,
        _address: form.address.trim(),
        _maps_link: form.maps_link.trim() || null,
        _starts_on: form.starts_on,
        _ends_on: form.ends_on,
        _parking_capacity: capacity,
        _parking_locations: form.parking_locations.trim(),
        _vehicle_types: vehicleTypes,
        _parking_sites: parkingSites.map(s => ({ ...s, capacity: Number(s.capacity) })),
      });
      error = result.error;
    } else {
      const firstSite = parkingSites[0];
      const payload = {
        ...form,
        venue: firstSite.name, area: firstSite.area || null, address: firstSite.address,
        maps_link: firstSite.maps_link || null, parking_locations: firstSite.instructions || firstSite.name,
        user_id: user.id,
        expected_attendance: null,
        parking_capacity: capacity,
        area: form.area.trim() || null,
        maps_link: form.maps_link.trim() || null,
        vehicle_types: vehicleTypes,
        parking_sites: parkingSites.map(s => ({ ...s, capacity: Number(s.capacity) })),
        event_description: null,
        status: "pending",
      };
      const result = await (supabase.from("event_parking_submissions" as never) as any).insert(payload);
      error = result.error;
    }
    setSaving(false);
    if (error) {
      toast({ title: editingId ? "Changes not saved" : "Application not submitted", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: editingId ? "Event details updated" : "Application submitted",
      description: editingId ? "Your verified event listing has been updated." : "Your event will appear only after the Founder verifies and approves it.",
    });
    resetForm();
    await loadApplications();
  };

  if (loading) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!user) return <div className="container py-16 text-center"><h1 className="text-2xl font-bold">Sign in to register event parking</h1><p className="mt-2 text-muted-foreground">Create an account or sign in before submitting an application.</p><Button asChild className="mt-5"><Link to="/auth">Sign in / Sign up</Link></Button></div>;

  const statusLabel = (status: Status) => ({
    pending: "Awaiting Founder verification", approved: "Verified and approved",
    rejected: "Not approved", revoked: "Verification revoked",
  })[status];

  return (
    <main className="container max-w-3xl py-8 sm:py-12">
      <Button asChild variant="ghost" className="mb-4 -ml-3"><Link to="/"><ArrowLeft className="mr-2 h-4 w-4" />Back to TheParkingSpace</Link></Button>
      <div className="mb-7">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">Event parking partner</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{editingId ? "Edit your verified event" : "Register event parking"}</h1>
        <p className="mt-2 text-muted-foreground">A short form for event organisers. Your event becomes visible only after Founder verification.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{editingId ? "Update event details" : "Event and organiser details"}</CardTitle>
          <CardDescription>{editingId ? "You can update your published details. Changes appear in the event listing after saving." : "Enter the key details and share an official authorisation document link for verification."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} onInvalidCapture={() => { if (verificationDetailsRef.current) verificationDetailsRef.current.open = true; }} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="event_name">Event name</Label><Input id="event_name" required minLength={2} maxLength={120} value={form.event_name} onChange={e => set("event_name", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="organisation_name">From whom / organised by</Label><Input id="organisation_name" required minLength={2} maxLength={160} value={form.organisation_name} onChange={e => set("organisation_name", e.target.value)} placeholder="Organisation or event organiser" /></div>
              <div className="space-y-2"><Label htmlFor="phone">Contact number</Label><Input id="phone" type="tel" required minLength={7} maxLength={25} value={form.phone} onChange={e => set("phone", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="starts_on">Start date</Label><Input id="starts_on" type="date" required value={form.starts_on} onChange={e => set("starts_on", e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="ends_on">End date</Label><Input id="ends_on" type="date" required min={form.starts_on || undefined} value={form.ends_on} onChange={e => set("ends_on", e.target.value)} /></div>
              
              <div className="space-y-2 sm:col-span-2"><Label>Parking type</Label>
                <div className="flex items-center gap-5 rounded-lg border p-3">
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={vehicleTypes.includes("car")} onCheckedChange={v => toggleVehicle("car", v === true)} />Car</label>
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={vehicleTypes.includes("bike")} onCheckedChange={v => toggleVehicle("bike", v === true)} />Bike</label>
                </div>
              </div>
            </div>

            <details ref={verificationDetailsRef} className="rounded-xl border p-4">
              <summary className="cursor-pointer text-sm font-semibold">Additional details for Founder verification</summary>
              <p className="mt-2 text-xs text-muted-foreground">These details help the Founder verify and publish your event parking.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="organiser_name">Contact person</Label><Input id="organiser_name" required minLength={2} maxLength={120} value={form.organiser_name} onChange={e => set("organiser_name", e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="email">Contact email</Label><Input id="email" type="email" required maxLength={254} value={form.email} onChange={e => set("email", e.target.value)} disabled={!!editingId} /></div>
                <div className="space-y-2 sm:col-span-2"><Label htmlFor="city">City</Label><Input id="city" required maxLength={100} value={form.city} onChange={e => set("city", e.target.value)} placeholder="Hyderabad" /></div>
              </div>
              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between"><h3 className="font-semibold">Parking locations</h3><Button type="button" size="sm" variant="outline" disabled={parkingSites.length >= 20} onClick={() => setParkingSites(old => [...old, { ...emptySite }])}>Add location</Button></div>
                {parkingSites.map((site, i) => <div key={i} className="space-y-3 rounded-xl border p-3">
                  <div className="flex items-center justify-between"><p className="font-medium">Location {i + 1}</p>{parkingSites.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setParkingSites(old => old.filter((_, n) => n !== i))}>Remove</Button>}</div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1"><Label>Location name</Label><Input required maxLength={180} value={site.name} onChange={e => setParkingSites(old => old.map((s,n)=>n===i?{...s,name:e.target.value}:s))} placeholder="North Gate Parking" /></div>
                    <div className="space-y-1"><Label>Area / locality</Label><Input maxLength={120} value={site.area} onChange={e => setParkingSites(old => old.map((s,n)=>n===i?{...s,area:e.target.value}:s))} /></div>
                    <div className="space-y-1 sm:col-span-2"><Label>Full address</Label><Input required minLength={5} maxLength={500} value={site.address} onChange={e => setParkingSites(old => old.map((s,n)=>n===i?{...s,address:e.target.value}:s))} /></div>
                    <div className="space-y-1"><Label>Google Maps link</Label><Input type="url" maxLength={2048} value={site.maps_link} onChange={e => setParkingSites(old => old.map((s,n)=>n===i?{...s,maps_link:e.target.value}:s))} placeholder="https://maps.google.com/..." /></div>
                    <div className="space-y-1"><Label>Capacity (vehicles)</Label><Input required type="number" min="1" max="1000000" value={site.capacity} onChange={e => setParkingSites(old => old.map((s,n)=>n===i?{...s,capacity:e.target.value}:s))} /></div>
                  </div>
                  <div className="space-y-2"><Label>Vehicle types</Label><div className="flex gap-5"><label className="flex items-center gap-2 text-sm"><Checkbox checked={site.vehicle_types.includes("car")} onCheckedChange={v=>setParkingSites(old=>old.map((s,n)=>n===i?{...s,vehicle_types:v===true?[...s.vehicle_types.filter(x=>x!=="car"),"car"]:s.vehicle_types.filter(x=>x!=="car")}:s))}/>Car</label><label className="flex items-center gap-2 text-sm"><Checkbox checked={site.vehicle_types.includes("bike")} onCheckedChange={v=>setParkingSites(old=>old.map((s,n)=>n===i?{...s,vehicle_types:v===true?[...s.vehicle_types.filter(x=>x!=="bike"),"bike"]:s.vehicle_types.filter(x=>x!=="bike")}:s))}/>Bike</label></div></div>
                  <div className="space-y-1"><Label>Parking instructions</Label><Textarea rows={2} maxLength={2000} value={site.instructions} onChange={e => setParkingSites(old => old.map((s,n)=>n===i?{...s,instructions:e.target.value}:s))} placeholder="Gate, landmark or directions for drivers" /></div>
                </div>)}
              </div>
              {!editingId && <div className="mt-4 space-y-2"><Label htmlFor="authorisation_document_url">Official authorisation document link</Label><Input id="authorisation_document_url" type="url" required minLength={8} maxLength={2048} value={form.authorisation_document_url} onChange={e => set("authorisation_document_url", e.target.value)} placeholder="https://..." /><p className="text-xs text-muted-foreground">Share a document link so the Founder can verify your authority to organise parking.</p></div>}
            </details>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><strong>Verification:</strong> Only the Founder can approve, reject or revoke an event partner. Verified organisers can edit their own event details later.</div>
            <div className="flex gap-2">
              {editingId && <Button type="button" variant="outline" className="flex-1" onClick={resetForm}><X className="mr-2 h-4 w-4" />Cancel</Button>}
              <Button type="submit" disabled={saving} className="h-11 flex-1">{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : editingId ? <Pencil className="mr-2 h-4 w-4" /> : <CalendarDays className="mr-2 h-4 w-4" />}{editingId ? "Save changes" : "Submit for verification"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-bold">Your applications</h2>
        {fetching ? <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin" /></div> : applications.length === 0 ? <p className="text-sm text-muted-foreground">You have not submitted an application yet.</p> : applications.map(a => (
          <Card key={a.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0"><p className="font-semibold">{a.event_name}</p><p className="text-sm text-muted-foreground">{a.city} · {a.starts_on} to {a.ends_on}</p>{a.review_note && <p className="mt-1 text-sm">Founder note: {a.review_note}</p>}</div>
            <div className="flex items-center gap-2 text-sm">{a.status === "approved" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Clock className="h-4 w-4 text-muted-foreground" />}<span>{statusLabel(a.status)}</span></div>
            {a.status === "approved" && <Button size="sm" variant="outline" onClick={() => startEdit(a)}><Pencil className="mr-2 h-4 w-4" />Edit details</Button>}
          </CardContent></Card>
        ))}
      </section>
    </main>
  );
};

export default EventParkingRegister;
