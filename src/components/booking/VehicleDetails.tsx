import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeIndianPhone, phoneSchema } from "@/lib/validation";

export interface VehicleDetailsValue {
  vehicleNumber: string;
  forSelf: boolean;
  driverName: string;
  driverPhone: string;
}

export const emptyVehicleDetails: VehicleDetailsValue = { vehicleNumber: "", forSelf: true, driverName: "", driverPhone: "" };

/** "ts 09 ab-1234" → "TS09AB1234" (same as the database) */
export const normalizeVehicleNumber = (n: string) => n.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

export const validVehicleNumber = (n: string) =>
  /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/.test(n) || /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/.test(n);

/** "TS09AB1234" → "TS 09 AB 1234" for display */
export const formatVehicleNumber = (n?: string | null) => {
  if (!n) return "";
  const bh = n.match(/^([0-9]{2})(BH)([0-9]{4})([A-Z]{1,2})$/);
  if (bh) return `${bh[1]} ${bh[2]} ${bh[3]} ${bh[4]}`;
  const m = n.match(/^([A-Z]{2})([0-9]{1,2})([A-Z]{0,3})([0-9]{4})$/);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(" ") : n;
};

/** Error to show, or null when everything is filled in correctly. */
export const checkVehicleDetails = (v: VehicleDetailsValue): string | null => {
  if (!validVehicleNumber(normalizeVehicleNumber(v.vehicleNumber))) return "Enter a valid vehicle number, like TS 09 AB 1234";
  if (!v.forSelf) {
    if (v.driverName.trim().length < 2) return "Enter the name of the person who will park";
    if (!phoneSchema.safeParse(normalizeIndianPhone(v.driverPhone)).success) return "Enter a valid 10-digit mobile number for the person who will park";
  }
  return null;
};

/** The values the booking functions expect */
export const vehicleRpcArgs = (v: VehicleDetailsValue) => ({
  _vehicle_number: normalizeVehicleNumber(v.vehicleNumber),
  _for_self: v.forSelf,
  _driver_name: v.forSelf ? null : v.driverName.trim(),
  _driver_phone: v.forSelf ? null : normalizeIndianPhone(v.driverPhone),
});

export const VehicleDetails = ({
  value, onChange, idPrefix,
}: { value: VehicleDetailsValue; onChange: (v: VehicleDetailsValue) => void; idPrefix: string }) => {
  const set = (patch: Partial<VehicleDetailsValue>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-number`} className="text-sm font-medium">Vehicle number</Label>
        <Input
          id={`${idPrefix}-number`}
          value={value.vehicleNumber}
          onChange={(e) => set({ vehicleNumber: e.target.value.toUpperCase() })}
          placeholder="TS 09 AB 1234"
          autoCapitalize="characters"
          autoComplete="off"
          className="h-11 text-base font-semibold tracking-wider uppercase"
        />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium" id={`${idPrefix}-who`}>Who is parking?</p>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-who`} className="grid grid-cols-2 gap-2">
          {[
            { self: true, label: "Me" },
            { self: false, label: "Friend or family" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={value.forSelf === o.self}
              onClick={() => set({ forSelf: o.self })}
              className={`h-11 rounded-xl border-2 text-sm font-semibold transition-colors ${
                value.forSelf === o.self ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {!value.forSelf && (
        <div className="space-y-3 rounded-xl bg-muted/50 p-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-dname`} className="text-sm">Their name</Label>
            <Input id={`${idPrefix}-dname`} value={value.driverName} onChange={(e) => set({ driverName: e.target.value })} placeholder="Name" className="h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-dphone`} className="text-sm">Their mobile number</Label>
            <Input id={`${idPrefix}-dphone`} type="tel" inputMode="tel" value={value.driverPhone} onChange={(e) => set({ driverPhone: e.target.value })} placeholder="98765 43210" className="h-11" />
          </div>
          <p className="text-xs text-muted-foreground">
            The arrival code shows in your My Bookings. Share it with them. The booking still counts toward your limit of 1 car and 1 bike.
          </p>
        </div>
      )}
    </div>
  );
};
