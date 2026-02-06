import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { Search, Car } from "lucide-react";

const Index = () => {
  return (
    <MainLayout hideFooter>
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="text-center space-y-8 max-w-lg">
          {/* Logo / Icon */}
          <div className="mx-auto h-20 w-20 bg-primary/10 rounded-2xl flex items-center justify-center">
            <Car className="h-10 w-10 text-primary" />
          </div>

          {/* Title */}
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              ParkingSpace
            </h1>
            <p className="text-muted-foreground text-lg">
              Find and book parking in seconds
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-3 pt-4 w-full">
            <Button size="lg" asChild className="gap-2 h-12 sm:h-14 text-base sm:text-lg w-full">
              <Link to="/search">
                <Search className="h-4 w-4 sm:h-5 sm:w-5" />
                Find Parking
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="gap-2 h-12 sm:h-14 text-base sm:text-lg w-full">
              <Link to="/owner/spaces/new">
                <Car className="h-4 w-4 sm:h-5 sm:w-5" />
                List Your Space
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Index;
