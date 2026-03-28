import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { Search, Car, MapPin, Clock, Shield, ChevronRight } from "lucide-react";

const Index = () => {
  return (
    <MainLayout hideFooter>
      <div className="flex flex-col min-h-[calc(100vh-4rem)]">
        {/* Hero Section */}
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="text-center space-y-8 max-w-2xl w-full">
            {/* Logo */}
            <div className="mx-auto h-16 w-16 bg-primary/10 rounded-2xl flex items-center justify-center">
              <Car className="h-8 w-8 text-primary" />
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-5xl font-bold text-foreground tracking-tight">
                Find parking in seconds
              </h1>
              <p className="text-muted-foreground text-base sm:text-lg max-w-md mx-auto">
                Book affordable parking spots near you. Safe, simple, and instant.
              </p>
            </div>

            {/* Pill Search CTA */}
            <div className="flex flex-col sm:flex-row items-center gap-3 justify-center pt-2 w-full max-w-md mx-auto">
              <Button
                size="lg"
                asChild
                className="w-full sm:flex-1 h-12 rounded-full text-base gap-2 shadow-md hover:shadow-lg transition-shadow"
              >
                <Link to="/search">
                  <Search className="h-5 w-5" />
                  Find Parking
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="w-full sm:flex-1 h-12 rounded-full text-base gap-2"
              >
                <Link to="/owner/spaces/new">
                  <MapPin className="h-5 w-5" />
                  List Your Space
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Feature Pills */}
        <div className="px-4 pb-8">
          <div className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { icon: MapPin, title: "Nearby Spots", desc: "GPS-based search" },
              { icon: Clock, title: "Instant Booking", desc: "Book in 30 seconds" },
              { icon: Shield, title: "Secure Parking", desc: "Verified locations" },
            ].map((f) => (
              <Link
                key={f.title}
                to="/search"
                className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 hover:border-primary/30 hover:shadow-sm transition-all group"
              >
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">{f.title}</p>
                  <p className="text-xs text-muted-foreground">{f.desc}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-primary transition-colors shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Index;
