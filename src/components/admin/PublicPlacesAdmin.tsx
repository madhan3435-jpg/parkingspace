import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { rpc } from "@/lib/rpc";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, MapPinned, Plus } from "lucide-react";
import {
  PublicPlace, PlaceKind, YesNo, PLACE_KINDS, KIND_LABEL, usePublicPlaces, useInvalidatePublicPlaces, yesNoText, directionsUrl,
} from "@/lib/publicPlaces";

type Draft = {
  id: string | null; kind: PlaceKind; name: string; city: string; car: YesNo; bike: YesNo;
  where_text: string; note: string; confirmed: boolean; is_hidden: boolean; pin: string; maps_query: string;
};

const emptyDraft: Draft = {
  id: null, kind: "metro", name: "", city: "Hyderabad", car: "unknown", bike: "unknown",
  where_text: "", note: "", confirmed: false, is_hidden: false, pin: "", maps_query: "",
};

const toDraft = (p: PublicPlace): Draft => ({
  id: p.id, kind: p.kind, name: p.name, city: p.city, car: p.car, bike: p.bike,
  where_text: p.where_text ?? "", note: p.note ?? "", confirmed: p.confirmed, is_hidden: p.is_hidden,
  pin: p.latitude != null && p.longitude != null ? `${p.latitude}, ${p.longitude}` : "", maps_query: p.maps_query ?? "",
});

/** "17.4490, 78.3831" (as copied from Google Maps) → numbers, or null when empty / wrong. */
const parsePin = (text: string): { lat: number; lng: number } | null | "bad" => {
  const t = text.trim();
  if (!t) return null;
  const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return "bad";
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : "bad";
};

const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

