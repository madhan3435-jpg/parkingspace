import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/rpc";
import { useToast } from "@/hooks/use-toast";
import { MESSAGE_MAX, QUICK_LINES, useInvalidateChats } from "@/lib/chat";
import { Send, Loader2 } from "lucide-react";
import { format, isSameDay } from "date-fns";

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

interface ChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The other person in the chat */
  receiverId: string;
  receiverName: string;
  parkingSpaceId: string;
  parkingSpaceName: string;
  /** true when I am the Space Provider replying to a Space Seeker */
  iAmOwner?: boolean;
}

/** A chat about one parking space, between a Space Seeker and the Space Provider. Text only. */
export const ChatDialog = ({
  open, onOpenChange, receiverId, receiverName, parkingSpaceId, parkingSpaceName, iAmOwner = false,
}: ChatDialogProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const invalidateChats = useInvalidateChats();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const userId = user?.id;

  const load = useCallback(async (quiet = false) => {
    if (!userId) return;
    if (!quiet) setLoading(true);
    const { data, error } = await supabase
      .from("messages")
      .select("id, sender_id, receiver_id, content, is_read, created_at")
      .eq("parking_space_id", parkingSpaceId)
      .or(`and(sender_id.eq.${userId},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${userId})`)
      .order("created_at", { ascending: true })
      .limit(500);
    if (!quiet) setLoading(false);
    if (error) {
      if (!quiet) setLoadError(error.message);
      return;
    }
    setLoadError(null);
    const rows = (data ?? []) as Message[];
    setMessages((prev) => (prev.length === rows.length && prev[prev.length - 1]?.id === rows[rows.length - 1]?.id ? prev : rows));
    // What the other person sent is now read
    if (rows.some((m) => m.receiver_id === userId && !m.is_read)) {
      await rpc("mark_chat_read", { _space_id: parkingSpaceId, _other_id: receiverId });
      invalidateChats();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, parkingSpaceId, receiverId]);

  useEffect(() => {
    if (!open || !userId) return;
    setMessages([]);
    setText("");
    load();

    // New messages arrive live where the connection allows it…
    const channel = supabase
      .channel(`chat-${parkingSpaceId}-${receiverId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `parking_space_id=eq.${parkingSpaceId}` }, () => load(true))
      .subscribe();
    // …and the chat also checks by itself every few seconds, in case it doesn't
    const timer = window.setInterval(() => load(true), 6000);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(timer);
    };
  }, [open, userId, parkingSpaceId, receiverId, load]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  const send = async (content: string) => {
    const body = content.trim();
    if (!body || !userId || sending) return;
    setSending(true);
    const { error } = await supabase.from("messages").insert({
      sender_id: userId, receiver_id: receiverId, parking_space_id: parkingSpaceId, content: body,
    });
    setSending(false);
    if (error) {
      toast({ title: "Message not sent", description: error.message, variant: "destructive" });
      return;
    }
    setText("");
    await load(true);
    invalidateChats();
  };

  const empty = !loading && !loadError && messages.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-3 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{receiverName}</DialogTitle>
          <DialogDescription>
            {iAmOwner ? "Space Seeker asking about" : "Space Provider of"} {parkingSpaceName}
          </DialogDescription>
        </DialogHeader>

        <div ref={scrollRef} className="h-[46vh] min-h-[220px] overflow-y-auto rounded-xl bg-muted/40 p-3" aria-live="polite">
          {loading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : loadError ? (
            <p className="p-2 text-sm text-muted-foreground">The chat could not be loaded ({loadError}). Close it and try again.</p>
          ) : empty ? (
            <div className="flex h-full flex-col justify-center gap-3">
              <p className="text-center text-sm text-muted-foreground">
                {iAmOwner ? "No messages yet." : "Ask the Space Provider anything about this space."}
              </p>
              {!iAmOwner && (
                <div className="flex flex-col gap-2">
                  {QUICK_LINES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => send(q)}
                      className="min-h-[44px] rounded-xl border border-border bg-background px-3 py-2 text-left text-sm font-medium hover:border-primary"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {messages.map((m, i) => {
                const mine = m.sender_id === userId;
                const at = new Date(m.created_at);
                const newDay = i === 0 || !isSameDay(at, new Date(messages[i - 1].created_at));
                return (
                  <li key={m.id}>
                    {newDay && <p className="my-2 text-center text-[11px] font-medium text-muted-foreground">{format(at, "d MMM yyyy")}</p>}
                    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[82%] rounded-2xl px-3 py-2 ${mine ? "bg-primary text-primary-foreground" : "border border-border bg-background"}`}>
                        <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>
                        <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                          {format(at, "h:mm a")}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MESSAGE_MAX))}
            maxLength={MESSAGE_MAX}
            placeholder="Type a message"
            aria-label="Message"
            disabled={sending || !!loadError}
            className="h-11 text-base"
          />
          <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!text.trim() || sending} aria-label="Send">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>

        <p className="text-[11px] leading-snug text-muted-foreground">
          Only a 30-day pass can be booked in the app. Anything else you agree here, like hourly or weekly parking, is between the two of you.
        </p>
      </DialogContent>
    </Dialog>
  );
};
