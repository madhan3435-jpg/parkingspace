import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { VerifiedTick } from "@/components/VerifiedTick";
import { rpc } from "@/lib/rpc";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Ban, Crown, Loader2, Mail, MapPin, Phone } from "lucide-react";
import { format } from "date-fns";

/** What admin_user_details() returns (update 29). Money and the ID number come only for the founder. */
interface UserDetails {
  viewer_is_founder: boolean;
  is_founder: boolean;
  roles: string[];
  profile: {
    user_id: string;
    user_code: string | null;
    full_name: string | null;
    phone: string | null;
    email: string | null;
    city: string | null;
    state: string | null;
    joined_at: string;
    last_login_at: string | null;
    phone_verified: boolean;
    is_verified: boolean;
    govt_id_verified: boolean;
    govt_id_type: string | null;
    has_govt_id: boolean;
    govt_id_number?: string | null;
    is_blocked: boolean;
    blocked_at: string | null;
    blocked_reason: string | null;
    closed_at: string | null;
  };
  vehicles: { number: string; type: string; name: string | null }[];
  warnings: { message: string; severity: string | null; created_at: string | null }[];
  spaces: { id: string; name: string; address: string | null; status: string; monthly_price: number | null; deleted: boolean; latitude: number | null; longitude: number | null; images: string[]; hourly_rate: number | null; car_rate: number | null; bike_rate: number | null; is_available: boolean | null }[];
  bookings_made_count: number;
  bookings_made: Booking[];
  bookings_received_count: number;
  bookings_received: Booking[];
  ratings: {
    as_car_partner: { count: number; average: number | null };
    for_spaces: { count: number; average: number | null };
    given: number;
  };
  money: { paid: number; earned: number; fee: number; unpaid_bookings: number } | null;
}

interface Booking {
  id: string;
  space_name: string | null;
  booking_type: string;
  status: string;
  start_time: string;
  end_time: string;
  vehicle_number?: string | null;
  car_partner_name?: string;
  paid: boolean;
  total_amount?: number;
  amount?: number;
}

interface UserDetailsDialogProps {
  /** The person to show; null keeps the screen closed */
  userId: string | null;
  onClose: () => void;
  /** Changes when the dashboard has blocked, unblocked or verified this person, so the screen reads again */
  stamp?: string;
  /** Open the dashboard's own Warn and Block boxes. Left out for admins and the founder. */
  onWarn?: (userId: string) => void;
  onBlock?: (userId: string) => void;
}

const ROLE_TEXT: Record<string, string> = { driver: "Space Seeker", owner: "Space Provider", admin: "Admin" };
const STATUS_TEXT: Record<string, string> = {
  pending: "Waiting", confirmed: "Accepted", active: "On now", completed: "Over", cancelled: "Cancelled",
  approved: "Listed", rejected: "Rejected", suspended: "Suspended",
};