/** Admin: confirm, edit, add, hide and delete public parking places. */
export const PublicPlacesAdmin = () => {
  const { toast } = useToast();
  const { places, loading } = usePublicPlaces(true);
  const invalidate = useInvalidatePublicPlaces();
  const [query, setQuery] = useState("");
  const [onlyToCheck, setOnlyToCheck] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  const remove = async () => {
    if (!draft?.id) return;
    setAskDelete(false);
    setSaving(true);
    const { error } = await rpc("admin_delete_public_place", { _place_id: draft.id });
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't delete", description: error.message, variant: "destructive" });
      return;
    }
    invalidate();
    toast({ title: "Place deleted", description: "It stays deleted. You can add it again with “Add a place”." });
    setDraft(null);
  };

  const shown = useMemo(() => {
    const t = query.trim().toLowerCase();
    return places.filter((p) =>
      (!t || p.name.toLowerCase().includes(t) || KIND_LABEL[p.kind].toLowerCase().includes(t)) &&
      (!onlyToCheck || !p.confirmed || p.latitude == null));
  }, [places, query, onlyToCheck]);

  const toCheck = places.filter((p) => !p.confirmed).length;
  const noPin = places.filter((p) => p.latitude == null).length;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (name.length < 2) { toast({ title: "Add the name of the place", variant: "destructive" }); return; }
    const pin = parsePin(draft.pin);
    if (pin === "bad") {
      toast({ title: "Check the pin", description: "Paste it like 17.4490, 78.3831 or leave it empty.", variant: "destructive" });
      return;
    }
    const before = draft.id ? places.find((p) => p.id === draft.id) : undefined;
    const pinMoved = !!pin && (before?.latitude !== pin.lat || before?.longitude !== pin.lng);
    const row = {
      kind: draft.kind, name, city: draft.city.trim() || "Hyderabad", car: draft.car, bike: draft.bike,
      where_text: draft.where_text.trim() || null, note: draft.note.trim() || null,
      confirmed: draft.confirmed, is_hidden: draft.is_hidden,
      latitude: pin ? pin.lat : null, longitude: pin ? pin.lng : null,
      // A pin the admin sets by hand counts as exact
      pin_exact: pin ? (pinMoved ? true : before?.pin_exact ?? true) : false,
      maps_query: draft.maps_query.trim() || null,
    };
    setSaving(true);
    const table = supabase.from("public_places" as never);
    const { error } = draft.id ? await table.update(row as never).eq("id", draft.id) : await table.insert(row as never);
    setSaving(false);
    if (error) {
      toast({
        title: "Couldn't save",
        description: error.code === "23505" ? "A place with this name and type is already in the list." : error.message,
        variant: "destructive",
      });
      return;
    }
    invalidate();
    toast({ title: draft.id ? "Place saved" : "Place added" });
    setDraft(null);
  };

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="text-foreground flex items-center gap-2 text-base sm:text-lg">
          <MapPinned className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
          Public parking places
        </CardTitle>
        <CardDescription className="text-muted-foreground text-sm">
          Metro, railway, bus, airport, mall and other places people see with a Directions button. They are not booked through the app.
          {places.length > 0 && ` ${places.length} places · ${toCheck} not confirmed yet · ${noPin} without a map pin.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or type" className="h-10 max-w-xs" aria-label="Search places" />
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={onlyToCheck} onCheckedChange={setOnlyToCheck} aria-label="Only places to check" />
            Only places to check
          </label>
          <Button size="sm" className="ml-auto h-10" onClick={() => setDraft(emptyDraft)}>
            <Plus className="mr-1.5 h-4 w-4" /> Add a place
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : places.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No places yet. Run the update 16 SQL in Supabase to load the first list.</p>
        ) : (
          <ul className="max-h-[520px] divide-y overflow-y-auto rounded-lg border">
            {shown.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {p.name}
                    {p.is_hidden && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">Hidden</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {KIND_LABEL[p.kind]} · Car: {yesNoText(p.car)} · Bike: {yesNoText(p.bike)}
                    {!p.confirmed && <span className="font-semibold text-amber-700 dark:text-amber-300"> · Not confirmed</span>}
                    {p.latitude == null ? <span className="font-semibold text-amber-700 dark:text-amber-300"> · No map pin</span>
                      : !p.pin_exact && <span> · Pin is rough</span>}
                  </p>
                </div>
                <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => setDraft(toDraft(p))}>Edit</Button>
              </li>
            ))}
            {shown.length === 0 && <li className="p-4 text-sm text-muted-foreground">Nothing matches.</li>}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit place" : "Add a place"}</DialogTitle>
            <DialogDescription>Only add what you have checked. People will drive there.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pp-name">Name</Label>
                <Input id="pp-name" value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Miyapur Metro Station" maxLength={120} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pp-kind">Type</Label>
                  <select id="pp-kind" className={selectClass} value={draft.kind} onChange={(e) => set("kind", e.target.value as PlaceKind)}>
                    {PLACE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pp-city">City</Label>
                  <Input id="pp-city" value={draft.city} onChange={(e) => set("city", e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(["car", "bike"] as const).map((v) => (
                  <div key={v} className="space-y-1.5">
                    <Label htmlFor={`pp-${v}`}>{v === "car" ? "Car parking" : "Bike parking"}</Label>
                    <select id={`pp-${v}`} className={selectClass} value={draft[v]} onChange={(e) => set(v, e.target.value as YesNo)}>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                      <option value="unknown">Not confirmed</option>
                    </select>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-where">Where the parking is (optional)</Label>
                <Input id="pp-where" value={draft.where_text} onChange={(e) => set("where_text", e.target.value)} placeholder="Gate side C" maxLength={160} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-note">Extra line (optional)</Label>
                <Input id="pp-note" value={draft.note} onChange={(e) => set("note", e.target.value)} placeholder="Open 5 AM to 11 PM." maxLength={240} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-pin">Map pin (optional)</Label>
                <Input id="pp-pin" value={draft.pin} onChange={(e) => set("pin", e.target.value)} placeholder="17.4490, 78.3831" inputMode="decimal" />
                <p className="text-xs text-muted-foreground">
                  In Google Maps, right-click the parking entrance and click the numbers at the top to copy them. Paste them here.
                  Without a pin the place still shows in the list, but not on the map.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-query">Directions search (optional)</Label>
                <Input id="pp-query" value={draft.maps_query} onChange={(e) => set("maps_query", e.target.value)} placeholder="Miyapur Metro Station, Hyderabad" maxLength={200} />
                <p className="text-xs text-muted-foreground">
                  What the Directions button looks for in Google Maps. Empty = the name and city.{" "}
                  <a className="font-medium text-primary underline" target="_blank" rel="noopener noreferrer"
                    href={directionsUrl({ name: draft.name, city: draft.city, maps_query: draft.maps_query })}>Try it</a>
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 p-3">
                <div>
                  <p className="text-sm font-medium">Confirmed</p>
                  <p className="text-xs text-muted-foreground">Off shows "Parking not confirmed yet" to people.</p>
                </div>
                <Switch checked={draft.confirmed} onCheckedChange={(v) => set("confirmed", v)} aria-label="Confirmed" />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 p-3">
                <div>
                  <p className="text-sm font-medium">Hide this place</p>
                  <p className="text-xs text-muted-foreground">Use this if the parking closes or the place asks to be removed.</p>
                </div>
                <Switch checked={draft.is_hidden} onCheckedChange={(v) => set("is_hidden", v)} aria-label="Hide this place" />
              </div>
              <div className="flex gap-2">
                <Button onClick={save} disabled={saving} className="h-11 flex-1">
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
                </Button>
                <Button variant="ghost" onClick={() => setDraft(null)} className="h-11">Cancel</Button>
              </div>
              {draft.id && (
                <div className="space-y-2 border-t pt-4">
                  <Button variant="destructive" onClick={() => setAskDelete(true)} disabled={saving} className="h-11 w-full">
                    Delete this place
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Use Delete for a place that should not be in the list at all. Use “Hide this place” if it may come back.
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={askDelete} onOpenChange={setAskDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{draft?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              People will no longer see this place in the list or on the map. It can’t be undone, but you can add the place again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete place</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default PublicPlacesAdmin;
