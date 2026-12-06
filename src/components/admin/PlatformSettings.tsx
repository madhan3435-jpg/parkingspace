import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  useAppSettings, useInvalidateAppSettings, saveAppSetting,
  REQUIRED_FIELD_LABELS, type RequiredFields,
} from "@/hooks/useAppSettings";
import { Loader2, Save, Percent, ListChecks, BadgeCheck } from "lucide-react";

export const PlatformSettings = () => {
  const { toast } = useToast();
  const { settings, loading } = useAppSettings();
  const invalidate = useInvalidateAppSettings();

  const [commission, setCommission] = useState("0");
  const [autoApprove, setAutoApprove] = useState(true);
  const [hourly, setHourly] = useState(false);
  const [required, setRequired] = useState<RequiredFields>(settings.requiredFields);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    setCommission(String(settings.commissionPercent));
    setAutoApprove(settings.autoApproveListings);
    setHourly(settings.hourlyEnabled);
    setRequired(settings.requiredFields);
  }, [loading, settings]);

  const save = async () => {
    const pct = Number(commission);
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
      toast({ title: "Check the commission", description: "Enter a number between 0 and 50.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const results = await Promise.all([
      saveAppSetting("commission", { percent: Math.round(pct * 100) / 100 }),
      saveAppSetting("auto_approve", { listings: autoApprove }),
      saveAppSetting("booking_modes", { hourly }),
      saveAppSetting("required_fields", { ...required }),
    ]);
    setSaving(false);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      toast({ title: "Couldn't save settings", description: failed.error.message, variant: "destructive" });
      return;
    }
    invalidate();
    toast({ title: "Settings saved", description: "Changes apply to new bookings and listings right away." });
  };

  const example = 100;
  const fee = Math.round(example * (Number(commission) || 0)) / 100;

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="text-foreground flex items-center gap-2 text-base sm:text-lg">
          <BadgeCheck className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
          Platform Settings
        </CardTitle>
        <CardDescription className="text-muted-foreground text-sm">
          These are saved in the database and apply to everyone.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            {/* Commission */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold flex items-center gap-2"><Percent className="h-4 w-4" />Commission / platform fee</h3>
              <div className="flex items-center gap-3">
                <Input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={commission}
                  onChange={(e) => setCommission(e.target.value)}
                  className="w-28"
                  aria-label="Commission percent"
                />
                <span className="text-sm text-muted-foreground">% of each booking</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Added on top of the Space Provider's price and shown to the Space Seeker before booking.
                Example: a ₹{example} booking → Space Seeker pays ₹{example + fee}, Space Provider gets ₹{example}, platform earns ₹{fee}.
                Existing bookings keep the fee they were made with.
              </p>
            </div>

            {/* Auto-approve */}
            <div className="flex items-center justify-between gap-4 p-3 bg-muted/50 rounded-lg">
              <div>
                <p className="font-medium text-sm">Auto-approve new listings</p>
                <p className="text-xs text-muted-foreground">
                  On: listings go live immediately. Off: you approve them in the Spaces tab.
                </p>
              </div>
              <Switch checked={autoApprove} onCheckedChange={setAutoApprove} aria-label="Auto-approve new listings" />
            </div>

            {/* Hourly booking */}
            <div className="flex items-center justify-between gap-4 p-3 bg-muted/50 rounded-lg">
              <div>
                <p className="font-medium text-sm">Hourly booking</p>
                <p className="text-xs text-muted-foreground">
                  Off: spaces are booked with a monthly pass only. On: Space Seekers can also book by the hour.
                </p>
              </div>
              <Switch checked={hourly} onCheckedChange={setHourly} aria-label="Hourly booking" />
            </div>

            {/* Mandatory fields */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold flex items-center gap-2"><ListChecks className="h-4 w-4" />Mandatory fields</h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {(Object.keys(REQUIRED_FIELD_LABELS) as (keyof RequiredFields)[]).map((key) => (
                  <div key={key} className="flex items-center justify-between gap-3 p-3 bg-muted/50 rounded-lg">
                    <div className="min-w-0">
                      <Label htmlFor={`req-${key}`} className="text-sm font-medium">{REQUIRED_FIELD_LABELS[key].label}</Label>
                      <p className="text-xs text-muted-foreground">{REQUIRED_FIELD_LABELS[key].hint}</p>
                    </div>
                    <Switch
                      id={`req-${key}`}
                      checked={required[key]}
                      onCheckedChange={(v) => setRequired((r) => ({ ...r, [key]: v }))}
                    />
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Applies to new sign-ups, profile saves and new listings. Existing listings aren't affected.
              </p>
            </div>

            <Button onClick={save} disabled={saving} className="w-full sm:w-auto">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save settings
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default PlatformSettings;
