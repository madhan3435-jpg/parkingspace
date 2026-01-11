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
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">
            Welcome back, {user?.user_metadata?.full_name?.split(" ")[0] || "Driver"}!
          </h1>
          <p className="text-muted-foreground">
            Find and book your perfect parking spot today.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {quickActions.map((action) => (
            <Link key={action.title} to={action.link}>
              <Card className="h-full hover:shadow-card transition-shadow cursor-pointer group">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                      <action.icon className="h-5 w-5 text-primary" />
                    </div>
                    <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                  <h3 className="font-semibold mb-1">{action.title}</h3>
                  <p className="text-sm text-muted-foreground">{action.description}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Active Bookings Section */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Active Bookings</CardTitle>
                <CardDescription>Your ongoing parking sessions</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/bookings">View All</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="mb-4">No active bookings</p>
                <Button asChild>
                  <Link to="/search">
                    <Search className="mr-2 h-4 w-4" />
                    Find Parking
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">My Vehicles</CardTitle>
                <CardDescription>Quick booking with saved vehicles</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/vehicles">Manage</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                <Car className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="mb-4">No vehicles added yet</p>
                <Button variant="outline" asChild>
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
        <Card className="mt-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">Favorite Spots</CardTitle>
              <CardDescription>Quick access to your saved parking locations</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/favorites">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8 text-muted-foreground">
              <Heart className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="mb-4">No favorites yet. Save spots you love for quick access!</p>
              <Button variant="outline" asChild>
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
