import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { HelpCircle, CheckCircle, Mail, Clock, Phone, MessageSquare, Send } from "lucide-react";
import { useState, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const faqs = [
  {
    q: "How do I book a parking space?",
    a: "Search for parking spaces near your location, select one, choose your vehicle type and duration, then confirm the booking. You'll receive a confirmation notification.",
  },
  {
    q: "How do I cancel a booking?",
    a: "Go to your Dashboard → Active Bookings → click on the booking → Cancel. Cancellation policies depend on the Space Provider's settings.",
  },
  {
    q: "Is my payment secure?",
    a: "Yes, all payments are processed through secure payment gateways. We never store your card details on our servers.",
  },
  {
    q: "How do I list my parking space?",
    a: "Sign up as a Space Provider, go to Space Provider Dashboard → Add New Space. Fill in the details including location, rates, and photos. Your space will be reviewed before going live.",
  },
  {
    q: "Why is my location not showing correctly?",
    a: "Make sure GPS/Location services are enabled on your device. Try refreshing the page or using a different browser. If the issue persists, contact support.",
  },
  {
    q: "How do I contact a Space Provider?",
    a: "Log in and open the space. The Space Provider's name and number are shown there and in My Bookings. Tap Call.",
  },
  {
    q: "What if I face an issue during parking?",
    a: "Call the Space Provider from My Bookings. If unresolved, submit a support ticket from this page and we'll assist you within 24 hours.",
  },
  {
    q: "Can I get a refund?",
    a: "You pay the Space Provider directly, by cash or UPI, so the app does not hold your money. If you paid and something went wrong, talk to the Space Provider first. If that doesn't settle it, send us a support ticket from this page and we'll help.",
  },
];

const issues = [
  "Unable to book a parking space",
  "Payment failed or stuck",
  "Location / GPS not working",
  "App not loading properly",
  "Booking not showing in history",
  "Cannot contact Space Provider",
];

const solutions = [
  "Check your internet connection and try again",
  "Enable GPS / Location services on your device",
  "Pay the Space Provider by cash or UPI at the space",
  "Clear app cache or refresh the page",
  "Log out and log back in",
  "Make sure you have an active booking to contact the Space Provider",
];

const Help = () => {
  const { user } = useAuth();
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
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
    const { data: ticket, error } = await supabase.from("support_tickets").insert({
      user_id: user.id,
      subject: subject.trim(),
      description: description.trim(),
      status: "open",
      priority: "medium",
    }).select("id").single();
    setSending(false);
    if (error) {
      toast({ title: "Failed to submit ticket", description: error.message, variant: "destructive" });
    } else {
      // Email notification is best-effort; ticket submission remains successful if mail is unavailable.
      const { error: notifyError } = await supabase.functions.invoke("notify-owner", {
        body: { event: "support_ticket", ticketId: ticket.id },
      });
      if (notifyError) console.warn("Owner support-ticket email notification failed:", notifyError.message);
      toast({ title: "Support ticket submitted!", description: "We'll get back to you within 24 hours." });
      setSubject("");
      setDescription("");
    }
  }, [user, subject, description]);

  return (
    <MainLayout>
      <div className="container max-w-3xl py-8 px-4">
        <h1 className="text-2xl font-bold mb-1">Help & Support</h1>
        <p className="text-muted-foreground mb-6 text-sm">Need help? We're here for you.</p>

        <div className="space-y-4">
          {/* FAQ Accordion */}
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <HelpCircle className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">Frequently Asked Questions</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <Accordion type="single" collapsible className="w-full">
                {faqs.map((faq, i) => (
                  <AccordionItem key={i} value={`faq-${i}`}>
                    <AccordionTrigger className="text-sm text-left">{faq.q}</AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground">
                      {faq.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>

          {/* Common Issues & Solutions side by side on desktop */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center gap-3">
                <HelpCircle className="h-5 w-5 text-destructive shrink-0" />
                <CardTitle className="text-base">Common Issues</CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-sm text-muted-foreground">
                <ul className="list-disc pl-5 space-y-0.5">
                  {issues.map((i) => <li key={i}>{i}</li>)}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2 flex flex-row items-center gap-3">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0" />
                <CardTitle className="text-base">Quick Solutions</CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-sm text-muted-foreground">
                <ul className="list-disc pl-5 space-y-0.5">
                  {solutions.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </CardContent>
            </Card>
          </div>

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

          {/* Contact & Response Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center gap-3">
                <Mail className="h-5 w-5 text-primary shrink-0" />
                <CardTitle className="text-base">Contact Us</CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-sm text-muted-foreground space-y-1">
                <p>Email: <a href="mailto:support@theparkingspace.in" className="text-primary underline">support@theparkingspace.in</a></p>
                <p className="flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> +91 XXXXX XXXXX
                </p>
              </CardContent>
            </Card>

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
        </div>

        <p className="text-xs text-muted-foreground mt-6 text-center">
          © 2026 TheParkingSpace
        </p>
      </div>
    </MainLayout>
  );
};

export default Help;
