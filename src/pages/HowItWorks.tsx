import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import { MapPin, Search, CheckCircle, KeyRound, Wallet, Car, ArrowRight } from "lucide-react";

const driverSteps = [
  { icon: Search, title: "Find a private space", description: "Search available private parking spaces and review the location, price and details of the monthly pass." },
  { icon: CheckCircle, title: "Send a request", description: "Request the monthly pass. The Space Provider reviews your request and must accept it before the pass can start." },
  { icon: KeyRound, title: "Verify your arrival", description: "On the first day, show the four-digit arrival code in My Bookings. The Space Provider enters the code to activate your 30-day pass." },
  { icon: Wallet, title: "Pay the Space Provider", description: "Arrange payment directly with the Space Provider at the location, for example by cash or UPI. Payment is not collected in the app." },
];

const ownerSteps = [
  { icon: Car, title: "List your space", description: "Add your private parking space and its details. Your listing is subject to the platform's review and approval process." },
  { icon: CheckCircle, title: "Review requests", description: "Check incoming monthly-pass requests and accept or decline based on your availability." },
  { icon: KeyRound, title: "Verify the arrival code", description: "When the Space Seeker arrives on the agreed first day, enter their four-digit code to start the 30-day pass." },
];

const HowItWorks = () => (
  <MainLayout>
    <section className="py-14 md:py-20 bg-gradient-to-br from-primary/10 via-background to-secondary/10">
      <div className="container max-w-4xl text-center">
        <h1 className="text-3xl sm:text-5xl font-bold mb-5">How TheParkingSpace Works</h1>
        <p className="text-lg text-muted-foreground max-w-3xl mx-auto mb-8">
          Discover public parking with directions, or request a 30-day pass for a private parking space.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild size="lg"><Link to="/search">Find Parking</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/owner/spaces/new">List Your Space</Link></Button>
        </div>
      </div>
    </section>

    <section className="py-14 md:py-20">
      <div className="container max-w-5xl">
        <div className="text-center mb-10">
          <span className="text-primary font-semibold">For Space Seekers</span>
          <h2 className="text-2xl sm:text-3xl font-bold mt-2">Get a monthly parking pass</h2>
          <p className="text-muted-foreground mt-2">A request is confirmed only after the Space Provider accepts it.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-5">
          {driverSteps.map((step, index) => (
            <Card key={step.title}>
              <CardContent className="p-6 flex gap-4">
                <div className="h-11 w-11 shrink-0 rounded-full bg-primary/10 flex items-center justify-center"><step.icon className="h-5 w-5 text-primary" /></div>
                <div><p className="text-xs font-semibold text-primary mb-1">STEP {index + 1}</p><h3 className="font-semibold mb-2">{step.title}</h3><p className="text-sm text-muted-foreground">{step.description}</p></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>

    <section className="py-14 md:py-20 bg-muted/30">
      <div className="container max-w-5xl">
        <div className="text-center mb-10">
          <span className="text-primary font-semibold">For Space Providers</span>
          <h2 className="text-2xl sm:text-3xl font-bold mt-2">Share your private parking space</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {ownerSteps.map((step, index) => (
            <Card key={step.title}>
              <CardContent className="p-6">
                <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center mb-4"><step.icon className="h-5 w-5 text-primary" /></div>
                <p className="text-xs font-semibold text-primary mb-1">STEP {index + 1}</p>
                <h3 className="font-semibold mb-2">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="text-center mt-8"><Button asChild size="lg"><Link to="/owner/spaces/new">List a parking space <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></div>
      </div>
    </section>

    <section className="py-12">
      <div className="container max-w-3xl text-center">
        <MapPin className="h-8 w-8 text-primary mx-auto mb-3" />
        <h2 className="text-xl font-semibold mb-2">What about public parking?</h2>
        <p className="text-sm text-muted-foreground">
          Public parking entries are provided for information and directions only. Availability, entry rules and fees are set by the parking operator; use and pay at the location. They cannot currently be booked or paid for through this app.
        </p>
      </div>
    </section>
  </MainLayout>
);

export default HowItWorks;
