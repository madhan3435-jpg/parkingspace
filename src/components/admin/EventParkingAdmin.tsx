import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays, Loader2, Plus, X } from "lucide-react";
import {
  type EventParking, type EventState, LEAD_DAYS, PAST_DAYS, dateRange, eventState, useEventParking, useInvalidateEventParking,
} from "@/lib/eventParking";

type GroupDraft = { from: string; places: string };
type Draft = {
  id: string | null;
  title: string; city: string; area: string;
  starts_on: string; ends_on: string;
  source: string; note: string;
  groups: GroupDraft[];
  is_hidden: boolean;
};

const DEFAULT_SOURCE = "Hyderabad Traffic Police traffic advisory";

const blank = (): Draft => ({
  id: null, title: "", city: "Hyderabad", area: "", starts_on: "", ends_on: "",
  source: DEFAULT_SOURCE, note: "", groups: [{ from: "", places: "" }], is_hidden: false,
});

const toDraft = (e: EventParking, again = false): Draft => ({
  id: again ? null : e.id,
  title: e.title, city: e.city, area: e.area ?? "",
  // "Use again" keeps everything except the dates
  starts_on: again ? "" : e.starts_on, ends_on: again ? "" : e.ends_on,
  source: e.source ?? "", note: e.note ?? "",
  groups: e.groups.length > 0 ? e.groups.map((g) => ({ from: g.from, places: g.places.join("\n") })) : [{ from: "", places: "" }],
  is_hidden: again ? false : e.is_hidden,
});

const STATE_TEXT: Record<EventState, string> = {
  coming: `Not shown yet (shows ${LEAD_DAYS} days before the first day)`,
  soon: "Shown now: starts soon",
  live: "Shown now: on",
  past: `Over: shown as "was available" for ${PAST_DAYS} days`,
  gone: "Over: no longer shown to people",
};

