import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, RefreshCw, Search, Clock, UserRound } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";

type Ticket = {
  id: string;
  user_id: string | null;
  subject: string;
  description: string;
  status: string | null;
  priority: string | null;
  created_at: string;
};
type Profile = { user_id: string; full_name: string | null; email: string | null; phone: string | null };

const statusLabel = (status: string | null) => {
  switch (status) {
    case "in_progress": return "In Progress";
    case "resolved": return "Resolved";
    case "closed": return "Closed";
    default: return "Open";
  }
};

const SupportTickets = () => {
  const { toast } = useToast();
  const { isFounder } = useAuth();
  const [canManage, setCanManage] = useState(isFounder);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: ticketRows, error: ticketError }, { data: profileRows }] = await Promise.all([
      supabase.from("support_tickets").select("id,user_id,subject,description,status,priority,created_at").order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id,full_name,email,phone"),
    ]);
    if (ticketError) {
      toast({ title: "Couldn't load support tickets", description: ticketError.message, variant: "destructive" });
    } else {
      setTickets((ticketRows ?? []) as Ticket[]);
      setProfiles((profileRows ?? []) as Profile[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (isFounder) { setCanManage(true); return; }
    supabase.rpc("has_admin_permission" as never, { _permission: "manage_support" } as never)
      .then(({ data, error }) => setCanManage(!error && data === true));
  }, [isFounder]);

  const profileById = useMemo(() => new Map(profiles.map(p => [p.user_id, p])), [profiles]);
  const openCount = tickets.filter(t => !t.status || t.status === "open").length;
  const filtered = tickets.filter(ticket => {
    const matchesStatus = filter === "all" || (filter === "open" ? !ticket.status || ticket.status === "open" : ticket.status === filter);
    const person = ticket.user_id ? profileById.get(ticket.user_id) : undefined;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [ticket.subject, ticket.description, person?.full_name, person?.email, person?.phone].some(v => v?.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  const updateStatus = async (ticket: Ticket, status: string) => {
    setSavingId(ticket.id);
    const { error } = await supabase.from("support_tickets").update({ status }).eq("id", ticket.id);
    setSavingId(null);
    if (error) {
      toast({ title: "Couldn't update ticket", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Ticket status updated" });
    setSelected(current => current?.id === ticket.id ? { ...current, status } : current);
    await load();
  };

  return (
    <AdminLayout>
      <div className="p-4 md:p-6 space-y-6 max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Support Tickets</h1>
            <p className="text-sm text-muted-foreground">Review customer issues and update their status.</p>
          </div>
          <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total tickets</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{tickets.length}</CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Open tickets</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{openCount}</CardContent></Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Resolved / closed</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{tickets.filter(t => t.status === "resolved" || t.status === "closed").length}</CardContent></Card>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search subject, customer or description" value={search} onChange={e => setSearch(e.target.value)} /></div>
          <Select value={filter} onValueChange={setFilter}><SelectTrigger className="sm:w-48"><SelectValue placeholder="Filter status" /></SelectTrigger><SelectContent><SelectItem value="all">All tickets</SelectItem><SelectItem value="open">Open</SelectItem><SelectItem value="in_progress">In Progress</SelectItem><SelectItem value="resolved">Resolved</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent></Select>
        </div>

        <div className="space-y-3">
          {loading ? <Card><CardContent className="py-10 text-center text-muted-foreground">Loading tickets…</CardContent></Card> :
            filtered.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground"><MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />No support tickets found.</CardContent></Card> :
            filtered.map(ticket => {
              const person = ticket.user_id ? profileById.get(ticket.user_id) : undefined;
              return <Card key={ticket.id} className="cursor-pointer hover:border-primary/40 transition-colors" onClick={() => setSelected(ticket)}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="rounded-full bg-primary/10 p-3 self-start"><MessageSquare className="h-5 w-5 text-primary" /></div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold truncate">{ticket.subject}</h3><Badge variant={ticket.status === "resolved" || ticket.status === "closed" ? "secondary" : "outline"}>{statusLabel(ticket.status)}</Badge><Badge variant="outline">{ticket.priority || "medium"}</Badge></div>
                    <p className="text-sm text-muted-foreground line-clamp-2">{ticket.description}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" />{person?.full_name || person?.email || (ticket.user_id ? "Customer" : "Anonymous")}</span><span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(ticket.created_at).toLocaleString("en-IN")}</span></div>
                  </div>
                  {canManage && <div onClick={e => e.stopPropagation()} className="sm:w-44">
                    <Select value={ticket.status || "open"} onValueChange={value => void updateStatus(ticket, value)} disabled={savingId === ticket.id}>
                      <SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="in_progress">In Progress</SelectItem><SelectItem value="resolved">Resolved</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent>
                    </Select>
                  </div>}
                </CardContent>
              </Card>;
            })}
        </div>
      </div>

      <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>{selected?.subject || "Support ticket"}</DialogTitle></DialogHeader>
          {selected && (() => {
            const person = selected.user_id ? profileById.get(selected.user_id) : undefined;
            return <div className="space-y-4">
              <div className="text-sm text-muted-foreground space-y-1"><p>{person?.full_name || "Customer"}{person?.email ? ` · ${person.email}` : ""}</p>{person?.phone && <p>{person.phone}</p>}<p>{new Date(selected.created_at).toLocaleString("en-IN")}</p></div>
              <div className="rounded-lg bg-muted p-4 whitespace-pre-wrap text-sm">{selected.description}</div>
              {canManage && <div className="space-y-2"><p className="text-sm font-medium">Ticket status</p><Select value={selected.status || "open"} onValueChange={value => void updateStatus(selected, value)} disabled={savingId === selected.id}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="in_progress">In Progress</SelectItem><SelectItem value="resolved">Resolved</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent></Select></div>}
              <Textarea readOnly value="Customer replies are handled outside this ticket screen. Contact the customer using the details above." rows={2} />
            </div>;
          })()}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default SupportTickets;
