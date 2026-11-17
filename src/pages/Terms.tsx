import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, User, CreditCard, XCircle, ShieldAlert, Settings, RefreshCw, MapPin, KeyRound } from "lucide-react";

const sections = [
  { icon: FileText, title: "1. About the service", description: "TheParkingSpace provides a platform to discover parking information and connect car partners with space partners who list private parking spaces. We may change, suspend or discontinue features as the service develops." },
  { icon: User, title: "2. Accounts and accurate information", items: ["You must provide accurate account and contact details and keep your password secure.", "Use the platform lawfully and do not post misleading information or attempt to misuse another person's account.", "A user may use one account to find parking and, where eligible, list a private parking space."] },
  { icon: MapPin, title: "3. Public parking information", description: "Public parking entries are informational and may provide directions. They are not reservations made by TheParkingSpace. The parking operator controls entry, availability, rules and charges. Confirm details and pay the operator at the location." },
  { icon: KeyRound, title: "4. Private monthly passes", items: ["A request for a monthly pass is not a confirmed booking until the space partner accepts it.", "After acceptance, the car partner receives a four-digit arrival code. The space partner verifies the code on the first day to activate the 30-day pass.", "The pass period starts when the arrival code is verified, as described in the app. Check the listing and booking details before travelling.", "You must follow the space partner's access, vehicle, safety and parking instructions."] },
  { icon: CreditCard, title: "5. Payment", description: "For the current monthly-pass service, payment is arranged directly between the car partner and the space partner at the location, such as by cash or UPI. TheParkingSpace does not currently collect these pass payments in the app. Keep any payment confirmation agreed with the space partner. Public parking fees are paid to the public parking operator." },
  { icon: XCircle, title: "6. Changes and cancellations", description: "Requests, cancellations, extensions and other booking changes are handled through the options shown in the app and the applicable booking details. Contact the space partner promptly if plans change. Do not assume a request is accepted or a refund is due unless this is confirmed by the relevant parties." },
  { icon: ShieldAlert, title: "7. Parking, vehicles and responsibility", items: ["You are responsible for ensuring your vehicle is permitted by the listing and fits the space.", "Space partners are responsible for providing accurate listing details and access as agreed.", "TheParkingSpace is a platform connecting users; it does not own or operate the listed parking locations. Users should inspect details and agree on access and payment before using a space.", "Nothing in these terms excludes rights or responsibilities that cannot legally be excluded under applicable law."] },
  { icon: Settings, title: "8. Suspension and account closure", description: "We may restrict or suspend access where needed to protect users, investigate misuse or comply with law. Users can use the account-closure feature in the app, subject to any active parking or outstanding payment conditions shown there." },
  { icon: RefreshCw, title: "9. Updates and contact", description: "We may update these terms as the service changes. The updated version will be posted here with a revised date. For help, contact support@theparkingspace.in." },
];

const Terms = () => (
  <MainLayout>
    <div className="container max-w-3xl py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Terms & Conditions</h1>
      <p className="text-muted-foreground mb-6 text-sm">Please read these terms before using TheParkingSpace.</p>
      <div className="space-y-4">
        {sections.map((s) => (
          <Card key={s.title}>
            <CardHeader className="pb-2 flex flex-row items-center gap-3"><s.icon className="h-5 w-5 text-primary shrink-0" /><CardTitle className="text-base">{s.title}</CardTitle></CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              {s.description && <p>{s.description}</p>}
              {s.items && <ul className="list-disc pl-5 mt-1 space-y-1">{s.items.map((item) => <li key={item}>{item}</li>)}</ul>}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-6 text-center">Last updated: 17 November 2026 · © 2026 TheParkingSpace</p>
      <p className="text-xs text-muted-foreground mt-2">These terms are a product-information draft and should be reviewed by a qualified legal professional before launch.</p>
    </div>
  </MainLayout>
);

export default Terms;
