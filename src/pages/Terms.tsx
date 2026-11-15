import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, User, CreditCard, XCircle, ShieldAlert, Settings, RefreshCw } from "lucide-react";

const sections = [
  {
    icon: FileText,
    title: "1. Service Usage",
    description: "Users can search, book, and manage parking spaces through the TheParkingSpace platform.",
  },
  {
    icon: User,
    title: "2. User Responsibility",
    items: ["Provide correct and accurate details", "Follow all parking rules and regulations at the venue"],
  },
  {
    icon: CreditCard,
    title: "3. Payments",
    items: [
      "All payments must be completed before or at the time of booking",
      "Payment is made directly to the space partner. Any refund is settled between you and the space partner",
    ],
  },
  {
    icon: XCircle,
    title: "4. Cancellation",
    description: "Users can cancel bookings based on the cancellation policy displayed at the time of booking.",
  },
  {
    icon: ShieldAlert,
    title: "5. Liability",
    description: "TheParkingSpace is not responsible for:",
    items: ["Vehicle damage at the parking venue", "Theft or loss of belongings"],
  },
  {
    icon: Settings,
    title: "6. Account",
    description:
      "We reserve the right to suspend or terminate accounts that violate our terms or engage in misuse of the platform.",
  },
  {
    icon: RefreshCw,
    title: "7. Changes",
    description:
      "We may update these terms at any time. Continued use of the platform constitutes acceptance of the revised terms.",
  },
];

const Terms = () => (
  <MainLayout>
    <div className="container max-w-3xl py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Terms & Conditions</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        By using TheParkingSpace, you agree to the following terms.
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

export default Terms;
