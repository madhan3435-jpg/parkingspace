import { useCallback, useEffect, useMemo, useState } from "react";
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
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";
import { CheckedBadge } from "@/components/CheckedBadge";
import { Car, Home, Loader2, Plus, X } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { NOTE_MAX, type CarSize, type PhoneVisibility, type SpaceKind } from "@/lib/spaceDetails";
import { SpaceDetailFields, emptySpaceDetailDraft, type SpaceDetailDraft } from "@/components/owner/SpaceDetailFields";

interface AdminSpace {
  id: string;
  name: string;
  address: string;
  city: string | null;
  owner_id: string;
  partner_name: string | null;
  partner_phone: string | null;
  monthly_enabled: boolean;
  monthly_price: number | null;
  status: string;
  is_available: boolean;
  closed_from: string | null;
  closed_until: string | null;
  images: string[];
  latitude: number | null;
  longitude: number | null;
  admin_checked: boolean;
  deleted_at: string | null;
  created_at: string;
  open_bookings: number;
}

type Draft = { name: string; address: string; price: string; pin: string };

/** The answers the Space Provider gave about the space (read when a space is opened) */
type DetailRow = {
  space_kind: string | null; is_covered: boolean | null; max_car_size: string | null;
  phone_visibility: string | null; description: string | null;
  car_capacity: number | null; bike_capacity: number | null;
};

const hasPrice = (s: AdminSpace) => s.monthly_enabled && Number(s.monthly_price) > 0;
const hasPin = (s: AdminSpace) => !!Number(s.latitude) && !!Number(s.longitude);
const rupees = (n: number | null) => `₹${Number(n ?? 0).toLocaleString("en-IN")}`;

/** One plain line that says where the space stands right now. */
const stateOf = (s: AdminSpace): { text: string; warn: boolean } => {
  if (s.deleted_at) return { text: "Removed", warn: true };
  if (s.status === "pending") return { text: "Waiting for approval", warn: true };
  if (s.status !== "approved") return { text: s.status === "rejected" ? "Rejected" : "Suspended", warn: true };
  if (s.monthly_enabled && !hasPrice(s)) return { text: "Monthly price missing", warn: true };
  if (!s.monthly_enabled) return { text: "Contact listing · no monthly pass", warn: false };
  if (!s.is_available) return { text: "Bookings switched off", warn: false };
  const now = Date.now();
  if (s.closed_from && new Date(s.closed_from).getTime() <= now && (!s.closed_until || new Date(s.closed_until).getTime() > now)) {
    return { text: "Closed for now", warn: false };
  }
  return { text: "Taking bookings", warn: false };
};

/** "17.4490, 78.3831" (as copied from Google Maps) → numbers, or null when empty / wrong. */
const parsePin = (text: string): { lat: number; lng: number } | null | "bad" => {
  const t = text.trim();
  if (!t) return null;
  const m = t.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return "bad";
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : "bad";
};

const toDraft = (s: AdminSpace): Draft => ({
  name: s.name ?? "",
  address: s.address ?? "",
  price: hasPrice(s) ? String(Number(s.monthly_price)) : "",
  pin: hasPin(s) ? `${Number(s.latitude)}, ${Number(s.longitude)}` : "",
});

interface Props {
  /** Opens the existing "add a space" form of the admin dashboard */
  onAdd?: () => void;
  /** Called after any change, so the numbers at the top of the dashboard follow */
  onChanged?: () => void;
}

