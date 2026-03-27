import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpCircle, CheckCircle, Mail, Clock } from "lucide-react";

const issues = [
  "Unable to book a parking space",
  "Payment failed or stuck",
  "Location / GPS not working",
  "App not loading properly",
];

const solutions = [
  "Check your internet connection and try again",
  "Enable GPS / Location services on your device",
  "Retry the payment or use a different method",
  "Clear app cache or refresh the page",
];

const Help = () => (
  <MainLayout>
    <div className="container max-w-3xl py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Help & Support</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        Need help? We're here for you.
      </p>

      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center gap-3">
            <HelpCircle className="h-5 w-5 text-primary shrink-0" />
            <CardTitle className="text-base">Common Issues</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-sm text-muted-foreground">
            <ul className="list-disc pl-5 space-y-0.5">
              {issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center gap-3">
            <CheckCircle className="h-5 w-5 text-primary shrink-0" />
            <CardTitle className="text-base">Solutions</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-sm text-muted-foreground">
            <ul className="list-disc pl-5 space-y-0.5">
              {solutions.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center gap-3">
            <Mail className="h-5 w-5 text-primary shrink-0" />
            <CardTitle className="text-base">Contact Us</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-sm text-muted-foreground space-y-1">
            <p>Email: <a href="mailto:support@parkingspace.in" className="text-primary underline">support@parkingspace.in</a></p>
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

      <p className="text-xs text-muted-foreground mt-6 text-center">
        © 2026 ParkingSpace
      </p>
    </div>
  </MainLayout>
);

export default Help;
