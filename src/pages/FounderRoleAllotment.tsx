import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { rpc } from "@/lib/rpc";
import { CheckCircle2, CircleAlert, Loader2, Search, ShieldCheck, UserCog, UserMinus, UserPlus } from "lucide-react";

type RoleCandidate = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
  email_verified: boolean;
  phone_verified: boolean;
  is_admin: boolean;
};

const FounderRoleAllotment = () => {
  const { isFounder } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<RoleCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<RoleCandidate | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    const { data, error } = await rpc("founder_list_role_candidates");
    if (error) {
      toast({ title: "Unable to load role candidates", description: error.message || "Please try again.", variant: "destructive" });
      setCandidates([]);
    } else {
      setCandidates((data || []) as RoleCandidate[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    if (!isFounder) {
      navigate("/admin", { replace: true });
      return;
    }
    void loadCandidates();
  }, [isFounder, navigate, loadCandidates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((person) =>
      [person.full_name, person.email, person.phone].some((value) => (value || "").toLowerCase().includes(q))
    );
  }, [candidates, search]);

  const eligibleCount = candidates.filter((person) => person.email_verified && person.phone_verified).length;
  const activeAdminCount = candidates.filter((person) => person.is_admin).length;
  const canConfirm = !!selected?.email && confirmationEmail.trim().toLowerCase() === selected.email.toLowerCase();
  const isGrant = selected ? !selected.is_admin : false;

  const submitRoleChange = async () => {
    if (!selected || !canConfirm || saving) return;
    if (isGrant && (!selected.email_verified || !selected.phone_verified)) return;
    setSaving(true);
    const { error } = await rpc("founder_set_admin_role", {
      _user_id: selected.user_id,
      _enabled: isGrant,
    });
    setSaving(false);
    if (error) {
      toast({ title: "Role not changed", description: error.message || "The database rejected this change.", variant: "destructive" });
      return;
    }
    toast({ title: isGrant ? "Admin access granted" : "Admin access removed", description: selected.email || "Role updated." });
    setSelected(null);
    setConfirmationEmail("");
    await loadCandidates();
  };

  if (!isFounder) return null;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-primary" />
          <h1 className="text-xl sm:text-2xl font-semibold">Role Allotment</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">Founder-only access. Review verification before granting or removing Admin privileges.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Registered users</p><p className="text-2xl font-semibold">{candidates.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Verified for review</p><p className="text-2xl font-semibold">{eligibleCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Current Admins</p><p className="text-2xl font-semibold">{activeAdminCount}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2"><UserCog className="h-4 w-4" /> User role review</CardTitle>
          <CardDescription>Admin assignment requires verified email and verified phone. Government ID is not required. Changes are recorded in the activity log.</CardDescription>
          <div className="relative pt-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 mt-1 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or phone" className="pl-9 max-w-md" aria-label="Search role candidates" />
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-4 sm:pt-0">
          {loading ? <div className="py-12 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead className="hidden md:table-cell">Phone</TableHead>
                  <TableHead>Email check</TableHead><TableHead>Phone check</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Action</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {filtered.map((person) => {
                    const eligible = person.email_verified && person.phone_verified;
                    return <TableRow key={person.user_id}>
                      <TableCell className="font-medium whitespace-nowrap">{person.full_name || "Name unavailable"}</TableCell>
                      <TableCell className="text-sm max-w-[220px] truncate">{person.email || "No email"}</TableCell>
                      <TableCell className="hidden md:table-cell text-sm">{person.phone || "Not provided"}</TableCell>
                      <TableCell>{person.email_verified ? <Badge className="bg-emerald-600/10 text-emerald-600 border-emerald-600/20"><CheckCircle2 className="h-3 w-3 mr-1" /> Verified</Badge> : <Badge variant="outline">Not verified</Badge>}</TableCell>
                      <TableCell>{person.phone_verified ? <Badge className="bg-emerald-600/10 text-emerald-600 border-emerald-600/20"><CheckCircle2 className="h-3 w-3 mr-1" /> Verified</Badge> : <Badge variant="outline">Not verified</Badge>}</TableCell>
                      <TableCell>{person.is_admin ? <Badge className="bg-primary/10 text-primary border-primary/20">Admin</Badge> : <Badge variant="secondary">User</Badge>}</TableCell>
                      <TableCell className="text-right">
                        {person.is_admin ? (
                          <Button size="sm" variant="outline" className="text-destructive" onClick={() => { setSelected(person); setConfirmationEmail(""); }}>
                            <UserMinus className="h-4 w-4 mr-1" /> Remove
                          </Button>
                        ) : (
                          <Button size="sm" disabled={!eligible || !person.email} onClick={() => { setSelected(person); setConfirmationEmail(""); }}>
                            <UserPlus className="h-4 w-4 mr-1" /> Assign Admin
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>;
                  })}
                  {filtered.length === 0 && <TableRow><TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">{search ? "No matching users." : "No user records found."}</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          )}
          <div className="flex justify-end border-t p-3"><Button variant="outline" size="sm" onClick={() => void loadCandidates()} disabled={loading}>Refresh list</Button></div>
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open && !saving) { setSelected(null); setConfirmationEmail(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isGrant ? "Confirm Admin assignment" : "Confirm Admin removal"}</DialogTitle>
            <DialogDescription>
              {isGrant
                ? "This grants access to the Admin dashboard and its currently configured permissions. Only continue if you have personally reviewed this person."
                : "This removes the Admin role and its assigned permissions. The account itself will remain active."}
            </DialogDescription>
          </DialogHeader>
          {selected && <div className="space-y-3">
            <div className="rounded-lg border p-3 text-sm space-y-1">
              <p><span className="text-muted-foreground">Name:</span> {selected.full_name || "Name unavailable"}</p>
              <p><span className="text-muted-foreground">Email:</span> {selected.email}</p>
              <p><span className="text-muted-foreground">Email verification:</span> {selected.email_verified ? "Verified" : "Not verified"}</p>
              <p><span className="text-muted-foreground">Phone verification:</span> {selected.phone_verified ? "Verified" : "Not verified"}</p>
            </div>
            {isGrant && (!selected.email_verified || !selected.phone_verified) && <p className="text-sm text-destructive flex gap-2"><CircleAlert className="h-4 w-4 shrink-0" /> Both email and phone must be verified before Admin access can be granted.</p>}
            <div className="space-y-2">
              <Label htmlFor="role-confirm-email">Type the user's full email to confirm</Label>
              <Input id="role-confirm-email" value={confirmationEmail} onChange={(event) => setConfirmationEmail(event.target.value)} placeholder={selected.email || "User email"} autoComplete="off" />
            </div>
          </div>}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setSelected(null); setConfirmationEmail(""); }} disabled={saving}>Cancel</Button>
            <Button variant={isGrant ? "default" : "destructive"} onClick={() => void submitRoleChange()} disabled={!canConfirm || saving || (isGrant && (!selected?.email_verified || !selected?.phone_verified))}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isGrant ? "Confirm Admin access" : "Remove Admin access"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FounderRoleAllotment;
