import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { ChatDialog } from "@/components/ChatDialog";
import { useAuth } from "@/contexts/AuthContext";
import { type ChatThread, chatTime, useMyChats } from "@/lib/chat";
import { Car, Loader2, MessageCircle } from "lucide-react";

const keyOf = (c: Pick<ChatThread, "space_id" | "other_id">) => `${c.space_id}:${c.other_id}`;

/** Every chat I am part of, as a Space Seeker or as a Space Provider. Newest first. */
const Messages = () => {
  const { user } = useAuth();
  const { chats, loading, error, refetch } = useMyChats(!!user);
  const [params, setParams] = useSearchParams();
  const [openKey, setOpenKey] = useState<string | null>(null);

  // A bell alert opens its chat straight away: /messages?space=…&with=…
  const wantSpace = params.get("space"), wantWith = params.get("with");
  useEffect(() => {
    if (!wantSpace || !wantWith || chats.length === 0) return;
    const found = chats.find((c) => c.space_id === wantSpace && c.other_id === wantWith);
    if (found) setOpenKey(keyOf(found));
    setParams({}, { replace: true });
  }, [wantSpace, wantWith, chats, setParams]);

  const open = chats.find((c) => keyOf(c) === openKey) ?? null;

  return (
    <MainLayout>
      <div className="container max-w-2xl px-4 py-6 pb-28 md:pb-10">
        <h1 className="font-display text-2xl font-bold">Messages</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chats with Space Providers and Space Seekers, about a parking space.</p>

        <div className="mt-5">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <p className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
              Messages could not be loaded ({error}). Please try again in a little while.
            </p>
          ) : chats.length === 0 ? (
            <div className="rounded-3xl border border-border bg-card p-8 text-center">
              <MessageCircle className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <h2 className="mt-3 text-lg font-semibold">No messages yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Open a parking space and tap “Chat with the Space Provider” to ask a question.
              </p>
              <Button asChild className="mt-4 h-11 rounded-xl px-6"><Link to="/search">Find a space</Link></Button>
            </div>
          ) : (
            <ul className="divide-y overflow-hidden rounded-2xl border border-border bg-card">
              {chats.map((c) => (
                <li key={keyOf(c)}>
                  <button
                    type="button"
                    onClick={() => setOpenKey(keyOf(c))}
                    className="flex w-full items-center gap-3 p-3.5 text-left hover:bg-muted/50"
                  >
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-muted">
                      {c.space_image
                        ? <img src={c.space_image} alt="" className="h-full w-full object-cover" loading="lazy" />
                        : <div className="flex h-full w-full items-center justify-center"><Car className="h-5 w-5 text-muted-foreground/40" /></div>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${c.unread > 0 ? "font-bold" : "font-semibold"}`}>{c.other_name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{chatTime(c.last_at)}</span>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.i_am_owner ? "Asking about your space" : "Space Provider of"} {c.space_name}
                      </p>
                      <p className={`truncate text-sm ${c.unread > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                        {c.last_from_me ? "You: " : ""}{c.last_text}
                      </p>
                    </div>
                    {c.unread > 0 && (
                      <span className="flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground" aria-label={`${c.unread} new`}>
                        {c.unread}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {open && (
        <ChatDialog
          open
          onOpenChange={(o) => { if (!o) { setOpenKey(null); refetch(); } }}
          receiverId={open.other_id}
          receiverName={open.other_name}
          parkingSpaceId={open.space_id}
          parkingSpaceName={open.space_name}
          iAmOwner={open.i_am_owner}
        />
      )}
    </MainLayout>
  );
};

export default Messages;
