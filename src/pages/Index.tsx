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
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/8 via-background to-accent/5 py-16 lg:py-24">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-accent/10 rounded-full blur-3xl" />
        </div>
        
        <div className="container relative">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div className="space-y-6 lg:space-y-8">
              <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-medium border border-primary/20">
                <Sparkles className="h-4 w-4" />
                Trusted by 50,000+ drivers across India
              </div>
              
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground leading-[1.1] tracking-tight">
                Find & Book{" "}
                <span className="text-primary relative">
                  Parking
                  <svg className="absolute -bottom-2 left-0 w-full h-3 text-primary/30" viewBox="0 0 100 12" preserveAspectRatio="none">
                    <path d="M0,8 Q50,0 100,8" stroke="currentColor" strokeWidth="4" fill="none" />
                  </svg>
                </span>{" "}
                <br className="hidden sm:block" />
                in Seconds
              </h1>
              
              <p className="text-lg text-muted-foreground max-w-lg leading-relaxed">
                Stop circling for parking. Book verified parking spots near your destination with real-time availability and secure payments.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button size="lg" asChild className="gap-2 h-12 px-6 text-base shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all">
                  <Link to="/search">
                    <Search className="h-5 w-5" />
                    Find Parking Now
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="gap-2 h-12 px-6 text-base hover:bg-muted/50">
                  <Link to="/signup?role=owner">
                    <Car className="h-5 w-5" />
                    List Your Space
                  </Link>
                </Button>
              </div>
              
              <div className="flex items-center gap-6 sm:gap-10 pt-6">
                {[
                  { value: "1000+", label: "Parking Spots" },
                  { value: "10+", label: "Cities" },
                  { value: "50K+", label: "Happy Drivers" },
                ].map((stat, i) => (
                  <div key={stat.label} className="flex items-center gap-6 sm:gap-10">
                    {i > 0 && <div className="h-12 w-px bg-border" />}
                    <div>
                      <div className="text-2xl sm:text-3xl font-bold text-foreground">{stat.value}</div>
                      <div className="text-sm text-muted-foreground">{stat.label}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Hero Visual */}
            <div className="relative hidden lg:block">
              <div className="aspect-square max-w-md mx-auto">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-primary/10 to-transparent rounded-3xl rotate-6" />
                <div className="absolute inset-0 bg-gradient-to-br from-accent/20 via-accent/10 to-transparent rounded-3xl -rotate-6" />
                <Card className="relative h-full border-0 shadow-2xl shadow-primary/10">
                  <CardContent className="h-full flex flex-col items-center justify-center p-8 space-y-6">
                    <div className="relative">
                      <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl animate-pulse" />
                      <div className="relative h-24 w-24 bg-gradient-to-br from-primary to-primary/80 rounded-full flex items-center justify-center shadow-lg">
                        <MapPin className="h-12 w-12 text-primary-foreground" />
                      </div>
                    </div>
                    <div className="text-center space-y-2">
                      <h3 className="text-xl font-semibold">Interactive Map</h3>
                      <p className="text-muted-foreground text-sm max-w-xs">
                        See available parking in real-time with live slot updates
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-2 w-2 rounded-full bg-primary/30" />
                      ))}
                      <div className="h-2 w-6 rounded-full bg-primary" />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 lg:py-24 bg-muted/30">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-12 lg:mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4 tracking-tight">Why Choose ParkingSpace?</h2>
            <p className="text-muted-foreground text-lg">
              The smarter way to park. Save time, money, and hassle with India's leading parking platform.
            </p>
          </div>
          
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, i) => (
              <Card 
                key={feature.title} 
                className="group border-0 bg-card/50 backdrop-blur-sm hover:bg-card hover:shadow-xl hover:shadow-primary/5 transition-all duration-300"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <CardContent className="p-6">
                  <div className="h-12 w-12 mb-5 bg-gradient-to-br from-primary/10 to-primary/5 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                    <feature.icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-16 lg:py-24">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-12 lg:mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4 tracking-tight">How It Works</h2>
            <p className="text-muted-foreground text-lg">
              Book your parking spot in 3 simple steps
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8 lg:gap-12">
            {steps.map((step, index) => (
              <div key={step.number} className="relative group">
                {/* Connector line */}
                {index < steps.length - 1 && (
                  <div className="hidden md:block absolute top-12 left-[60%] w-full h-px bg-gradient-to-r from-border to-transparent" />
                )}
                
                <div className="relative bg-card rounded-2xl p-6 lg:p-8 border border-border/50 hover:border-primary/30 hover:shadow-lg transition-all duration-300">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="h-12 w-12 bg-primary/10 rounded-xl flex items-center justify-center">
                      <step.icon className="h-6 w-6 text-primary" />
                    </div>
                    <span className="text-4xl font-bold text-primary/20">{step.number}</span>
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{step.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cities Section */}
      <section className="py-16 lg:py-24 bg-muted/30">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4 tracking-tight">Available in Major Cities</h2>
            <p className="text-muted-foreground text-lg">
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
                <Card className="border border-border/50 bg-card/50 hover:bg-card hover:border-primary/30 hover:shadow-lg transition-all duration-300">
                  <CardContent className="p-5 text-center">
                    <div className="h-10 w-10 mx-auto mb-3 bg-primary/10 rounded-lg flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                      <MapPin className="h-5 w-5 text-primary" />
                    </div>
                    <h4 className="font-semibold group-hover:text-primary transition-colors">
                      {city.name}
                    </h4>
                    <p className="text-sm text-muted-foreground mt-1">{city.spots}+ spots</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section for Owners */}
      <section className="py-16 lg:py-24">
        <div className="container">
          <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-primary via-primary to-primary/90">
            {/* Background decoration */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
              <div className="absolute bottom-0 left-0 w-96 h-96 bg-white/5 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2" />
            </div>
            
            <CardContent className="relative p-8 lg:p-12">
              <div className="grid lg:grid-cols-2 gap-8 items-center">
                <div className="space-y-6">
                  <h2 className="text-3xl sm:text-4xl font-bold text-primary-foreground tracking-tight">
                    Own a Parking Space?
                  </h2>
                  <p className="text-primary-foreground/80 text-lg leading-relaxed">
                    Turn your unused parking into passive income. List your space for free and start earning today.
                  </p>
                  <ul className="space-y-4">
                    {[
                      "Free listing, no hidden charges",
                      "You control prices & availability",
                      "Secure payouts every week",
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-3">
                        <div className="h-6 w-6 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                          <CheckCircle className="h-4 w-4 text-primary-foreground" />
                        </div>
                        <span className="text-primary-foreground">{item}</span>
                      </li>
                    ))}
                  </ul>
                  <Button size="lg" variant="secondary" asChild className="gap-2 h-12 px-6 text-base shadow-lg hover:shadow-xl transition-all mt-2">
                    <Link to="/signup?role=owner">
                      Start Earning Now
                      <ArrowRight className="h-5 w-5" />
                    </Link>
                  </Button>
                </div>
                
                <div className="hidden lg:flex justify-center">
                  <div className="relative">
                    <div className="absolute inset-0 bg-white/10 rounded-full blur-2xl animate-pulse" />
                    <div className="relative h-56 w-56 bg-white/10 backdrop-blur-sm rounded-full flex items-center justify-center border border-white/20">
                      <Car className="h-28 w-28 text-primary-foreground/60" />
                    </div>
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
