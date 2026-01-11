import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  Plus,
  MapPin,
  IndianRupee,
  Calendar,
  TrendingUp,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle
} from "lucide-react";

interface ParkingSpace {
  id: string;
  name: string;
  address: string;
  hourly_rate: number;
  status: string;
  available_slots: number;
  total_slots: number;
}

interface DashboardStats {
  totalSpaces: number;
  activeSpaces: number;
  totalBookings: number;
  totalEarnings: number;
}

const OwnerDashboard = () => {
  const { user } = useAuth();
  const [spaces, setSpaces] = useState<ParkingSpace[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalSpaces: 0,
    activeSpaces: 0,
    totalBookings: 0,
    totalEarnings: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    setLoading(true);

    // Fetch parking spaces
    const { data: spacesData } = await supabase
      .from("parking_spaces")
      .select("*")
      .eq("owner_id", user?.id)
      .order("created_at", { ascending: false });

    if (spacesData) {
      setSpaces(spacesData);
      setStats({
        totalSpaces: spacesData.length,
        activeSpaces: spacesData.filter((s) => s.status === "approved").length,
        totalBookings: 0, // Would fetch from bookings
        totalEarnings: 0, // Would calculate from transactions
      });
    }

    setLoading(false);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-success text-success-foreground">Approved</Badge>;
      case "pending":
        return <Badge variant="secondary">Pending Review</Badge>;
      case "rejected":
        return <Badge variant="destructive">Rejected</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const statCards = [
    {
      title: "Total Spaces",
      value: stats.totalSpaces,
      icon: MapPin,
      color: "text-primary",
    },
    {
      title: "Active Spaces",
      value: stats.activeSpaces,
      icon: CheckCircle,
      color: "text-success",
    },
    {
      title: "Total Bookings",
      value: stats.totalBookings,
      icon: Calendar,
      color: "text-accent",
    },
    {
      title: "Total Earnings",
      value: `₹${stats.totalEarnings}`,
      icon: IndianRupee,
      color: "text-primary",
    },
  ];

  return (
    <MainLayout>
      <div className="container py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2">Owner Dashboard</h1>
            <p className="text-muted-foreground">
              Manage your parking spaces and track earnings
            </p>
          </div>
          <Button asChild>
            <Link to="/owner/spaces/new">
              <Plus className="mr-2 h-4 w-4" />
              Add New Space
            </Link>
          </Button>
        </div>

        {/* Stats Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {statCards.map((stat) => (
            <Card key={stat.title}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">{stat.title}</p>
                    <p className="text-2xl font-bold">{stat.value}</p>
                  </div>
                  <div className={`h-10 w-10 rounded-lg bg-muted flex items-center justify-center ${stat.color}`}>
                    <stat.icon className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Parking Spaces */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Parking Spaces</CardTitle>
              <CardDescription>Manage your listed parking spaces</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/owner/spaces">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12">
                <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-muted-foreground">Loading spaces...</p>
              </div>
            ) : spaces.length === 0 ? (
              <div className="text-center py-12">
                <MapPin className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                <h3 className="font-semibold mb-2">No Parking Spaces Yet</h3>
                <p className="text-muted-foreground text-sm mb-4">
                  Start earning by listing your first parking space
                </p>
                <Button asChild>
                  <Link to="/owner/spaces/new">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Your First Space
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {spaces.slice(0, 5).map((space) => (
                  <div
                    key={space.id}
                    className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-12 w-12 bg-muted rounded-lg flex items-center justify-center">
                        <MapPin className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <div>
                        <h4 className="font-semibold">{space.name}</h4>
                        <p className="text-sm text-muted-foreground">{space.address}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="font-medium">₹{space.hourly_rate}/hr</p>
                        <p className="text-sm text-muted-foreground">
                          {space.available_slots}/{space.total_slots} slots
                        </p>
                      </div>
                      {getStatusBadge(space.status)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default OwnerDashboard;
