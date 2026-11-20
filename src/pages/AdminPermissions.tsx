import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { ShieldCheck, Loader2, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";

const permissionGroups = [
  { title: "Dashboard", items: [
    ["view_dashboard", "View dashboard", "Summary cards and operational overview"],
    ["view_analytics", "View analytics", "Traffic, usage and performance analytics"],
  ]},
  { title: "Customers", items: [
    ["view_customers", "View customer details", "Access customer names, contact details and profiles"],
    ["manage_customers", "Manage customers", "Block or unblock customer accounts"],
  ]},
  { title: "Parking", items: [
    ["view_spaces", "View private parking spaces", "See owner listings and their details"],
    ["approve_spaces", "Approve and manage listings", "Approve, reject or moderate parking listings"],
    ["manage_public_places", "Manage public parking places", "Add, edit or remove public parking information"],
    ["manage_cities", "Manage cities", "Add or edit supported cities"],
  ]},
  { title: "Operations", items: [
    ["view_bookings", "View bookings", "See booking records"],
    ["view_support", "View support tickets", "Read customer support requests"],
    ["manage_support", "Manage support tickets", "Update and resolve support requests"],
    ["view_event_applications", "View event applications", "See organiser applications and contact details"],
  ]},
] as const;

type PermissionKey = typeof permissionGroups[number]["items"][number][0];
type AdminAccount = { user_id: string; full_name: string | null; email: string | null; permissions: Record<string, boolean> };

export default function AdminPermissions() {
  const { isFounder, roleLoading, user } = useAuth();
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: roles, error: roleError } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
    if (roleError) {
      toast({ title: "Unable to load Admin accounts", description: roleError.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const ids = [...new Set((roles ?? []).map((r) => r.user_id).filter((id) => id !== user?.id))];
    if (!ids.length) { setAdmins([]); setLoading(false); return; }
    const [{ data: profiles }, { data: grants, error: grantsError }] = await Promise.all([
      supabase.from("profiles").select("user_id, full_name, email").in("user_id", ids),
      (supabase.from("admin_permissions" as never) as any).select("user_id, permission_key, enabled").in("user_id", ids),
    ]);
    if (grantsError) toast({ title: "Unable to load permissions", description: grantsError.message, variant: "destructive" });
    const next = ids.map((id) => {
      const profile = profiles?.find((p) => p.user_id === id);
      const permissions: Record<string, boolean> = {};
      for (const grant of grants ?? []) if (grant.user_id === id) permissions[grant.permission_key] = grant.enabled;
      return { user_id: id, full_name: profile?.full_name ?? null, email: profile?.email ?? null, permissions };
    });
    setAdmins(next);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { if (isFounder) void load(); }, [isFounder, load]);

  const setPermission = async (adminId: string, permission: PermissionKey, enabled: boolean) => {
    setSaving(adminId + permission);
    const { error } = await supabase.rpc("founder_set_admin_permission" as never, {
      _admin_id: adminId, _permission: permission, _enabled: enabled,
    } as never);
    setSaving(null);
    if (error) {
      toast({ title: "Permission not changed", description: error.message, variant: "destructive" });
      return;
    }
    setAdmins((current) => current.map((admin) => admin.user_id === adminId
      ? { ...admin, permissions: { ...admin.permissions, [permission]: enabled } } : admin));
    toast({ title: "Permission updated", description: enabled ? "Access granted." : "Access removed." });
  };

  if (roleLoading) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!isFounder) return <Navigate to="/" replace />;

  return <AdminLayout>
    <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2"><ShieldCheck className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold">Admin Permissions</h1></div>
          <p className="text-sm text-muted-foreground mt-1">Grant each Admin only the access needed for their work. Changes take effect immediately.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>
      <Card className="border-primary/20">
        <CardHeader><CardTitle className="text-base">Founder-only controls</CardTitle><CardDescription>These permissions cannot be granted to Admin accounts.</CardDescription></CardHeader>
        <CardContent className="text-sm text-muted-foreground">Approve, reject or revoke event partner verification · Manage Admin roles and permissions · Change system-wide security settings</CardContent>
      </Card>
      {loading ? <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div> :
        admins.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No Admin accounts found.</CardContent></Card> :
        admins.map((admin) => <Card key={admin.user_id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div><CardTitle className="text-base">{admin.full_name || admin.email || "Admin account"}</CardTitle><CardDescription>{admin.email || admin.user_id}</CardDescription></div>
              <Badge variant="secondary">Admin</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {permissionGroups.map((group) => <section key={group.title} className="space-y-3">
              <h3 className="text-sm font-semibold">{group.title}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.items.map(([key, label, description]) => {
                  const busy = saving === admin.user_id + key;
                  return <div key={key} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="min-w-0"><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">{description}</p></div>
                    <div className="flex items-center gap-2 shrink-0">
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      <Switch checked={admin.permissions[key] ?? false} disabled={!!saving} onCheckedChange={(checked) => void setPermission(admin.user_id, key, checked)} aria-label={label} />
                    </div>
                  </div>;
                })}
              </div>
            </section>)}
          </CardContent>
        </Card>)
      }
      <p className="text-xs text-muted-foreground">New Admin accounts have no optional permissions until you enable them here. Founder access is always unrestricted.</p>
    </div>
  </AdminLayout>;
}