const rupees = (n: number | null | undefined) => `₹${Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const day = (iso: string | null | undefined) => (iso ? format(new Date(iso), "d MMM yyyy") : "");
const idName = (type: string | null) => (type ? type.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "ID");

const Section = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-semibold">
      <span>{title}</span>
      {note && <span className="text-xs font-normal text-muted-foreground">{note}</span>}
    </h3>
    {children}
  </section>
);

const None = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

const BookingList = ({ rows, total, founder }: { rows: Booking[]; total: number; founder: boolean }) => (
  <>
    <ul className="divide-y rounded-lg border">
      {rows.map((b) => {
        const money = b.total_amount ?? b.amount;
        return (
          <li key={b.id} className="flex items-start justify-between gap-3 p-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{b.space_name ?? "A space"}</p>
              <p className="text-xs text-muted-foreground">
                {b.booking_type === "monthly" ? "30-day pass" : "Hourly"}, {day(b.start_time)} to {day(b.end_time)}
              </p>
              {(b.car_partner_name || b.vehicle_number) && (
                <p className="truncate text-xs text-muted-foreground">{b.car_partner_name ?? b.vehicle_number}</p>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs font-medium">{STATUS_TEXT[b.status] ?? b.status}</p>
              {founder && money !== undefined && (
                <p className="text-xs text-muted-foreground">{rupees(money)}{b.paid ? ", paid" : ""}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
    {total > rows.length && <p className="mt-1 text-xs text-muted-foreground">The newest {rows.length} of {total}. The rest are in Bookings.</p>}
  </>
);

/** Admin > Users > one person. The founder also gets money and the ID number. Chats are never shown here. */
export const UserDetailsDialog = ({ userId, onClose, stamp, onWarn, onBlock }: UserDetailsDialogProps) => {
  const { toast } = useToast();
  const [verificationBusy, setVerificationBusy] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-user-details", userId],
    enabled: !!userId,
    staleTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await rpc("admin_user_details", { _user_id: userId });
      if (error) throw error;
      return data as UserDetails;
    },
  });

  // The dashboard blocked, unblocked or verified this person: read again
  useEffect(() => {
    if (userId && stamp !== undefined) refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);

  const p = data?.profile;
  const setVerified = async () => {
    if (!founder || !p || verificationBusy) return;
    setVerificationBusy(true);
    const { error: updateError } = await rpc("founder_set_user_verified", {
      _user_id: p.user_id,
      _verified: !p.is_verified,
    });
    setVerificationBusy(false);
    if (updateError) {
      toast({ title: "Unable to update verification", description: updateError.message, variant: "destructive" });
      return;
    }
    toast({ title: "Verification updated", description: `TPS Verified badge ${p.is_verified ? "removed" : "granted"}.` });
    await refetch();
  };
  const founder = !!data?.viewer_is_founder;
  const isStaff = !!data && (data.is_founder || data.roles.includes("admin"));
  const roleText = data
    ? data.is_founder ? "Founder" : data.roles.map((r) => ROLE_TEXT[r] ?? r).join(", ") || "No role"
    : "";
  const stars = (r: { count: number; average: number | null }) =>
    r.count > 0 ? `${r.average} out of 5, from ${r.count} rating${r.count > 1 ? "s" : ""}` : "No ratings yet";

  return (
    <Dialog open={!!userId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            <span className="truncate">{p?.full_name || (data ? "No name" : "User")}</span>
            <VerifiedTick show={p?.is_verified} />
          </DialogTitle>
          <DialogDescription>
            {p ? `${roleText}. Joined ${day(p.joined_at)}.` : "Details of this person"}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : error || !data || !p ? (
          <p className="py-4 text-sm text-muted-foreground">
            The details could not be loaded ({(error as { message?: string } | null)?.message ?? "no data"}).
            If update 29 SQL has not been run in Supabase yet, run it and try again.
          </p>
        ) : (
          <div className="space-y-5">
            {(p.is_blocked || p.closed_at) && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                {p.is_blocked && (
                  <p>
                    <span className="font-semibold">Blocked from the app</span>
                    {p.blocked_at ? ` on ${day(p.blocked_at)}` : ""}. {p.blocked_reason ? `Reason: ${p.blocked_reason}` : "No reason was written."}
                  </p>
                )}
                {p.closed_at && <p><span className="font-semibold">Account closed</span> by the person on {day(p.closed_at)}.</p>}
              </div>
            )}

            <Section title="Contact">
              <div className="space-y-1.5 text-sm">
                {p.phone ? (
                  <a href={`tel:${p.phone}`} className="flex min-h-[44px] items-center gap-2 rounded-lg border px-3 font-medium text-primary">
                    <Phone className="h-4 w-4 shrink-0" /> {p.phone}
                    <span className="ml-auto text-xs font-normal text-muted-foreground">{p.phone_verified ? "Checked by OTP" : "Not checked"}</span>
                  </a>
                ) : <None>No phone number given.</None>}
                {p.email && (
                  <a href={`mailto:${p.email}`} className="flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-primary">
                    <Mail className="h-4 w-4 shrink-0" /> <span className="truncate">{p.email}</span>
                  </a>
                )}
                <p className="text-xs text-muted-foreground">
                  {p.last_login_at ? `Last logged in on ${day(p.last_login_at)}.` : "Has not logged in yet."}
                </p>
              </div>
            </Section>

            <Section title="Registered Location">
              {p.city && p.state ? (
                <div className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                  <MapPin className="h-4 w-4 shrink-0 text-primary" />
                  <span className="font-medium">{p.city}, {p.state}</span>
                </div>
              ) : <None>Location has not been provided yet.</None>}
            </Section>

            <Section title="TPS User ID">
              {p.user_code ? (
                <p className="font-mono text-sm font-semibold tracking-wide">{p.user_code}</p>
              ) : <None>TPS ID not assigned yet.</None>}
            </Section>

            {founder && (
              <Section title="TPS Verified badge" note="Founder-only control">
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.is_verified ? "Verified badge is active" : "No TPS Verified badge"}</p>
                    <p className="text-xs text-muted-foreground">Separate from email verification and government ID checks.</p>
                  </div>
                  <Button type="button" variant={p.is_verified ? "outline" : "default"} disabled={verificationBusy} onClick={setVerified}>
                    {verificationBusy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                    {p.is_verified ? "Remove badge" : "Mark verified"}
                  </Button>
                </div>
              </Section>
            )}

            <Section title="Government ID">
              {!p.has_govt_id ? <None>Not provided.</None> : (
                <div className="text-sm">
                  <p>{idName(p.govt_id_type)}, {p.govt_id_verified ? "checked" : "not checked yet"}</p>
                  {founder && p.govt_id_number && (
                    <p className="mt-1 flex items-center gap-1.5 font-mono text-sm">
                      <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Founder only" /> {p.govt_id_number}
                    </p>
                  )}
                </div>
              )}
            </Section>

            {founder && data.money && (
              <Section title="Money" note="Only the founder sees this">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ["Paid as Space Seeker", data.money.paid],
                    ["Earned as Space Provider", data.money.earned],
                    ["Fee kept by the app", data.money.fee],
                  ].map(([label, value]) => (
                    <div key={label as string} className="rounded-lg border p-2.5">
                      <p className="text-base font-bold">{rupees(value as number)}</p>
                      <p className="text-[11px] leading-snug text-muted-foreground">{label}</p>
                    </div>
                  ))}
                </div>
                {data.money.unpaid_bookings > 0 && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {data.money.unpaid_bookings} booking{data.money.unpaid_bookings > 1 ? "s" : ""} not paid yet.
                  </p>
                )}
              </Section>
            )}

            <Section title={`Warnings (${data.warnings.length})`}>
              {data.warnings.length === 0 ? <None>None.</None> : (
                <ul className="divide-y rounded-lg border">
                  {data.warnings.map((w, i) => (
                    <li key={i} className="p-2.5">
                      <p className="whitespace-pre-wrap break-words text-sm">{w.message}</p>
                      <p className="text-xs text-muted-foreground">{w.severity ? `${w.severity}, ` : ""}{day(w.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={`Vehicles (${data.vehicles.length})`}>
              {data.vehicles.length === 0 ? <None>None saved.</None> : (
                <div className="flex flex-wrap gap-1.5">
                  {data.vehicles.map((v, i) => (
                    <Badge key={i} variant="outline" className="text-xs font-medium">
                      {v.number}{v.name ? `, ${v.name}` : ""} ({v.type})
                    </Badge>
                  ))}
                </div>
              )}
            </Section>

            <Section title={`Spaces (${data.spaces.length})`}>
              {data.spaces.length === 0 ? <None>Has not listed a space.</None> : (
                <ul className="divide-y rounded-lg border">
                  {data.spaces.map((s) => (
                    <li key={s.id} className="flex items-start justify-between gap-3 p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{s.name}</p>
                        {s.address && <p className="text-xs text-muted-foreground">{s.address}</p>}
                        {s.latitude != null && s.longitude != null && <a className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline" href={`https://www.google.com/maps?q=${s.latitude},${s.longitude}`} target="_blank" rel="noreferrer"><MapPin className="h-3 w-3" /> View on map</a>}
                        <p className="mt-1 text-xs text-muted-foreground">{s.is_available === false ? "Unavailable" : "Availability not restricted"}{s.hourly_rate != null ? ` · ₹${Number(s.hourly_rate).toLocaleString("en-IN")}/hour` : ""}{s.car_rate != null ? ` · Car ₹${Number(s.car_rate).toLocaleString("en-IN")}` : ""}{s.bike_rate != null ? ` · Bike ₹${Number(s.bike_rate).toLocaleString("en-IN")}` : ""}</p>
                        {s.images?.[0] && (s.images[0].startsWith("https://") || s.images[0].startsWith("http://")) && <a className="mt-1 inline-block text-xs text-primary hover:underline" href={s.images[0]} target="_blank" rel="noreferrer">View parking photo</a>}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-medium">{s.deleted ? "Deleted" : STATUS_TEXT[s.status] ?? s.status}</p>
                        {s.monthly_price != null && <p className="text-xs text-muted-foreground">{rupees(s.monthly_price)} for 30 days</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={`Bookings they made (${data.bookings_made_count})`}>
              {data.bookings_made.length === 0 ? <None>None.</None>
                : <BookingList rows={data.bookings_made} total={data.bookings_made_count} founder={founder} />}
            </Section>

            <Section title={`Bookings at their spaces (${data.bookings_received_count})`}>
              {data.bookings_received.length === 0 ? <None>None.</None>
                : <BookingList rows={data.bookings_received} total={data.bookings_received_count} founder={founder} />}
            </Section>

            <Section title="Ratings">
              <div className="space-y-0.5 text-sm">
                <p><span className="text-muted-foreground">As a Space Seeker:</span> {stars(data.ratings.as_car_partner)}</p>
                <p><span className="text-muted-foreground">Their spaces:</span> {stars(data.ratings.for_spaces)}</p>
                <p><span className="text-muted-foreground">Ratings they gave:</span> {data.ratings.given}</p>
              </div>
            </Section>

            {!isStaff && (onWarn || onBlock) && (
              <div className="grid grid-cols-2 gap-2">
                {onWarn && (
                  <Button variant="outline" className="h-11" onClick={() => onWarn(p.user_id)}>
                    <AlertTriangle className="mr-1.5 h-4 w-4" /> Send warning
                  </Button>
                )}
                {onBlock && (
                  <Button variant="outline" className="h-11" onClick={() => onBlock(p.user_id)}>
                    <Ban className="mr-1.5 h-4 w-4" /> {p.is_blocked ? "Unblock" : "Block"}
                  </Button>
                )}
              </div>
            )}

            <p className="text-xs text-muted-foreground">Chats are not shown here.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default UserDetailsDialog;
