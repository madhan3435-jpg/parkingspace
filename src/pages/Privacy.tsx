import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Shield, MapPin, Lock, Users, Mail } from "lucide-react";

const sections = [
  {
    icon: Users,
    title: "1. Information We Collect",
    items: [
      "Name, phone number, email (during signup)",
      "Location data (to show nearby parking)",
      "Payment details (if applicable)",
      "Device information",
    ],
  },
  {
    icon: Shield,
    title: "2. How We Use Information",
    items: [
      "To provide parking services",
      "To improve user experience",
      "To process bookings and payments",
      "To send notifications",
    ],
  },
  {
    icon: MapPin,
    title: "3. Location Usage",
    description:
      "We use your location to show nearby parking spaces. You can disable location anytime from your device settings.",
  },
  {
    icon: Users,
    title: "4. Data Sharing",
    description: "We do not sell your personal data. Data may be shared with:",
    items: ["Parking space owners (for booking fulfillment)", "Payment gateways (for processing transactions)"],
  },
  {
    icon: Lock,
    title: "5. Data Security",
    description: "We use industry-standard secure systems and encryption to protect your data at all times.",
  },
  {
    icon: Shield,
    title: "6. User Rights",
    description: "You can view, update, or delete your account and personal data anytime from your profile settings.",
  },
  {
    icon: Mail,
    title: "7. Contact Us",
    description: "For privacy-related queries, reach us at support@theparkingspace.in",
  },
];

const Privacy = () => (
  <MainLayout>
    <div className="container max-w-3xl py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Privacy Policy</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        We value your privacy. This policy explains how TheParkingSpace collects, uses, and protects your information.
      </p>

      <div className="space-y-4">
        {sections.map((s) => (
          <Card key={s.title}>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <s.icon className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">{s.title}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              {s.description && <p>{s.description}</p>}
              {s.items && (
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
                  {s.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="text-xs text-muted-foreground mt-6 text-center">
        Last updated: March 2026 &middot; © 2026 TheParkingSpace
      </p>
    </div>
  </MainLayout>
);

export default Privacy;