/** Admin: parking arranged for a festival or an event, typed in from the police advisory. */
export const EventParkingAdmin = () => {
  const { toast } = useToast();
  const { events, loading, error } = useEventParking(true);
  const invalidate = useInvalidateEventParking();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [cities, setCities] = useState<string[]>(["Hyderabad", "Chennai", "Bengaluru"]);

  useEffect(() => {
    supabase.from("cities").select("name").eq("is_active", true).order("name").then(({ data }) => {
      if (data && data.length > 0) setCities(data.map((c) => c.name as string));
    });
  }, []);

  const current = events.filter((e) => ["coming", "soon", "live"].includes(eventState(e)));
  const past = events.filter((e) => ["past", "gone"].includes(eventState(e)));

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const setGroup = (i: number, patch: Partial<GroupDraft>) =>
    setDraft((d) => (d ? { ...d, groups: d.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) } : d));

  const save = async () => {
    if (!draft) return;
    const title = draft.title.trim();
    const groups = draft.groups
      .map((g) => ({ from: g.from.trim(), places: g.places.split("\n").map((p) => p.trim()).filter(Boolean) }))
      .filter((g) => g.places.length > 0);
    const problem =
      (title.length < 2 && "Add a title, like “Diwali at Charminar”.") ||
      (!draft.starts_on && "Pick the first day.") ||
      (!draft.ends_on && "Pick the last day.") ||
      (draft.ends_on < draft.starts_on && "The last day is before the first day.") ||
      (groups.length === 0 && "Add at least one parking place.");
    if (problem) {
      toast({ title: "Check the event", description: problem, variant: "destructive" });
      return;
    }
    const row = {
      title, city: draft.city, area: draft.area.trim() || null,
      starts_on: draft.starts_on, ends_on: draft.ends_on,
      source: draft.source.trim() || null, note: draft.note.trim() || null,
      groups, is_hidden: draft.is_hidden,
    };
    setSaving(true);
    const table = supabase.from("event_parking" as never);
    const { error: saveError } = draft.id ? await table.update(row as never).eq("id", draft.id) : await table.insert(row as never);
    setSaving(false);
    if (saveError) {
      toast({ title: "Not saved", description: saveError.message, variant: "destructive" });
      return;
    }
    invalidate();
    const state = eventState(row);
    toast({ title: draft.id ? "Event saved" : "Event added", description: draft.is_hidden ? "It is hidden from people." : STATE_TEXT[state] + "." });
    setDraft(null);
  };

  const remove = async () => {
    if (!draft?.id) return;
    setAskDelete(false);
    setSaving(true);
    const { error: delError } = await supabase.from("event_parking" as never).delete().eq("id", draft.id);
    setSaving(false);
    if (delError) {
      toast({ title: "Not deleted", description: delError.message, variant: "destructive" });
      return;
    }
    invalidate();
    toast({ title: "Event deleted" });
    setDraft(null);
  };

  const row = (e: EventParking) => {
    const state = eventState(e);
    const over = state === "past" || state === "gone";
    return (
      <li key={e.id} className="flex flex-wrap items-center gap-3 p-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{e.title}</p>
          <p className="text-xs text-muted-foreground">
            {dateRange(e)} {e.ends_on.slice(0, 4)} · {e.area ? `${e.area}, ` : ""}{e.city} · {e.groups.reduce((n, g) => n + g.places.length, 0)} places
          </p>
          <p className={`text-xs ${e.is_hidden ? "font-semibold text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
            {e.is_hidden ? "Hidden from people" : STATE_TEXT[state]}
          </p>
        </div>
        {over && <Button size="sm" className="h-9 shrink-0" onClick={() => setDraft(toDraft(e, true))}>Use again</Button>}
        <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => setDraft(toDraft(e))}>Edit</Button>
      </li>
    );
  };

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="text-foreground flex items-center gap-2 text-base sm:text-lg">
          <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
          Event parking
        </CardTitle>
        <CardDescription className="text-muted-foreground text-sm">
          Parking the traffic police arrange for a festival or an event. Type it in from their advisory.
          People see it from {LEAD_DAYS} days before the first day. After the last day it shows as “was available” for {PAST_DAYS} days.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button size="sm" className="h-10" onClick={() => setDraft(blank())}>
          <Plus className="mr-1.5 h-4 w-4" /> Add event parking
        </Button>

        {loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : error ? (
          <p className="py-4 text-sm text-muted-foreground">
            The list could not be loaded ({error}). If update 27 SQL has not been run in Supabase yet, run it and refresh.
          </p>
        ) : (
          <>
            <div>
              <p className="mb-1.5 text-sm font-medium">On now and coming ({current.length})</p>
              {current.length === 0
                ? <p className="text-sm text-muted-foreground">None. Add one when the police put out an advisory.</p>
                : <ul className="divide-y rounded-lg border">{current.map(row)}</ul>}
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium">Past events ({past.length})</p>
              {past.length === 0
                ? <p className="text-sm text-muted-foreground">None yet.</p>
                : <ul className="divide-y rounded-lg border">{past.map(row)}</ul>}
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit event parking" : "Add event parking"}</DialogTitle>
            <DialogDescription>Copy it from the police advisory as it is written.</DialogDescription>
          </DialogHeader>

          {draft && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ev-title">Title</Label>
                <Input id="ev-title" value={draft.title} onChange={(e) => set("title", e.target.value)} maxLength={120} placeholder="Diwali at Charminar" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-city">City</Label>
                  <select
                    id="ev-city"
                    value={draft.city}
                    onChange={(e) => set("city", e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {[...new Set([...cities, draft.city])].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-area">Area</Label>
                  <Input id="ev-area" value={draft.area} onChange={(e) => set("area", e.target.value)} placeholder="Charminar" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-start">First day</Label>
                  <Input id="ev-start" type="date" value={draft.starts_on} onChange={(e) => set("starts_on", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ev-end">Last day</Label>
                  <Input id="ev-end" type="date" value={draft.ends_on} min={draft.starts_on || undefined} onChange={(e) => set("ends_on", e.target.value)} />
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium">Parking places</p>
                {draft.groups.map((g, i) => (
                  <div key={i} className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-end gap-2">
                      <div className="flex-1 space-y-1.5">
                        <Label htmlFor={`ev-from-${i}`}>People coming from (can be empty)</Label>
                        <Input id={`ev-from-${i}`} value={g.from} onChange={(e) => setGroup(i, { from: e.target.value })} placeholder="Mirchowk" />
                      </div>
                      {draft.groups.length > 1 && (
                        <Button
                          type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0"
                          aria-label={`Remove group ${i + 1}`}
                          onClick={() => set("groups", draft.groups.filter((_, j) => j !== i))}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`ev-places-${i}`}>Places, one on each line</Label>
                      <Textarea
                        id={`ev-places-${i}`}
                        rows={3}
                        value={g.places}
                        onChange={(e) => setGroup(i, { places: e.target.value })}
                        placeholder={"Charminar Bus Terminal Parking\nGovt. Girls High School, Kali Kaman (only Sunday)"}
                      />
                    </div>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="h-10" onClick={() => set("groups", [...draft.groups, { from: "", places: "" }])}>
                  <Plus className="mr-1.5 h-4 w-4" /> Add another group
                </Button>
                <p className="text-xs text-muted-foreground">
                  A remark in brackets at the end of a line, like “(only Sunday)”, is shown to people but left out of the Directions search.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ev-note">Note (optional)</Label>
                <Textarea id="ev-note" rows={2} value={draft.note} onChange={(e) => set("note", e.target.value)} placeholder="Roads to avoid, timings, anything else on the advisory" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-source">Source</Label>
                <Input id="ev-source" value={draft.source} onChange={(e) => set("source", e.target.value)} placeholder={DEFAULT_SOURCE} />
              </div>

              <label className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 p-3 text-sm">
                <span>
                  <span className="font-medium">Hide from people</span>
                  <span className="block text-xs text-muted-foreground">Keeps it here in Admin only.</span>
                </span>
                <Switch checked={draft.is_hidden} onCheckedChange={(v) => set("is_hidden", v)} aria-label="Hide from people" />
              </label>

              <Button onClick={save} disabled={saving} className="h-11 w-full">
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{draft.id ? "Save event" : "Add event"}
              </Button>
              {draft.id && (
                <Button variant="destructive" className="h-11 w-full" disabled={saving} onClick={() => setAskDelete(true)}>
                  Delete this event
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={askDelete} onOpenChange={setAskDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{draft?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              It is removed for everyone and from Past events, so “Use again” will not be possible. To keep it for next year, use “Hide from people” instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete event</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default EventParkingAdmin;