/** Admin: every private space with its Space Provider. Modify, check, manage photos, remove. */
export const PrivateSpacesAdmin = ({ onAdd, onChanged }: Props) => {
  const { toast } = useToast();
  const [spaces, setSpaces] = useState<AdminSpace[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "remove" } | { kind: "photo"; url: string }>(null);
  // Details of the open space: kind, covered, car size, note, who sees the number
  const [details, setDetails] = useState<SpaceDetailDraft | null>(null);
  const [note, setNote] = useState("");
  const [takesCars, setTakesCars] = useState(true);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await rpc("admin_list_spaces");
    if (error) {
      setLoadError(error.message);
    } else {
      setLoadError(null);
      setSpaces(((data ?? []) as AdminSpace[]).map((s) => ({ ...s, images: s.images ?? [] })));
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = spaces.find((s) => s.id === openId) ?? null;
  const live = spaces.filter((s) => !s.deleted_at);
  const removedCount = spaces.length - live.length;

  const shown = useMemo(() => {
    const t = query.trim().toLowerCase();
    return spaces.filter((s) =>
      (showRemoved ? !!s.deleted_at : !s.deleted_at) &&
      (!t || [s.name, s.address, s.city, s.partner_name, s.partner_phone].some((v) => (v ?? "").toLowerCase().includes(t))));
  }, [spaces, query, showRemoved]);

  const loadDetails = useCallback(async (id: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from("parking_spaces") as any)
      .select("space_kind, is_covered, max_car_size, phone_visibility, description, car_capacity, bike_capacity")
      .eq("id", id).maybeSingle();
    if (error || !data) {
      setDetails(null);
      setDetailsError(error?.message ?? "Not found");
      return;
    }
    const d = data as DetailRow;
    setDetailsError(null);
    setTakesCars((d.car_capacity ?? 0) > 0 || !((d.bike_capacity ?? 0) > 0));
    setNote(d.description ?? "");
    setDetails({
      ...emptySpaceDetailDraft,
      kind: (d.space_kind as SpaceKind) || "",
      covered: d.space_kind ? !!d.is_covered : d.is_covered ? true : null,
      maxCarSize: (d.max_car_size as CarSize) || "",
      phoneVisibility: (d.phone_visibility as PhoneVisibility) === "all" ? "all" : "after_accept",
    });
  }, []);

  const openSpace = (s: AdminSpace) => {
    setOpenId(s.id); setDraft(toDraft(s));
    setDetails(null); setDetailsError(null); setNote("");
    if (!s.deleted_at) loadDetails(s.id);
  };
  const close = () => { setOpenId(null); setDraft(null); setDetails(null); };

  /** Runs one admin action, shows what happened, and reloads the list. */
  const run = async (action: () => PromiseLike<{ error: { message: string } | null; data?: unknown }>, done: string | ((data: unknown) => string)) => {
    setBusy(true);
    const { error, data } = await action();
    setBusy(false);
    if (error) {
      toast({ title: "Not done", description: error.message, variant: "destructive" });
      return false;
    }
    toast({ title: typeof done === "function" ? done(data) : done });
    await load();
    onChanged?.();
    return true;
  };

  const save = async () => {
    if (!open || !draft) return;
    const pin = parsePin(draft.pin);
    if (pin === "bad") {
      toast({ title: "Check the map pin", description: "Paste it like 17.4490, 78.3831 or leave it as it is.", variant: "destructive" });
      return;
    }
    const price = draft.price.trim() === "" ? null : Number(draft.price);
    if (price !== null && !(price > 0)) {
      toast({ title: "Check the price", description: "Type the price for 30 days in rupees, numbers only.", variant: "destructive" });
      return;
    }
    await run(
      () => rpc("admin_update_space", {
        _space_id: open.id, _name: draft.name, _address: draft.address, _monthly_price: price,
        _latitude: pin ? pin.lat : null, _longitude: pin ? pin.lng : null,
      }),
      (data) => (typeof data === "string" ? data : "Saved"),
    );
  };

  const saveDetails = async () => {
    if (!open || !details) return;
    const ok = await run(
      () => rpc("admin_set_space_details", {
        _space_id: open.id,
        _kind: details.kind || null,
        _covered: details.covered,
        _max_car_size: takesCars ? details.maxCarSize || null : null,
        _note: note.trim(),
        _phone_visibility: details.phoneVisibility,
      }),
      (data) => (typeof data === "string" ? data : "Saved"),
    );
    if (ok) loadDetails(open.id);
  };

  const setStatus = (status: "approved" | "rejected") => open && run(
    () => supabase.from("parking_spaces").update({ status } as never).eq("id", open.id),
    status === "approved" ? "Space approved" : "Space rejected",
  );

  const setChecked = (checked: boolean) => open && run(
    () => rpc("admin_set_space_checked", { _space_id: open.id, _checked: checked }),
    checked ? "Marked as checked. The Space Provider has been notified." : "Check removed",
  );

  const doConfirm = async () => {
    if (!open || !confirm) return;
    const c = confirm;
    setConfirm(null);
    if (c.kind === "photo") {
      await run(() => rpc("admin_remove_space_photo", { _space_id: open.id, _url: c.url }), "Photo removed. The Space Provider has been notified.");
    } else if (await run(() => rpc("admin_delete_space", { _space_id: open.id }), "Space removed. The Space Provider has been notified.")) {
      close();
    }
  };

  const restore = async () => {
    if (!open) return;
    if (await run(() => rpc("admin_restore_space", { _space_id: open.id }), "Space put back, with bookings switched off")) close();
  };

  const set = <K extends keyof Draft>(key: K, value: string) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="text-foreground flex items-center gap-2 text-base sm:text-lg">
          <Home className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
          Private spaces
        </CardTitle>
        <CardDescription className="text-muted-foreground text-sm">
          Spaces listed by Space Providers, booked with a monthly pass.
          {!loading && !loadError && ` ${live.length} space${live.length === 1 ? "" : "s"} · ${live.filter((s) => s.admin_checked).length} checked · ${live.filter((s) => s.images.length === 0).length} without a photo · ${live.filter((s) => s.status === "pending").length} waiting for approval.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by space, area, partner or number" className="h-10 max-w-xs" aria-label="Search private spaces" />
          {removedCount > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showRemoved} onCheckedChange={setShowRemoved} aria-label="Show removed spaces" />
              Show removed ({removedCount})
            </label>
          )}
          {onAdd && (
            <Button size="sm" className="ml-auto h-10" onClick={onAdd}>
              <Plus className="mr-1.5 h-4 w-4" /> Add a space
            </Button>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : loadError ? (
          <p className="py-6 text-sm text-muted-foreground">
            The list could not be loaded ({loadError}). If update 22 SQL has not been run in Supabase yet, run it and refresh.
          </p>
        ) : spaces.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No private spaces have been listed yet.</p>
        ) : (
          <ul className="max-h-[560px] divide-y overflow-y-auto rounded-lg border">
            {shown.map((s) => {
              const st = stateOf(s);
              return (
                <li key={s.id} className="flex items-center gap-3 p-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {s.images[0]
                      ? <img src={s.images[0]} alt="" className="h-full w-full object-cover" loading="lazy" />
                      : <div className="flex h-full w-full items-center justify-center"><Car className="h-5 w-5 text-muted-foreground/40" /></div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                      <span className="truncate">{s.name}</span>
                      <CheckedBadge show={s.admin_checked} small />
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{s.address}{s.city ? ` · ${s.city}` : ""}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.partner_name || "No name"}{s.partner_phone ? ` · ${s.partner_phone}` : ""}
                      {" · "}{hasPrice(s) ? `${rupees(s.monthly_price)} / 30 days` : "No price yet"}
                      {" · "}<span className={st.warn ? "font-semibold text-amber-700 dark:text-amber-300" : ""}>{st.text}</span>
                      {s.open_bookings > 0 && ` · ${s.open_bookings} open booking${s.open_bookings > 1 ? "s" : ""}`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => openSpace(s)}>Open</Button>
                </li>
              );
            })}
            {shown.length === 0 && <li className="p-4 text-sm text-muted-foreground">Nothing matches.</li>}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{open?.name}</DialogTitle>
            <DialogDescription>
              {open && <>Space Provider: {open.partner_name || "No name"}{open.partner_phone ? ` · ${open.partner_phone}` : ""}. {stateOf(open).text}.</>}
            </DialogDescription>
          </DialogHeader>

          {open && draft && (open.deleted_at ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                This space was removed on {new Date(open.deleted_at).toLocaleDateString("en-IN")}. Its finished bookings are kept.
                Putting it back returns it to the Space Provider’s My Spaces with bookings switched off.
              </p>
              <Button onClick={restore} disabled={busy} className="h-11 w-full">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Put this space back
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              {open.status === "pending" && (
                <div className="flex gap-2 rounded-lg bg-muted/50 p-3">
                  <Button className="h-10 flex-1" disabled={busy} onClick={() => setStatus("approved")}>Approve</Button>
                  <Button className="h-10 flex-1" variant="outline" disabled={busy} onClick={() => setStatus("rejected")}>Reject</Button>
                </div>
              )}

              {/* Modify */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ps-name">Name</Label>
                  <Input id="ps-name" value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ps-address">Address</Label>
                  <Input id="ps-address" value={draft.address} onChange={(e) => set("address", e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ps-price">Price for 30 days (₹)</Label>
                    <Input id="ps-price" value={draft.price} onChange={(e) => set("price", e.target.value.replace(/[^\d.]/g, ""))} inputMode="numeric" placeholder="No price yet" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ps-pin">Map pin</Label>
                    <Input id="ps-pin" value={draft.pin} onChange={(e) => set("pin", e.target.value)} placeholder="17.4490, 78.3831" inputMode="decimal" />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  For the pin: in Google Maps, right-click the parking spot and click the numbers at the top to copy them.
                  The Space Provider gets a message saying what you changed.
                </p>
                <Button onClick={save} disabled={busy} className="h-11 w-full">
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes
                </Button>
              </div>

              {/* Details the Space Provider gave */}
              <div className="space-y-3 border-t pt-4">
                <p className="text-sm font-medium">Details of the space</p>
                {detailsError ? (
                  <p className="text-xs text-muted-foreground">
                    The details could not be loaded ({detailsError}). If update 25 SQL has not been run in Supabase yet, run it and refresh.
                  </p>
                ) : !details ? (
                  <div className="flex justify-center py-3"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
                ) : (
                  <>
                    {!details.kind && (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                        The Space Provider has not answered these yet. You can fill them in, or leave them.
                      </p>
                    )}
                    <SpaceDetailFields value={details} onChange={setDetails} takesCars={takesCars} idPrefix="admin-space" />
                    <div className="space-y-1.5">
                      <Label htmlFor="ps-note">Note from the Space Provider</Label>
                      <Textarea id="ps-note" value={note} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} maxLength={NOTE_MAX} rows={3} placeholder="No note" />
                      <p className="text-right text-xs text-muted-foreground">{note.length}/{NOTE_MAX}</p>
                    </div>
                    <Button onClick={saveDetails} disabled={busy} variant="outline" className="h-11 w-full">
                      {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save details
                    </Button>
                    <p className="text-xs text-muted-foreground">The Space Provider gets a message saying what you changed.</p>
                  </>
                )}
              </div>

              {/* Photos */}
              <div className="space-y-2">
                <p className="text-sm font-medium">Photos ({open.images.length})</p>
                {open.images.length === 0 ? (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                    No photo added yet. Photos are optional; the space can still appear in search.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {open.images.map((url, i) => (
                      <div key={url} className="relative aspect-square overflow-hidden rounded-lg border bg-muted">
                        <a href={url} target="_blank" rel="noopener noreferrer">
                          <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                        </a>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirm({ kind: "photo", url })}
                          className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-background/90 shadow"
                          aria-label={`Remove photo ${i + 1}`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Verify */}
              <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 p-3">
                <div>
                  <p className="text-sm font-medium">Checked by TheParkingSpace</p>
                  <p className="text-xs text-muted-foreground">
                    Turn on only after you have checked that this space is real. Space Seekers see it on the listing.
                    It turns off by itself if the Space Provider changes the address or the pin.
                  </p>
                </div>
                <Switch checked={open.admin_checked} disabled={busy || open.status !== "approved"} onCheckedChange={setChecked} aria-label="Checked by TheParkingSpace" />
              </div>

              {/* Remove */}
              <div className="space-y-2 border-t pt-4">
                <Button variant="destructive" className="h-11 w-full" disabled={busy || open.open_bookings > 0} onClick={() => setConfirm({ kind: "remove" })}>
                  Remove this space
                </Button>
                <p className="text-xs text-muted-foreground">
                  {open.open_bookings > 0
                    ? `Not possible now: ${open.open_bookings} open booking${open.open_bookings > 1 ? "s" : ""}. It can be removed after they finish or are cancelled.`
                    : "It disappears from search and from the Space Provider’s My Spaces. Finished bookings are kept, and you can put it back later."}
                </p>
              </div>
            </div>
          ))}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === "photo" ? "Remove this photo?" : `Remove “${open?.name}”?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "photo"
                ? (open && open.images.length === 1
                    ? "This is the last photo. Photos are optional, so the space can still appear in search. The Space Provider gets a message."
                    : "The Space Provider gets a message that a photo was removed.")
                : "The space disappears from search and from the Space Provider’s My Spaces. They get a message. You can put it back later from “Show removed”."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={doConfirm}>{confirm?.kind === "photo" ? "Remove photo" : "Remove space"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default PrivateSpacesAdmin;
