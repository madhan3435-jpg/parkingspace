import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Shield, MapPin, Lock, Users, Mail, Database } from "lucide-react";

const sections = [
  { icon: Users, title: "1. Information you provide", items: ["Account details such as your name, email address, mobile number and password credentials.", "Profile and parking-space details you submit, including listing descriptions, photos, vehicle or booking information where requested.", "Messages, support requests, reviews and feedback you choose to send through the service."] },
  { icon: MapPin, title: "2. Location information", description: "If you allow location access in your browser or device, we use your approximate device location to centre maps or help show nearby parking. You can deny or revoke this permission in your device or browser settings; some nearby features may then be less useful. Public parking directions can also be opened without granting location access." },
  { icon: Database, title: "3. How information is used", items: ["Create and manage accounts, profiles, parking listings and monthly-pass requests.", "Show relevant parking information, maps and directions, and support communication between Space Seekers and Space Providers.", "Operate booking status, arrival-code verification, notifications, safety checks, support and platform administration.", "Maintain, secure and improve the service; understand page usage and app performance through in-app usage analytics; and investigate misuse or technical issues."] },
  { icon: Users, title: "4. When information is shared", description: "We do not sell personal information. Information may be shared when needed to operate the service: with the relevant Space Provider or Space Seeker for a request or pass; with service providers that support the app; with administrators for support and safety; or where required by law. Only information needed for the relevant purpose should be shared." },
  { icon: Database, title: "5. Service providers", items: ["Supabase: database and account/authentication services used by the platform.", "Vercel: website hosting and deployment infrastructure.", "Zoho Mail: business email hosting for messages sent to or received by our support mailbox, including support and grievance communications.", "OneSignal: push or other app notifications, where those features are enabled.", "Anthropic: AI features may send the text you submit to the relevant AI feature to Anthropic for processing. Do not submit sensitive personal information to an AI feature unless it is necessary and you are comfortable doing so.", "The service may also use map or other providers for features that depend on them. The exact providers and data flows should be checked against the live configuration and updated here when they change."] },
  { icon: Lock, title: "6. Location, device and security", description: "The app may receive technical information from your browser or device and use essential service logs to keep the platform working. We use access controls and security measures appropriate to the service, but no internet service can guarantee absolute security." },
  { icon: Shield, title: "7. Retention and your choices", description: "We retain information for as long as needed to provide the service, meet legal or operational requirements, resolve disputes and maintain booking records. The app includes an account-closure option. Closing an account may cancel open requests, hide your listings and anonymise or retain certain completed booking records where needed for the other party's history, platform records or legal obligations. Some information may remain in backups or records for a limited period." },
  { icon: Mail, title: "8. Contact and policy updates", description: "For privacy questions, data requests or complaints, contact the Grievance Officer, TheParkingSpace, at support@theparkingspace.in. The person responsible for this role is the platform operator. We may update this policy as the app changes and will post the latest version here." },
];

const Privacy = () => (
  <MainLayout>
    <div className="container max-w-3xl py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Privacy Policy</h1>
      <p className="text-muted-foreground mb-6 text-sm">This policy explains how TheParkingSpace handles information when you use the app and website.</p>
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
      <p className="text-xs text-muted-foreground mt-2">This is a product-aligned draft, not legal advice. Review it against all analytics, hosting, notification and data-retention settings before public launch.</p>
    </div>
  </MainLayout>
);

export default Privacy;
