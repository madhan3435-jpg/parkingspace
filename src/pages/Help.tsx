import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { HelpCircle, CheckCircle, Mail, Clock, Phone, MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const issues = [
  "Unable to book a parking space",
  "Payment failed or stuck",
  "Location / GPS not working",
  "App not loading properly",
  "Booking not showing in history",
  "Cannot contact parking owner",
];

const solutions = [
  "Check your internet connection and try again",
  "Enable GPS / Location services on your device",
  "Retry the payment or use a different method",
  "Clear app cache or refresh the page",
  "Log out and log back in",
  "Make sure you have an active booking to contact the owner",
];

const Help = () => {
  const { user } = useAuth();
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast({ title: "Please log in to submit a support ticket", variant: "destructive" });
      return;
    }
    if (!subject.trim() || !description.trim()) {
      toast({ title: "Please fill in all fields", variant: "destructive" });
      return;
    }
    setSending(true);
    const { error } = await supabase.from("support_tickets").insert({
      user_id: user.id,
      subject: subject.trim(),
      description: description.trim(),
      status: "open",
      priority: "medium",
    });
    setSending(false);
    if (error) {
      toast({ title: "Failed to submit ticket", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Support ticket submitted!", description: "We'll get back to you within 24 hours." });
      setSubject("");
      setDescription("");
    }
  };

  return (
    <MainLayout>
      <div className="container max-w-3xl py-8 px-4">
        <h1 className="text-2xl font-bold mb-1">Help & Support</h1>
        <p className="text-muted-foreground mb-6 text-sm">Need help? We're here for you.</p>

        <div className="space-y-4">
          {/* Common Issues */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <HelpCircle className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">Common Issues</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              <ul className="list-disc pl-5 space-y-0.5">
                {issues.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </CardContent>
          </Card>

          {/* Solutions */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <CheckCircle className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">Quick Solutions</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              <ul className="list-disc pl-5 space-y-0.5">
                {solutions.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </CardContent>
          </Card>

          {/* Submit Ticket */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <MessageSquare className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">Submit a Support Ticket</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <form onSubmit={handleSubmit} className="space-y-3">
                <Input
                  placeholder="Subject (e.g. Booking issue)"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
                <Textarea
                  placeholder="Describe your issue in detail..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                />
                <Button type="submit" disabled={sending} className="w-full sm:w-auto">
                  <Send className="h-4 w-4 mr-2" />
                  {sending ? "Submitting..." : "Submit Ticket"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <Mail className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">Contact Us</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground space-y-1">
              <p>Email: <a href="mailto:support@parkingspace.com" className="text-primary underline">support@parkingspace.com</a></p>
              <p className="flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" /> +91 XXXXX XXXXX
              </p>
            </CardContent>
          </Card>

          {/* Response Time */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <Clock className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">Response Time</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              <p>We typically reply within 24 hours.</p>
            </CardContent>
          </Card>
        </div>

        <p className="text-xs text-muted-foreground mt-6 text-center">
          © 2026 ParkingSpace
        </p>
      </div>
    </MainLayout>
  );
};

export default Help;
