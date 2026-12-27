import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { Bell, MapPin, CheckCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface Notif {
  id: string;
  type: string | null;
  title: string;
  message: string;
  is_read: boolean | null;
  created_at: string | null;
}

/**
 * Admin bell: the admin's own notifications (new sign-ups included) plus
 * listings waiting for approval. Tapping a new sign-up opens Users.
 * The red dot shows only when there's something new, and clears when opened.
 */
export const AdminNotificationBell = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<Notif[]>([]);
  const [pendingListings, setPendingListings] = useState(0);
  // How many pending listings the admin has already seen (kept between visits)
  const [seenPending, setSeenPending] = useState(() => {
    try { return Number(localStorage.getItem("admin-seen-pending") || 0); } catch { return 0; }
  });

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data }, { count }] = await Promise.all([
      supabase.from("notifications")
        .select("id, type, title, message, is_read, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(15),
      supabase.from("parking_spaces").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    setItems((data ?? []) as Notif[]);
    setPendingListings(count ?? 0);
  }, [user]);

  useEffect(() => {
    load();
    if (!user) return;
    const channel = supabase
      .channel("admin-bell")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, load)
      .subscribe();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60000);
    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(id);
    };
  }, [user, load]);

  const unread = items.filter((n) => !n.is_read).length;
  const hasNew = unread > 0 || pendingListings > seenPending;

  const onOpenChange = async (open: boolean) => {
    if (!open || !user) return;
    setSeenPending(pendingListings);
    try { localStorage.setItem("admin-seen-pending", String(pendingListings)); } catch { /* storage unavailable */ }
    if (unread > 0) {
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    }
  };

  const clearAll = async () => {
    if (!user) return;
    setItems([]);
    await supabase.from("notifications").delete().eq("user_id", user.id);
  };

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={hasNew ? "Notifications (new)" : "Notifications"}>
          <Bell className="h-5 w-5" />
          {hasNew && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-destructive" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2.5">
          <DropdownMenuLabel className="p-0 text-sm">Notifications</DropdownMenuLabel>
          {items.length > 0 && (
            <button type="button" onClick={clearAll} className="text-xs text-muted-foreground hover:text-foreground">
              Clear all
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />

        {pendingListings > 0 && (
          <>
            <DropdownMenuItem className="flex items-start gap-2.5 px-3 py-3 cursor-pointer" onClick={() => navigate("/admin/spaces")}>
              <MapPin className="h-4 w-4 mt-0.5 text-amber-500 shrink-0" />
              <div>
                <p className="text-sm font-medium">
                  {pendingListings} listing{pendingListings > 1 ? "s" : ""} waiting for approval
                </p>
                <p className="text-xs text-muted-foreground">Open Private spaces to review</p>
              </div>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="m-0" />
          </>
        )}

        <div className="max-h-80 overflow-y-auto">
          {items.length === 0 && pendingListings === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              <CheckCheck className="h-6 w-6 mx-auto mb-2 opacity-50" />
              You're all caught up
            </div>
          ) : (
            items.map((n) => {
              const body = (
                <>
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-xs text-muted-foreground break-words">{n.message}</p>
                  {n.created_at && (
                    <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                  )}
                </>
              );
              const isSignup = n.type === "new_signup";
              const isNewSpace = n.type === "new_space";
              return isSignup || isNewSpace ? (
                <DropdownMenuItem
                  key={n.id}
                  className="flex items-start gap-2.5 px-3 py-2.5 border-b last:border-b-0 rounded-none cursor-pointer"
                  onClick={() => navigate(isSignup ? "/admin/users" : "/admin/spaces")}
                >
                  {isSignup ? (
                    <UserPlus className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                  ) : (
                    <MapPin className="h-4 w-4 mt-0.5 text-amber-500 shrink-0" />
                  )}
                  <div className="min-w-0">{body}</div>
                </DropdownMenuItem>
              ) : (
                <div key={n.id} className="px-3 py-2.5 border-b last:border-b-0">{body}</div>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
