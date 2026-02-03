import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MainLayout } from "@/components/layout/MainLayout";
import { Search, Car } from "lucide-react";

const Index = () => {
  return (
    <MainLayout>
      <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="flex flex-col gap-4 w-full max-w-sm">
          <Button size="lg" asChild className="gap-2 h-16 text-lg">
            <Link to="/search">
              <Search className="h-5 w-5" />
              Find Parking
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild className="gap-2 h-16 text-lg">
            <Link to="/owner/spaces/new">
              <Car className="h-5 w-5" />
              List Your Space
            </Link>
          </Button>
        </div>
      </div>
    </MainLayout>
  );
};

export default Index;
