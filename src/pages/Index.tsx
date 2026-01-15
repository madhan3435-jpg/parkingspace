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
  Calendar,
  Car,
  CheckCircle,
  Star,
  ArrowRight,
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
  },
  {
    number: "02",
    title: "Choose & Book",
    description: "Select a parking space, choose your time slot and book instantly",
  },
  {
    number: "03",
    title: "Park & Pay",
    description: "Navigate to parking, show your QR code, and enjoy hassle-free parking",
  },
];

const cities = [
  { name: "Mumbai", spots: 250 },
  { name: "Delhi", spots: 320 },
  { name: "Bangalore", spots: 180 },
  { name: "Hyderabad", spots: 150 },
  { name: "Chennai", spots: 120 },
  { name: "Pune", spots: 95 },
];

const Index = () => {
  return (
    <MainLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-primary/5 to-background py-20 lg:py-28">
        <div className="container">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8 animate-fade-in">
              <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-medium">
                <Star className="h-4 w-4 fill-primary" />
                Trusted by 50,000+ drivers across India
              </div>
              <h1 className="text-4xl lg:text-6xl font-bold text-foreground leading-tight">
                Find & Book{" "}
                <span className="text-primary">Parking</span>{" "}
                in Seconds
              </h1>
              <p className="text-lg text-muted-foreground max-w-lg">
                Stop circling for parking. Book verified parking spots near your destination with real-time availability and secure payments.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" asChild className="gap-2">
                  <Link to="/search">
                    <Search className="h-5 w-5" />
                    Find Parking Now
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="gap-2">
                  <Link to="/signup?role=owner">
                    <Car className="h-5 w-5" />
                    List Your Space
                  </Link>
                </Button>
              </div>
              <div className="flex items-center gap-8 pt-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-foreground">1000+</div>
                  <div className="text-sm text-muted-foreground">Parking Spots</div>
                </div>
                <div className="h-10 w-px bg-border" />
                <div className="text-center">
                  <div className="text-2xl font-bold text-foreground">10+</div>
                  <div className="text-sm text-muted-foreground">Cities</div>
                </div>
                <div className="h-10 w-px bg-border" />
                <div className="text-center">
                  <div className="text-2xl font-bold text-foreground">50K+</div>
                  <div className="text-sm text-muted-foreground">Happy Drivers</div>
                </div>
              </div>
            </div>

            {/* Hero Image/Illustration */}
            <div className="relative hidden lg:block">
              <div className="aspect-square relative">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-primary/5 rounded-3xl" />
                <div className="absolute inset-8 bg-card rounded-2xl shadow-card flex items-center justify-center">
                  <div className="text-center space-y-4 p-8">
                    <div className="h-20 w-20 mx-auto bg-primary/10 rounded-full flex items-center justify-center">
                      <MapPin className="h-10 w-10 text-primary" />
                    </div>
                    <h3 className="text-xl font-semibold">Interactive Map</h3>
                    <p className="text-muted-foreground text-sm">
                      See available parking in real-time with live slot updates
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-muted/50">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Why Choose ParkingSpace?</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              The smarter way to park. Save time, money, and hassle with India's leading parking platform.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => (
              <Card key={feature.title} className="border-0 shadow-card hover:shadow-lg transition-shadow">
                <CardContent className="p-6 text-center">
                  <div className="h-12 w-12 mx-auto mb-4 bg-primary/10 rounded-xl flex items-center justify-center">
                    <feature.icon className="h-6 w-6 text-primary" />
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
      <section className="py-20">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">How It Works</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Book your parking spot in 3 simple steps
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {steps.map((step, index) => (
              <div key={step.number} className="relative">
                <div className="text-6xl font-bold text-primary/10 mb-4">{step.number}</div>
                <h3 className="text-xl font-semibold mb-2">{step.title}</h3>
                <p className="text-muted-foreground">{step.description}</p>
                {index < steps.length - 1 && (
                  <ArrowRight className="hidden md:block absolute top-8 -right-4 h-8 w-8 text-muted-foreground/30" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cities Section */}
      <section className="py-20 bg-muted/50">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Available in Major Cities</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Find parking spots across India's busiest cities
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {cities.map((city) => (
              <Link
                key={city.name}
                to={`/search?city=${city.name.toLowerCase()}`}
                className="group"
              >
                <Card className="border hover:border-primary hover:shadow-card transition-all">
                  <CardContent className="p-4 text-center">
                    <h4 className="font-semibold group-hover:text-primary transition-colors">
                      {city.name}
                    </h4>
                    <p className="text-sm text-muted-foreground">{city.spots}+ spots</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section for Owners */}
      <section className="py-20">
        <div className="container">
          <Card className="bg-primary text-primary-foreground overflow-hidden">
            <CardContent className="p-8 lg:p-12">
              <div className="grid lg:grid-cols-2 gap-8 items-center">
                <div className="space-y-6">
                  <h2 className="text-3xl font-bold">Own a Parking Space?</h2>
                  <p className="text-primary-foreground/80 text-lg">
                    Turn your unused parking into passive income. List your space for free and start earning today.
                  </p>
                  <ul className="space-y-3">
                    {[
                      "Free listing, no hidden charges",
                      "You control prices & availability",
                      "Secure payouts every week",
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-accent" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <Button size="lg" variant="secondary" asChild className="gap-2">
                    <Link to="/signup?role=owner">
                      Start Earning Now
                      <ArrowRight className="h-5 w-5" />
                    </Link>
                  </Button>
                </div>
                <div className="hidden lg:flex justify-center">
                  <div className="h-48 w-48 bg-primary-foreground/10 rounded-full flex items-center justify-center">
                    <Car className="h-24 w-24 text-primary-foreground/50" />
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

export default Index;
