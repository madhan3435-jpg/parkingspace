import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import {
  MapPin,
  Clock,
  Shield,
  CreditCard,
  Search,
  Car,
  CheckCircle,
  ArrowRight,
  Sparkles,
} from "lucide-react";

const features = [
  {
    icon: MapPin,
    title: "Find Nearby Parking",
    description: "Search parking spots on an interactive map near your destination",
  },
  {
    icon: Clock,
    title: "Hourly Booking",
    description: "Book parking by the hour, pay only for what you use",
  },
  {
    icon: Shield,
    title: "Secure & Verified",
    description: "All parking spaces are verified with CCTV and security",
  },
  {
    icon: CreditCard,
    title: "Easy Payments",
    description: "Pay securely with UPI, cards, or wallets via Razorpay",
  },
];

const steps = [
  {
    number: "01",
    title: "Search Location",
    description: "Enter your destination or browse the map to find parking spots",
    icon: Search,
  },
  {
    number: "02",
    title: "Choose & Book",
    description: "Select a parking space, choose your time slot and book instantly",
    icon: Clock,
  },
  {
    number: "03",
    title: "Park & Pay",
    description: "Navigate to parking, show your QR code, and enjoy hassle-free parking",
    icon: CheckCircle,
  },
];

const cities = [
  {
    name: "Hyderabad",
    spots: 150,
    description:
      "Book verified parking in Hyderabad near HITEC City, Gachibowli, Banjara Hills and Charminar — hourly and monthly spots with CCTV, EV charging and instant booking.",
  },
  {
    name: "Bengaluru",
    spots: 180,
    description:
      "Find and book parking in Bengaluru across Indiranagar, Koramangala, Whitefield and MG Road. Covered and open spots, EV charging, zero platform fee.",
  },
  {
    name: "Mumbai",
    spots: 250,
    description:
      "Secure parking in Mumbai from Andheri to South Mumbai — book hourly or daily slots near stations, malls and offices with instant confirmation.",
  },
  {
    name: "Delhi",
    spots: 320,
    description:
      "Book parking across Delhi NCR — Connaught Place, Saket, Karol Bagh and Aerocity. Verified spots with CCTV, EV charging and transparent hourly rates.",
  },
  {
    name: "Chennai",
    spots: 120,
    description:
      "Find parking in Chennai near Marina Beach, T. Nagar, OMR and Chennai Central. Reserve covered and open slots in minutes, with no booking fee.",
  },
  {
    name: "Pune",
    spots: 95,
    description:
      "Reserve parking in Pune across Koregaon Park, Baner, Hinjewadi and FC Road — hourly and monthly spots with CCTV and instant QR booking.",
  },
];

const About = () => {
  return (
    <MainLayout>
      {/* Hero Section */}
      <section className="py-12 lg:py-16 bg-gradient-to-br from-primary/5 via-background to-accent/5">
        <div className="container text-center">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-medium border border-primary/20 mb-6">
            <Sparkles className="h-4 w-4" />
            Trusted by 50,000+ car partners across India
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-4">
            About TheParkingSpace
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            India's leading parking platform. Save time, money, and hassle with verified parking spots.
          </p>
          
          <div className="flex items-center justify-center gap-8 sm:gap-12 pt-8">
            {[
              { value: "1000+", label: "Parking Spots" },
              { value: "10+", label: "Cities" },
              { value: "50K+", label: "Happy Car Partners" },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-2xl sm:text-3xl font-bold text-primary">{stat.value}</div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-12 lg:py-16 bg-muted/30">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Why Choose TheParkingSpace?</h2>
            <p className="text-muted-foreground">
              The smarter way to park across India
            </p>
          </div>
          
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((feature) => (
              <Card key={feature.title} className="border-0 bg-card/50 hover:shadow-lg transition-all">
                <CardContent className="p-5">
                  <div className="h-10 w-10 mb-4 bg-primary/10 rounded-lg flex items-center justify-center">
                    <feature.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="font-semibold mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-12 lg:py-16">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">How It Works</h2>
            <p className="text-muted-foreground">Book your parking in 3 simple steps</p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-6">
            {steps.map((step) => (
              <div key={step.number} className="relative">
                <Card className="border border-border/50 hover:border-primary/30 transition-all">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center">
                        <step.icon className="h-5 w-5 text-primary" />
                      </div>
                      <span className="text-3xl font-bold text-primary/20">{step.number}</span>
                    </div>
                    <h3 className="text-lg font-semibold mb-2">{step.title}</h3>
                    <p className="text-sm text-muted-foreground">{step.description}</p>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cities Section */}
      <section className="py-12 lg:py-16 bg-muted/30">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Available in Major Cities</h2>
            <p className="text-muted-foreground">Find parking across India's busiest cities</p>
          </div>
          
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {cities.map((city) => (
              <Link key={city.name} to={`/search?city=${city.name.toLowerCase()}`} className="group">
                <Card className="h-full border border-border/50 hover:border-primary/30 hover:shadow-md transition-all">
                  <CardContent className="p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="h-9 w-9 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                        <MapPin className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-sm group-hover:text-primary transition-colors">
                          Parking in {city.name}
                        </h4>
                        <p className="text-xs text-muted-foreground">{city.spots}+ spots</p>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{city.description}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section for Owners */}
      <section className="py-12 lg:py-16">
        <div className="container">
          <Card className="border-0 bg-gradient-to-br from-primary to-primary/90">
            <CardContent className="p-8 lg:p-10">
              <div className="grid lg:grid-cols-2 gap-6 items-center">
                <div className="space-y-4">
                  <h2 className="text-2xl sm:text-3xl font-bold text-primary-foreground">
                    Own a Parking Space?
                  </h2>
                  <p className="text-primary-foreground/80">
                    Turn your unused parking into passive income. List for free and start earning.
                  </p>
                  <ul className="space-y-2">
                    {["Free listing", "Control prices", "Weekly payouts"].map((item) => (
                      <li key={item} className="flex items-center gap-2 text-primary-foreground text-sm">
                        <CheckCircle className="h-4 w-4" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Button size="lg" variant="secondary" asChild className="gap-2 mt-2">
                    <Link to="/owner/spaces/new">
                      Start Earning <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
                <div className="hidden lg:flex justify-center">
                  <div className="h-40 w-40 bg-white/10 rounded-full flex items-center justify-center">
                    <Car className="h-20 w-20 text-primary-foreground/50" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </MainLayout>
  );
};

export default About;
