import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { MapPin } from "lucide-react";
import { CityStateFields } from "@/components/CityStateFields";

/** Existing accounts are asked once until their city and state are saved. */
export const UserLocationPrompt = () => {
  const { user, loading, roleLoading } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [city, setCity] = useState("");
  const [state, setState] = useState("");

  useEffect(() => {
    let active = true;
    if (!user || loading || roleLoading) { setOpen(false); return; }
    setChecking(true);
    const checkLocation = async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("city,state")
          .eq("user_id", user.id)
          .maybeSingle();
        if (!active) return;
        if (error) {
          console.error("Could not check profile location:", error);
          return;
        }
        const missing = !data?.city?.trim() || !data?.state?.trim();
        if (missing) {
          setCity(data?.city ?? "");
          setState(data?.state ?? "");
          setOpen(true);
        } else {
          setOpen(false);
        }
      } catch (error) {
        if (active) console.error("Could not check profile location:", error);
      } finally {
        if (active) setChecking(false);
      }
    };
    void checkLocation();
    return () => { active = false; };
  }, [user?.id, loading, roleLoading]);

  const save = async () => {
    const cleanCity = city.trim().replace(/\s+/g, " ");
    const cleanState = state.trim().replace(/\s+/g, " ");
    if (cleanCity.length < 2 || cleanCity.length > 100 || cleanState.length < 2 || cleanState.length > 100) {
      toast({ title: "Please enter a valid city and state", description: "Each field must contain 2–100 characters.", variant: "destructive" });
      return;
    }
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ city: cleanCity, state: cleanState }).eq("user_id", user.id);
    setSaving(false);
    if (error) {
      toast({ title: "Could not save location", description: error.message, variant: "destructive" });
      return;
    }
    setOpen(false);
    toast({ title: "Location saved", description: "Your city and state have been updated." });
  };

  if (!user || checking) return null;
  return (
    <Dialog open={open} onOpenChange={() => { /* Complete the required location step before continuing. */ }}>
      <DialogContent className="sm:max-w-md" onEscapeKeyDown={e => e.preventDefault()} onPointerDownOutside={e => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> Add your location</DialogTitle>
          <DialogDescription>Help TheParkingSpace understand where our users are joining from. We only ask for your city and state—not GPS or your exact address.</DialogDescription>
        </DialogHeader>
        <CityStateFields city={city} state={state} idPrefix="profile-location" onChange={({ city, state }) => { setCity(city); setState(state); }} className="grid grid-cols-1 gap-4 sm:grid-cols-2 py-2" />
        <DialogFooter><Button onClick={save} disabled={saving}>{saving ? "Saving..." : "Save location"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
