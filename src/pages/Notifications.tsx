import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Bell, CheckCheck, Loader2, MessageCircle, Calendar, MapPin, AlertTriangle, Info } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface NotificationItem {
  id: string; title: string; message: string; is_read: boolean;
  created_at: string; type: string; data?: Record<string, any> | null;
}

const Notifications = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const unread = items.filter((item) => !item.is_read).length;

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase.from("notifications")
      .select("id, title, message, is_read, created_at, type, data")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) toast({ title: "Couldn't load notifications", description: error.message, variant: "destructive" });
    else setItems((data ?? []) as NotificationItem[]);
    setLoading(false);
  }, [user, toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel("notifications-page")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, load]);

  const markAllRead = async () => {
    if (!user || unread === 0) return;
    setSaving(true);
    const { error } = await supabase.from("notifications").update({ is_read: true })
      .eq("user_id", user.id).eq("is_read", false);
    if (error) toast({ title: "Couldn't update notifications", description: error.message, variant: "destructive" });
    else setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
    setSaving(false);
  };

  const openNotification = async (item: NotificationItem) => {
    if (!item.is_read) {
      const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", item.id).eq("user_id", user?.id);
      if (!error) setItems((prev) => prev.map((n) => n.id === item.id ? { ...n, is_read: true } : n));
    }
    const data = item.data ?? {};
    if (item.type === "chat_message") navigate(data.parking_space_id && data.chat_with ? `/messages?space=${data.parking_space_id}&with=${data.chat_with}` : "/messages");
    else if (item.type === "new_booking" || item.type === "booking_status_update" || item.type === "extension_request" || item.type.startsWith("space_")) navigate("/owner/dashboard");
    else if (["booking_confirmed", "booking_rejected", "booking_expired", "booking_start_reminder", "booking_end_reminder", "extension_answer"].includes(item.type)) navigate("/bookings");
    else if (item.type === "new_signup") navigate("/admin/users");
    else if (item.type === "owner_removed_space") navigate("/admin/spaces");
    else if (item.type === "admin_warning") navigate("/help");
    else if (data.parking_space_id) navigate(`/parking/${data.parking_space_id}`);
  };

  return <MainLayout>
    <div className="container max-w-3xl py-6 sm:py-8">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">All your updates in one place, newest first.</p>
        </div>
        <Button variant="outline" size="sm" onClick={markAllRead} disabled={saving || unread === 0}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCheck className="mr-2 h-4 w-4" />}
          Mark all as read
        </Button>
      </div>
      {unread > 0 && <p className="mb-3 text-sm text-muted-foreground">{unread} unread</p>}
      {loading ? <Card><CardContent className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /><p className="mt-3 text-sm text-muted-foreground">Loading notifications...</p></CardContent></Card>
      : items.length === 0 ? <Card><CardContent className="py-14 text-center"><Bell className="mx-auto mb-3 h-9 w-9 text-muted-foreground/40" /><h2 className="font-semibold">No notifications yet</h2><p className="mt-1 text-sm text-muted-foreground">Updates about your bookings and parking spaces will appear here.</p></CardContent></Card>
      : <div className="space-y-2">{items.map((item) => {
        const warning = item.type === "admin_warning";
        const info = item.type === "admin_information";
        return <button key={item.id} onClick={() => openNotification(item)} className={`w-full rounded-xl border p-4 text-left transition-colors hover:bg-muted/50 ${warning ? "border-amber-300/70 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/[0.07]" : info ? "border-blue-300/70 bg-blue-50/70 dark:border-blue-500/30 dark:bg-blue-500/[0.07]" : item.is_read ? "bg-card" : "border-primary/30 bg-primary/[0.04]"}`}>
          <div className="flex items-start gap-3">
            <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${warning ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400" : info ? "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400" : item.is_read ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>
              {warning ? <AlertTriangle className="h-4 w-4" /> : info ? <Info className="h-4 w-4" /> : item.type === "chat_message" ? <MessageCircle className="h-4 w-4" /> : item.type.includes("booking") ? <Calendar className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{warning ? "Warning from TheParkingSpace" : info ? "A message from TheParkingSpace" : item.title}</span>{(warning || info) && <Badge className={warning ? "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300" : "border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"}>{warning ? "Warning" : "Information"}</Badge>}{!item.is_read && <Badge variant="secondary" className="text-[10px]">New</Badge>}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{item.message}</span>
              <span className="mt-2 block text-xs text-muted-foreground">{format(new Date(item.created_at), "dd MMM yyyy, hh:mm a")}</span>
            </span>
          </div>
        </button>;
      })}</div>}
    </div>
  </MainLayout>;
};

export default Notifications;
