import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, LifeBuoy, ShieldCheck } from "lucide-react";

interface Props {
  action: "login" | "signup";
  lastError?: string;
}

export const AuthHelpDialog = ({ action, lastError }: Props) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const ask = async () => {
    setLoading(true);
    setError("");
    setAnswer("");
    const { data, error: fnError } = await supabase.functions.invoke("auth-help", {
      body: { description: text, errorMessage: lastError, action },
    });
    if (fnError) {
      let msg = "Couldn't reach the assistant. Please try again.";
      try {
        const body = await (fnError as { context?: Response }).context?.json();
        if (body?.error) msg = body.error;
      } catch { /* keep default */ }
      setError(msg);
    } else if (data?.error) setError(data.error);
    else setAnswer(data?.answer ?? "");
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary font-medium hover:underline">
          <LifeBuoy className="h-4 w-4" /> Having trouble? Get help
        </button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">What went wrong?</DialogTitle>
          <DialogDescription>Describe the problem and our AI assistant will suggest fixes.</DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-2 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          Never type your password here. Anything that looks like a password or email is hidden before it's sent.
        </div>
        {lastError && (
          <p className="text-xs text-muted-foreground">Error we saw: <span className="text-foreground">{lastError}</span></p>
        )}
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          rows={4}
          placeholder="e.g. I created an account but it says invalid login when I sign in"
        />
        <Button onClick={ask} disabled={loading || text.trim().length < 5} className="h-12 rounded-xl">
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Explain the fix
        </Button>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {answer && (
          <div className="rounded-2xl border border-border/60 bg-card p-4 text-sm whitespace-pre-wrap leading-relaxed">{answer}</div>
        )}
      </DialogContent>
    </Dialog>
  );
};
