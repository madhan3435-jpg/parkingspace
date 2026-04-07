import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { Search, Car, MapPin, Clock, Shield, ArrowRight } from "lucide-react";

const Index = () => {
  return (
    <MainLayout hideFooter>
      <div className="flex flex-col min-h-[calc(100vh-4rem)]">
        {/* Hero */}
        <div className="flex-1 flex items-center justify-center px-5 py-12 sm:py-20">
          <div className="text-center space-y-8 max-w-xl w-full">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium">
              <Car className="h-4 w-4" />
              Smart Parking Made Simple
            </div>

            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl font-bold text-foreground tracking-tight leading-[1.1]">
                Find parking<br />in seconds
              </h1>
              <p className="text-muted-foreground text-base sm:text-lg max-w-sm mx-auto leading-relaxed">
                Book affordable, verified parking spots near you — safe and instant.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 justify-center w-full max-w-sm mx-auto">
              <Button
                size="lg"
                asChild
                className="w-full sm:flex-1 h-[52px] rounded-full text-base gap-2 shadow-md hover:shadow-lg transition-shadow"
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
                className="w-full sm:flex-1 h-[52px] rounded-full text-base gap-2"
              >
                <Link to="/owner/spaces/new">
                  <MapPin className="h-5 w-5" />
                  List Your Space
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Features */}
        <div className="px-5 pb-24 md:pb-12">
          <div className="max-w-xl mx-auto space-y-3">
            {[
              { icon: MapPin, title: "Nearby Spots", desc: "GPS-powered search finds spots closest to you" },
              { icon: Clock, title: "Instant Booking", desc: "Reserve your spot in under 30 seconds" },
              { icon: Shield, title: "Verified & Secure", desc: "All locations are verified with CCTV coverage" },
            ].map((f) => (
              <Link
                key={f.title}
                to="/search"
                className="flex items-center gap-4 p-4 rounded-2xl bg-card border border-border/40 hover:border-primary/30 hover:shadow-sm transition-all group"
              >
                <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">{f.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{f.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Index;
