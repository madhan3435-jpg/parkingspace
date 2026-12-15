import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FileText, User, MapPin, CalendarClock, CreditCard, Car, ShieldAlert,
  MessageSquare, Ban, Scale, Mail,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type TermsSection = {
  icon: LucideIcon;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

const sections: TermsSection[] = [
  {
    icon: FileText,
    title: "1. About TheParkingSpace",
    paragraphs: [
      "TheParkingSpace (TPS) is an online platform that helps people find parking and helps parking-space owners or authorised operators list parking spaces. TPS provides listing, discovery and booking-request tools so Space Seekers and Space Providers can connect.",
      "TPS is a platform only. Unless a specific service is expressly stated otherwise in writing, TPS does not own, operate, inspect, guard or manage the listed parking premises and does not itself provide the parking space.",
    ],
  },
  {
    icon: User,
    title: "2. Accounts and accurate information",
    bullets: [
      "You must provide accurate, current information and keep your login credentials secure.",
      "Use only an account you are authorised to operate. You are responsible for activity carried out through your account.",
      "You may use the platform as a Space Seeker, a Space Provider, or both, subject to the features and verification requirements shown in the app.",
      "Do not create misleading listings, impersonate another person, misuse contact details, or use TPS for unlawful activity.",
    ],
  },
  {
    icon: MapPin,
    title: "3. Space Provider responsibilities",
    bullets: [
      "You must have the right and authority to offer the listed space and must keep listing details, availability, dimensions, access instructions, restrictions and prices accurate.",
      "You must make the space available as agreed for each booking you accept and promptly update availability when it changes.",
      "You are responsible for ensuring that the premises may lawfully be offered for parking and for obtaining any permissions required from an owner, society, landlord or authority.",
      "You must communicate material access or safety conditions to the Space Seeker before the booking begins.",
    ],
  },
  {
    icon: CalendarClock,
    title: "4. Booking requests and confirmations",
    bullets: [
      "A booking request is not a confirmed booking. The Space Provider has 15 minutes to accept or reject a request. If no decision is recorded within that period, the request expires automatically.",
      "A booking is confirmed only when the Space Provider accepts it and the app displays the confirmed status.",
      "A Space Seeker may have only one open booking at a time, in accordance with the booking rules displayed in the app. A new request may be made when the earlier booking is rejected, expires, is cancelled or is completed.",
      "A confirmed booking reserves the relevant space for its accepted time period. Overlapping confirmed bookings for the same space are not permitted.",
      "A Space Provider may accept bookings for different spaces at the same time, subject to each space's availability.",
      "The booking details shown in the app, including the space, vehicle, dates and times, form part of the booking arrangement.",
    ],
  },
  {
    icon: Car,
    title: "5. Arrival, parking and extensions",
    bullets: [
      "The service is for self-parking only. TPS does not provide valet services, driving, vehicle handling, vehicle custody, key collection or key holding.",
      "The Space Seeker must park only in the agreed space and follow the Space Provider's reasonable access, vehicle and site instructions.",
      "Early arrival requires the Space Provider's approval. Arrival after the booked start time is permitted only within the confirmed booking period.",
      "A booking extension is not automatic and requires the Space Provider's approval through the app or another clearly recorded agreement.",
      "The Space Seeker must leave by the booked end time. Any late-departure arrangement or additional charge must be agreed directly between the Space Seeker and Space Provider.",
      "At the booked end time, the app may mark the booking completed in accordance with its booking workflow. This does not replace either party's responsibility to communicate about actual departure or unresolved issues.",
    ],
  },
  {
    icon: CreditCard,
    title: "6. Parking charges and payments",
    bullets: [
      "Parking charges are arranged and paid directly between the Space Seeker and Space Provider using the payment method they agree.",
      "TPS does not collect or hold parking charges on behalf of either party and does not process refunds of those parking charges.",
      "Any platform fee or other charge presented by TPS in the app is separate from the parking charge and will be shown in the relevant flow before the user proceeds.",
      "The parties are responsible for keeping their own records of payments and for resolving payment, refund or deposit disagreements directly with each other.",
    ],
  },
  {
    icon: Ban,
    title: "7. Cancellations, rejection and expiry",
    bullets: [
      "A Space Provider may accept or reject a pending request. A rejection reason may be provided but is not mandatory.",
      "A Space Seeker may cancel a confirmed booking before its scheduled start time using the app's cancellation option, where available.",
      "If a Space Provider needs to cancel a confirmed booking, the Provider must notify the Space Seeker as soon as possible.",
      "Any refund, reimbursement or other financial resolution arising from a cancellation is to be agreed directly between the Space Seeker and Space Provider. TPS does not hold or refund the parking payment.",
      "Pending requests that receive no response within 15 minutes expire. The app may also show other booking states, including rejected, expired, cancelled and completed.",
    ],
  },
  {
    icon: MessageSquare,
    title: "8. Contact details, messages and reviews",
    bullets: [
      "For a pending request, the Space Provider may be shown the Space Seeker's name, phone number and relevant vehicle details so the request can be assessed.",
      "After a booking is confirmed, the Space Seeker may be shown the Space Provider's name and phone number for booking coordination.",
      "Email addresses are not shared with the other party as part of the booking contact flow. Do not use contact details for marketing, harassment or unrelated purposes.",
      "Ratings and reviews may be submitted only after a booking is completed, where the feature is available. Reviews must be truthful, relevant and respectful.",
    ],
  },
  {
    icon: ShieldAlert,
    title: "9. Safety, responsibility and limitations",
    bullets: [
      "Each party is responsible for checking that the parking arrangement is suitable and lawful for their circumstances before proceeding.",
      "Space Providers are responsible for the premises and the accuracy of their listings. Space Seekers are responsible for their vehicle, parking conduct and compliance with site rules.",
      "TPS does not take possession or custody of vehicles and is not responsible for driving, moving, guarding or storing vehicles.",
      "TPS does not guarantee that a listing will remain available, that a Space Provider will accept a request, or that a user's interaction with another user will be satisfactory.",
      "Nothing in these terms limits a right or liability that cannot lawfully be limited under applicable law.",
    ],
  },
  {
    icon: Scale,
    title: "10. Misuse, suspension and account closure",
    bullets: [
      "TPS may investigate suspected misuse and may restrict, suspend or close an account where reasonably necessary to protect users, maintain the platform, address fraud or comply with law.",
      "You may stop using TPS and request account closure through the available app process. Open bookings, payment obligations and records that must be retained for legal, safety or operational reasons may remain subject to applicable requirements.",
    ],
  },
  {
    icon: Mail,
    title: "11. Support, legal notices and updates",
    paragraphs: [
      "For general platform support, contact support@theparkingspace.in.",
      "For grievances relating to the platform, contact the Grievance Officer, TheParkingSpace, at support@theparkingspace.in. The platform operator is responsible for handling complaints received at this address. Please include enough detail for the issue to be investigated; do not email passwords or payment credentials.",
      "TPS may update these terms when the platform or applicable requirements change. The latest version and its effective date will be displayed on this page. Material changes will be communicated through the platform where appropriate.",
    ],
  },
];

const Terms = () => (
  <MainLayout>
    <div className="container max-w-3xl py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Terms & Conditions</h1>
      <p className="text-muted-foreground mb-6 text-sm">
        These terms apply when you use TheParkingSpace as a Space Seeker or Space Provider.
        Please read them before creating a listing or making a booking request.
      </p>

      <div className="space-y-4">
        {sections.map((section) => (
          <Card key={section.title}>
            <CardHeader className="pb-2 flex flex-row items-center gap-3">
              <section.icon className="h-5 w-5 text-primary shrink-0" />
              <CardTitle className="text-base">{section.title}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground space-y-2">
              {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.bullets && (
                <ul className="list-disc pl-5 space-y-1">
                  {section.bullets.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="text-xs text-muted-foreground mt-6 text-center">
        Draft for review · © 2026 TheParkingSpace
      </p>
      <p className="text-xs text-muted-foreground mt-2">
        This draft is not legal advice. It must be reviewed by a qualified lawyer and completed
        with the operator's verified legal name and registered address before public
        publication. Any monthly-pass early-termination notice or refund arrangement must also
        be expressly agreed and displayed before a monthly booking is confirmed.
      </p>
    </div>
  </MainLayout>
);

export default Terms;
