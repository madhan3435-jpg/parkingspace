import { useAuth } from "@/contexts/AuthContext";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { 
  MapPin, 
  Calendar, 
  Car, 
  Heart, 
  Clock, 
  Search,
  ChevronRight,
  Plus
} from "lucide-react";

const Dashboard = () => {
  const { user } = useAuth();

  const quickActions = [
    {
      icon: Search,
      title: "Find Parking",
      description: "Search for parking near you",
      link: "/search",
      variant: "default" as const,
    },
    {
      icon: Calendar,
      title: "My Bookings",
      description: "View your booking history",
      link: "/bookings",
      variant: "outline" as const,
    },
    {
      icon: Car,
      title: "My Vehicles",
      description: "Manage your saved vehicles",
      link: "/vehicles",
      variant: "outline" as const,
    },
    {
      icon: Heart,
      title: "Favorites",
      description: "Your saved parking spots",
      link: "/favorites",
      variant: "outline" as const,
    },
  ];

  return (
    <MainLayout>
      <div className="container py-8">
        {/* Welcome Section */}
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">
            Welcome back, {user?.user_metadata?.full_name?.split(" ")[0] || "Driver"}!
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Find and book your perfect parking spot today.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          {quickActions.map((action) => (
            <Link key={action.title} to={action.link}>
              <Card className="h-full hover:shadow-card transition-shadow cursor-pointer group">
                <CardContent className="p-3 sm:p-6">
                  <div className="flex items-start justify-between">
                    <div className="h-8 w-8 sm:h-10 sm:w-10 bg-primary/10 rounded-lg flex items-center justify-center mb-2 sm:mb-4">
                      <action.icon className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    </div>
                    <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                  <h3 className="font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 truncate">{action.title}</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">{action.description}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Active Bookings Section */}
        <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
              <div>
                <CardTitle className="text-base sm:text-lg">Active Bookings</CardTitle>
                <CardDescription className="text-xs sm:text-sm">Your ongoing parking sessions</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild className="text-xs sm:text-sm">
                <Link to="/bookings">View All</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="text-center py-6 sm:py-8 text-muted-foreground">
                <Clock className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 opacity-50" />
                <p className="mb-3 sm:mb-4 text-sm sm:text-base">No active bookings</p>
                <Button asChild size="sm" className="h-9">
                  <Link to="/search">
                    <Search className="mr-2 h-4 w-4" />
                    Find Parking
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
              <div>
                <CardTitle className="text-base sm:text-lg">My Vehicles</CardTitle>
                <CardDescription className="text-xs sm:text-sm">Quick booking with saved vehicles</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild className="text-xs sm:text-sm">
                <Link to="/vehicles">Manage</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="text-center py-6 sm:py-8 text-muted-foreground">
                <Car className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 opacity-50" />
                <p className="mb-3 sm:mb-4 text-sm sm:text-base">No vehicles added yet</p>
                <Button variant="outline" asChild size="sm" className="h-9">
                  <Link to="/vehicles">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Vehicle
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Favorites */}
        <Card className="mt-4 sm:mt-6">
          <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-6">
            <div>
              <CardTitle className="text-base sm:text-lg">Favorite Spots</CardTitle>
              <CardDescription className="text-xs sm:text-sm">Quick access to your saved parking locations</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="text-xs sm:text-sm">
              <Link to="/favorites">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="text-center py-6 sm:py-8 text-muted-foreground">
              <Heart className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 sm:mb-4 opacity-50" />
              <p className="mb-3 sm:mb-4 text-sm sm:text-base">No favorites yet. Save spots you love for quick access!</p>
              <Button variant="outline" asChild size="sm" className="h-9">
                <Link to="/search">
                  <MapPin className="mr-2 h-4 w-4" />
                  Explore Parking
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default Dashboard;
