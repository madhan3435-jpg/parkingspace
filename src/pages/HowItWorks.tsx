import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { 
  Search, 
  MapPin, 
  Calendar, 
  CreditCard, 
  QrCode, 
  Car, 
  Shield, 
  Clock, 
  Users, 
  Building,
  CheckCircle,
  ArrowRight
} from "lucide-react";

const HowItWorks = () => {
  const driverSteps = [
    {
      icon: Search,
      title: "Search for Parking",
      description: "Enter your destination address or use the map to find available parking spaces near your location. Filter by price, amenities, and parking type.",
    },
    {
      icon: MapPin,
      title: "Choose Your Spot",
      description: "Browse through verified parking spaces with photos, ratings, and reviews. Check availability, operating hours, and amenities like CCTV, EV charging, or covered parking.",
    },
    {
      icon: Calendar,
      title: "Select Time & Book",
      description: "Choose your parking duration - hourly, daily, or custom time slots. See transparent pricing with no hidden fees before you confirm.",
    },
    {
      icon: CreditCard,
      title: "Pay Securely",
      description: "Complete your booking with secure online payment. We support multiple payment methods for your convenience.",
    },
    {
      icon: QrCode,
      title: "Get Your QR Code",
      description: "Receive a unique QR code for your booking. Show this at the parking location for quick entry and exit.",
    },
    {
      icon: Car,
      title: "Park & Go",
      description: "Navigate to your spot using in-app directions. Enjoy hassle-free parking with guaranteed availability.",
    },
  ];

  const ownerSteps = [
    {
      icon: Users,
      title: "Sign Up as Space Partner",
      description: "Create your account and select 'List Parking' during registration. Complete your profile verification.",
    },
    {
      icon: Building,
      title: "List Your Space",
      description: "Add your parking space with photos, location, capacity, and pricing. Set your operating hours and available amenities.",
    },
    {
      icon: Shield,
      title: "Get Verified",
      description: "Our team reviews your listing for quality and accuracy. Once approved, your space goes live on the platform.",
    },
    {
      icon: CreditCard,
      title: "Earn Money",
      description: "Receive bookings from car partners and earn money. Track your earnings and manage bookings from your dashboard.",
    },
  ];

  const features = [
    {
      icon: Shield,
      title: "Verified Spaces",
      description: "All parking spaces are verified by our team for safety and accuracy.",
    },
    {
      icon: Clock,
      title: "24/7 Support",
      description: "Our support team is available round the clock to help you.",
    },
    {
      icon: CreditCard,
      title: "Secure Payments",
      description: "All transactions are encrypted and processed securely.",
    },
    {
      icon: QrCode,
      title: "Easy Check-in",
      description: "Quick entry and exit with QR code technology.",
    },
  ];

  return (
    <MainLayout>
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-primary/10 via-background to-secondary/10 py-16 md:py-24">
        <div className="container text-center">
          <h1 className="text-4xl md:text-5xl font-bold mb-6">
            How TheParkingSpace Works
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto mb-8">
            India's trusted parking booking platform. Find, book, and park with ease across major cities. 
            No more circling the block looking for parking!
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild size="lg">
              <Link to="/search">Find Parking Now</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/signup?role=owner">List Your Space</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* For Drivers Section */}
      <section className="py-16 md:py-20">
        <div className="container">
          <div className="text-center mb-12">
            <span className="text-primary font-semibold mb-2 block">For Car Partners</span>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Book Parking in Minutes</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Follow these simple steps to find and book your perfect parking spot
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {driverSteps.map((step, index) => (
              <Card key={step.title} className="relative overflow-hidden group hover:shadow-lg transition-shadow">
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0">
                      <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                        <step.icon className="h-6 w-6 text-primary" />
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-primary mb-1">Step {index + 1}</div>
                      <h3 className="text-lg font-semibold mb-2">{step.title}</h3>
                      <p className="text-muted-foreground text-sm">{step.description}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* For Owners Section */}
      <section className="py-16 md:py-20 bg-muted/30">
        <div className="container">
          <div className="text-center mb-12">
            <span className="text-primary font-semibold mb-2 block">For Space Partners</span>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Earn from Your Parking Space</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Turn your unused parking space into a source of income
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {ownerSteps.map((step, index) => (
              <Card key={step.title} className="text-center group hover:shadow-lg transition-shadow">
                <CardContent className="p-6">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4 group-hover:bg-primary/20 transition-colors">
                    <step.icon className="h-8 w-8 text-primary" />
                  </div>
                  <div className="text-sm font-medium text-primary mb-1">Step {index + 1}</div>
                  <h3 className="text-lg font-semibold mb-2">{step.title}</h3>
                  <p className="text-muted-foreground text-sm">{step.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="text-center mt-10">
            <Button asChild size="lg">
              <Link to="/signup?role=owner">
                Start Earning Today <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 md:py-20">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Why Choose TheParkingSpace?</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              We make parking simple, safe, and stress-free
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => (
              <div key={feature.title} className="text-center p-6">
                <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                  <feature.icon className="h-7 w-7 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Parking Types Section */}
      <section className="py-16 md:py-20 bg-muted/30">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Types of Parking Available</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Find the perfect parking option for your needs
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { title: "Mall Parking", desc: "Convenient parking at shopping malls with easy access to stores" },
              { title: "Hotel Parking", desc: "Secure parking at hotels for guests and visitors" },
              { title: "Highway Parking", desc: "Rest stops and parking along major highways" },
              { title: "Restaurant Parking", desc: "Dedicated parking for restaurant customers" },
              { title: "Government Parking", desc: "Public parking spaces managed by local authorities" },
              { title: "Private Parking", desc: "Individual parking spaces listed by space partners" },
            ].map((type) => (
              <div key={type.title} className="flex items-start gap-3 p-4 bg-background rounded-lg">
                <CheckCircle className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                <div>
                  <h3 className="font-semibold mb-1">{type.title}</h3>
                  <p className="text-muted-foreground text-sm">{type.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 md:py-20">
        <div className="container">
          <Card className="bg-primary text-primary-foreground">
            <CardContent className="p-8 md:p-12 text-center">
              <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to Get Started?</h2>
              <p className="text-primary-foreground/80 max-w-2xl mx-auto mb-8">
                Join thousands of users who trust TheParkingSpace for their parking needs. 
                Find your spot or start earning from your space today!
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button asChild size="lg" variant="secondary">
                  <Link to="/search">Find Parking</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/10">
                  <Link to="/signup">Create Account</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </MainLayout>
  );
};

export default HowItWorks;
