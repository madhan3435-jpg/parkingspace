import { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, ShieldCheck, XCircle, Ban } from "lucide-react";

type Submission = {
  id: string; user_id: string; organiser_name: string; organisation_name: string; email: string; phone: string;
  event_name: string; city: string; venue: string; area: string | null; address: string;
  starts_on: string; ends_on: string; expected_attendance: number | null; parking_capacity: number;
  parking_locations: string; event_description: string | null; authorisation_document_url?: string;
  maps_link: string | null; vehicle_types: string[]; parking_sites?: { name: string; area?: string; address: string; maps_link?: string; capacity: number; vehicle_types: string[]; instructions?: string }[];
  status: "pending" | "approved" | "rejected" | "revoked"; review_note: string | null;
  created_at: string; published_event_id: string | null;
};

const EventParkingPartnerReview = () => {
  const { isFounder, role, loading, roleLoading } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<Submission[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"all" | Submission["status"]>("pending");
  const [fetching, setFetching] = useState(true);

  const load = async () => {
    setFetching(true);
    const { data, error } = await (supabase.from("event_parking_submissions" as never) as any)
      .select(isFounder ? "*" : "id,user_id,organiser_name,organisation_name,email,phone,event_name,city,venue,area,address,starts_on,ends_on,expected_attendance,parking_capacity,parking_locations,event_description,maps_link,vehicle_types,parking_sites,status,review_note,created_at,published_event_id").order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load applications", description: error.message, variant: "destructive" });
    setItems((data ?? []) as Submission[]);
    setFetching(false);
  };

  useEffect(() => { if (isFounder || role === "admin") void load(); }, [isFounder, role]);

  const review = async (item: Submission, decision: "approved" | "rejected" | "revoked") => {
    setBusy(item.id);
    const { data, error } = await rpc("founder_review_event_parking_submission", {
      _submission_id: item.id, _decision: decision, _review_note: notes[item.id]?.trim() || null,
    });
    setBusy(null);
    if (error) {
      toast({ title: "Review failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: decision === "approved" ? "Partner verified and event published" : decision === "revoked" ? "Verification revoked" : "Application rejected",
      description: decision === "approved" ? "The event is now visible to drivers during its active dates." : "The application status has been updated.",
    });
    await load();
  };

  if (loading || roleLoading) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!isFounder && role !== "admin") return <Navigate to="/" replace />;

  const visible = filter === "all" ? items : items.filter(i => i.status === filter);
  const counts = {
    pending: items.filter(i => i.status === "pending").length,
    approved: items.filter(i => i.status === "approved").length,
    rejected: items.filter(i => i.status === "rejected").length,
    revoked: items.filter(i => i.status === "revoked").length,
  };

  return (
    <AdminLayout>
      <div className="container max-w-5xl space-y-5 py-6 sm:py-8">
        <Button asChild variant="ghost" className="-ml-3"><Link to="/admin/places"><ArrowLeft className="mr-2 h-4 w-4" />Back to Admin</Link></Button>
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary">TPS Team verification</p><h1 className="mt-1 text-2xl font-bold">Event parking partner verification</h1><p className="mt-1 text-sm text-muted-foreground">{isFounder ? "Review organiser identity and authorisation before an event can appear publicly. Admins can view applications but cannot approve or revoke partners." : "View organiser applications and supporting details. Only the TPS Team can approve, reject or revoke verification."}</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["pending","approved","rejected","revoked"] as const).map(s => <Card key={s}><CardContent className="p-4"><p className="text-xs capitalize text-muted-foreground">{s}</p><p className="text-2xl font-bold tabular-nums">{counts[s]}</p></CardContent></Card>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {(["pending","approved","rejected","revoked","all"] as const).map(s => <Button key={s} size="sm" variant={filter === s ? "default" : "outline"} onClick={() => setFilter(s)} className="capitalize">{s}</Button>)}
        </div>
        {fetching ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div> : visible.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">No applications in this filter.</CardContent></Card> : visible.map(item => (
          <Card key={item.id}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><CardTitle className="text-lg">{item.event_name}</CardTitle><CardDescription>{item.city} · {item.venue} · {item.starts_on} to {item.ends_on}</CardDescription></div>
                <Badge variant={item.status === "approved" ? "default" : item.status === "pending" ? "secondary" : "destructive"} className="capitalize">{item.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div><p className="text-xs text-muted-foreground">Organiser</p><p className="font-medium">{item.organiser_name}</p><p>{item.organisation_name}</p></div>
                <div><p className="text-xs text-muted-foreground">Contact</p><p>{item.email}</p><p>{item.phone}</p></div>
                <div><p className="text-xs text-muted-foreground">Event location</p><p>{item.address}</p>{item.area && <p>{item.area}</p>}{item.maps_link && <a className="mt-1 inline-flex items-center gap-1 text-primary underline" href={item.maps_link} target="_blank" rel="noopener noreferrer">Open map <ExternalLink className="h-3 w-3" /></a>}</div>
                <div><p className="text-xs text-muted-foreground">Capacity</p><p>{item.parking_capacity.toLocaleString("en-IN")} vehicles{item.expected_attendance ? " · " + item.expected_attendance.toLocaleString("en-IN") + " expected attendees" : ""}</p></div>
              </div>
              <div><p className="mb-2 text-xs font-semibold text-muted-foreground">Parking locations ({item.parking_sites?.length || 1})</p>
                {item.parking_sites?.length ? <div className="space-y-2">{item.parking_sites.map((site,i)=><div key={i} className="rounded-lg border p-3 text-sm"><p className="font-semibold">{site.name}</p><p>{site.address}</p><p className="text-muted-foreground">Capacity: {Number(site.capacity).toLocaleString("en-IN")} · {(site.vehicle_types ?? []).map(v=>v==="bike"?"Bike":"Car").join(", ")}</p>{site.maps_link && <a className="inline-flex items-center gap-1 text-primary underline" href={site.maps_link} target="_blank" rel="noopener noreferrer">Open map <ExternalLink className="h-3 w-3"/></a>}{site.instructions && <p className="mt-1 text-muted-foreground">{site.instructions}</p>}</div>)}</div> : <><p className="whitespace-pre-line text-sm">{item.parking_locations}</p><p className="mt-1 text-sm">Vehicle types: {(item.vehicle_types ?? []).map(v => v === "bike" ? "Bike" : "Car").join(", ") || "Not specified"}</p></>}</div>
              {item.event_description && <div><p className="mb-1 text-xs text-muted-foreground">Additional details</p><p className="whitespace-pre-line text-sm">{item.event_description}</p></div>}
              {isFounder && <Button asChild size="sm" variant="outline"><a href={item.authorisation_document_url || "#"} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Open authorisation document</a></Button>}
              {item.review_note && <p className="text-sm text-muted-foreground">Previous review note: {item.review_note}</p>}
              {isFounder && item.status !== "revoked" && item.status !== "rejected" && <div className="space-y-2"><Label htmlFor={"review-" + item.id}>TPS Team review note (optional)</Label><Textarea id={"review-" + item.id} rows={2} maxLength={1000} value={notes[item.id] ?? ""} onChange={e => setNotes(old => ({ ...old, [item.id]: e.target.value }))} placeholder="Record what you checked or why this needs changes." /></div>}
              {isFounder && <div className="flex flex-wrap gap-2 border-t pt-3">
                {item.status === "pending" && <>
                  <Button disabled={busy === item.id} onClick={() => void review(item, "approved")}><CheckCircle2 className="mr-2 h-4 w-4" />Approve & verify</Button>
                  <Button disabled={busy === item.id} variant="destructive" onClick={() => void review(item, "rejected")}><XCircle className="mr-2 h-4 w-4" />Reject</Button>
                </>}
                {item.status === "approved" && <Button disabled={busy === item.id} variant="destructive" onClick={() => void review(item, "revoked")}><Ban className="mr-2 h-4 w-4" />Revoke verification</Button>}
                {busy === item.id && <Loader2 className="h-5 w-5 animate-spin self-center" />}
                {item.status === "approved" && <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600"><ShieldCheck className="h-4 w-4" />TPS Team verified</span>}
              </div>}
            </CardContent>
          </Card>
        ))}
      </div>
    </AdminLayout>
  );
};

export default EventParkingPartnerReview;
