import { useEffect, useState } from "react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  Users,
  MapPin,
  Calendar,
  IndianRupee,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  Trash2,
  Building,
  TicketIcon,
  TrendingUp,
  AlertCircle,
  Shield,
} from "lucide-react";

interface ParkingSpace {
  id: string;
  name: string;
  address: string;
  hourly_rate: number;
  status: string;
  total_slots: number;
  available_slots: number;
  owner_id: string;
  created_at: string;
  city_id: string;
}

interface Profile {
  id: string;
  user_id: string;
  full_name: string | null;
  phone: string | null;
  created_at: string;
}

interface UserRole {
  id: string;
  user_id: string;
  role: string;
  created_at: string;
}

interface Booking {
  id: string;
  user_id: string;
  parking_space_id: string;
  start_time: string;
  end_time: string;
  status: string;
  total_amount: number;
  created_at: string;
}

interface City {
  id: string;
  name: string;
  state: string;
  is_active: boolean;
  created_at: string;
}

interface SupportTicket {
  id: string;
  user_id: string | null;
  subject: string;
  description: string;
  status: string | null;
  priority: string | null;
  created_at: string;
}

const AdminDashboard = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  
  // Data states
  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  
  // Dialog states
  const [selectedSpace, setSelectedSpace] = useState<ParkingSpace | null>(null);
  const [showSpaceDialog, setShowSpaceDialog] = useState(false);
  const [showCityDialog, setShowCityDialog] = useState(false);
  const [newCity, setNewCity] = useState({ name: "", state: "" });

  // Stats
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalSpaces: 0,
    pendingSpaces: 0,
    totalBookings: 0,
    totalRevenue: 0,
    openTickets: 0,
  });

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    setLoading(true);
    
    const [
      { data: spacesData },
      { data: profilesData },
      { data: rolesData },
      { data: bookingsData },
      { data: citiesData },
      { data: ticketsData },
    ] = await Promise.all([
      supabase.from("parking_spaces").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
      supabase.from("bookings").select("*").order("created_at", { ascending: false }),
      supabase.from("cities").select("*").order("name"),
      supabase.from("support_tickets").select("*").order("created_at", { ascending: false }),
    ]);

    if (spacesData) setParkingSpaces(spacesData);
    if (profilesData) setProfiles(profilesData);
    if (rolesData) setUserRoles(rolesData);
    if (bookingsData) setBookings(bookingsData);
    if (citiesData) setCities(citiesData);
    if (ticketsData) setTickets(ticketsData);

    // Calculate stats
    setStats({
      totalUsers: profilesData?.length || 0,
      totalSpaces: spacesData?.length || 0,
      pendingSpaces: spacesData?.filter((s) => s.status === "pending").length || 0,
      totalBookings: bookingsData?.length || 0,
      totalRevenue: bookingsData?.reduce((sum, b) => sum + Number(b.total_amount), 0) || 0,
      openTickets: ticketsData?.filter((t) => t.status === "open").length || 0,
    });

    setLoading(false);
  };

  const updateSpaceStatus = async (spaceId: string, status: "approved" | "rejected") => {
    const { error } = await supabase
      .from("parking_spaces")
      .update({ status })
      .eq("id", spaceId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to update space status",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: `Space ${status} successfully`,
      });
      fetchAllData();
      setShowSpaceDialog(false);
    }
  };

  const addCity = async () => {
    if (!newCity.name || !newCity.state) {
      toast({
        title: "Error",
        description: "Please fill all fields",
        variant: "destructive",
      });
      return;
    }

    const { error } = await supabase.from("cities").insert({
      name: newCity.name,
      state: newCity.state,
      is_active: true,
    });

    if (error) {
      toast({
        title: "Error",
        description: "Failed to add city",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "City added successfully",
      });
      setNewCity({ name: "", state: "" });
      setShowCityDialog(false);
      fetchAllData();
    }
  };

  const deleteCity = async (cityId: string) => {
    const { error } = await supabase.from("cities").delete().eq("id", cityId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete city. It may have associated parking spaces.",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "City deleted successfully",
      });
      fetchAllData();
    }
  };

  const updateTicketStatus = async (ticketId: string, status: string) => {
    const { error } = await supabase
      .from("support_tickets")
      .update({ status })
      .eq("id", ticketId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to update ticket status",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Success",
        description: "Ticket updated successfully",
      });
      fetchAllData();
    }
  };

  const getUserRole = (userId: string) => {
    const role = userRoles.find((r) => r.user_id === userId);
    return role?.role || "driver";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return <Badge className="bg-success text-success-foreground">Approved</Badge>;
      case "pending":
        return <Badge variant="secondary">Pending</Badge>;
      case "rejected":
        return <Badge variant="destructive">Rejected</Badge>;
      case "confirmed":
        return <Badge className="bg-success text-success-foreground">Confirmed</Badge>;
      case "active":
        return <Badge className="bg-primary text-primary-foreground">Active</Badge>;
      case "completed":
        return <Badge variant="outline">Completed</Badge>;
      case "cancelled":
        return <Badge variant="destructive">Cancelled</Badge>;
      case "open":
        return <Badge variant="secondary">Open</Badge>;
      case "closed":
        return <Badge variant="outline">Closed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const statCards = [
    { title: "Total Users", value: stats.totalUsers, icon: Users, color: "text-primary" },
    { title: "Parking Spaces", value: stats.totalSpaces, icon: MapPin, color: "text-accent" },
    { title: "Pending Approvals", value: stats.pendingSpaces, icon: Clock, color: "text-warning" },
    { title: "Total Bookings", value: stats.totalBookings, icon: Calendar, color: "text-success" },
    { title: "Total Revenue", value: `₹${stats.totalRevenue.toLocaleString()}`, icon: IndianRupee, color: "text-primary" },
    { title: "Open Tickets", value: stats.openTickets, icon: TicketIcon, color: "text-destructive" },
  ];

  if (loading) {
    return (
      <MainLayout>
        <div className="container py-8">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <div className="h-12 w-12 bg-primary/10 rounded-lg flex items-center justify-center">
            <Shield className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Admin Dashboard</h1>
            <p className="text-muted-foreground">Manage users, spaces, bookings, and more</p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
          {statCards.map((stat) => (
            <Card key={stat.title}>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className={`h-10 w-10 rounded-lg bg-muted flex items-center justify-center ${stat.color}`}>
                    <stat.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{stat.title}</p>
                    <p className="text-xl font-bold">{stat.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-5 w-full max-w-2xl mb-6">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="spaces">Spaces</TabsTrigger>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="bookings">Bookings</TabsTrigger>
            <TabsTrigger value="cities">Cities</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Pending Approvals */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertCircle className="h-5 w-5 text-warning" />
                    Pending Space Approvals
                  </CardTitle>
                  <CardDescription>Review and approve parking space listings</CardDescription>
                </CardHeader>
                <CardContent>
                  {parkingSpaces.filter((s) => s.status === "pending").length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">No pending approvals</p>
                  ) : (
                    <div className="space-y-3">
                      {parkingSpaces
                        .filter((s) => s.status === "pending")
                        .slice(0, 5)
                        .map((space) => (
                          <div key={space.id} className="flex items-center justify-between p-3 border rounded-lg">
                            <div>
                              <p className="font-medium">{space.name}</p>
                              <p className="text-sm text-muted-foreground">{space.address}</p>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedSpace(space);
                                  setShowSpaceDialog(true);
                                }}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => updateSpaceStatus(space.id, "approved")}
                              >
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => updateSpaceStatus(space.id, "rejected")}
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Open Support Tickets */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TicketIcon className="h-5 w-5 text-destructive" />
                    Support Tickets
                  </CardTitle>
                  <CardDescription>User issues and inquiries</CardDescription>
                </CardHeader>
                <CardContent>
                  {tickets.filter((t) => t.status === "open").length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">No open tickets</p>
                  ) : (
                    <div className="space-y-3">
                      {tickets
                        .filter((t) => t.status === "open")
                        .slice(0, 5)
                        .map((ticket) => (
                          <div key={ticket.id} className="flex items-center justify-between p-3 border rounded-lg">
                            <div className="flex-1">
                              <p className="font-medium">{ticket.subject}</p>
                              <p className="text-sm text-muted-foreground line-clamp-1">
                                {ticket.description}
                              </p>
                            </div>
                            <div className="flex gap-2 ml-4">
                              <Badge variant={ticket.priority === "high" ? "destructive" : "secondary"}>
                                {ticket.priority}
                              </Badge>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateTicketStatus(ticket.id, "closed")}
                              >
                                Close
                              </Button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Spaces Tab */}
          <TabsContent value="spaces">
            <Card>
              <CardHeader>
                <CardTitle>All Parking Spaces</CardTitle>
                <CardDescription>Manage all parking space listings</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Address</TableHead>
                      <TableHead>Rate/hr</TableHead>
                      <TableHead>Slots</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parkingSpaces.map((space) => (
                      <TableRow key={space.id}>
                        <TableCell className="font-medium">{space.name}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{space.address}</TableCell>
                        <TableCell>₹{space.hourly_rate}</TableCell>
                        <TableCell>{space.available_slots}/{space.total_slots}</TableCell>
                        <TableCell>{getStatusBadge(space.status)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedSpace(space);
                                setShowSpaceDialog(true);
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {space.status === "pending" && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => updateSpaceStatus(space.id, "approved")}
                                >
                                  <CheckCircle className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => updateSpaceStatus(space.id, "rejected")}
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle>All Users</CardTitle>
                <CardDescription>Manage registered users</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Joined</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {profiles.map((profile) => (
                      <TableRow key={profile.id}>
                        <TableCell className="font-medium">{profile.full_name || "N/A"}</TableCell>
                        <TableCell>{profile.phone || "N/A"}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {getUserRole(profile.user_id)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {new Date(profile.created_at).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Bookings Tab */}
          <TabsContent value="bookings">
            <Card>
              <CardHeader>
                <CardTitle>All Bookings</CardTitle>
                <CardDescription>View all parking bookings</CardDescription>
              </CardHeader>
              <CardContent>
                {bookings.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No bookings yet</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Booking ID</TableHead>
                        <TableHead>Start Time</TableHead>
                        <TableHead>End Time</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bookings.map((booking) => (
                        <TableRow key={booking.id}>
                          <TableCell className="font-mono text-sm">
                            {booking.id.slice(0, 8)}...
                          </TableCell>
                          <TableCell>
                            {new Date(booking.start_time).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            {new Date(booking.end_time).toLocaleString()}
                          </TableCell>
                          <TableCell>₹{booking.total_amount}</TableCell>
                          <TableCell>{getStatusBadge(booking.status)}</TableCell>
                          <TableCell>
                            {new Date(booking.created_at).toLocaleDateString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Cities Tab */}
          <TabsContent value="cities">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Cities & Areas</CardTitle>
                  <CardDescription>Manage available cities</CardDescription>
                </div>
                <Button onClick={() => setShowCityDialog(true)}>
                  Add City
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>City Name</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cities.map((city) => (
                      <TableRow key={city.id}>
                        <TableCell className="font-medium">{city.name}</TableCell>
                        <TableCell>{city.state}</TableCell>
                        <TableCell>
                          <Badge variant={city.is_active ? "default" : "secondary"}>
                            {city.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {new Date(city.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => deleteCity(city.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Space Details Dialog */}
        <Dialog open={showSpaceDialog} onOpenChange={setShowSpaceDialog}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Parking Space Details</DialogTitle>
              <DialogDescription>Review space information</DialogDescription>
            </DialogHeader>
            {selectedSpace && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Name</Label>
                    <p className="font-medium">{selectedSpace.name}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Hourly Rate</Label>
                    <p className="font-medium">₹{selectedSpace.hourly_rate}</p>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-muted-foreground">Address</Label>
                    <p className="font-medium">{selectedSpace.address}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Total Slots</Label>
                    <p className="font-medium">{selectedSpace.total_slots}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Status</Label>
                    <div className="mt-1">{getStatusBadge(selectedSpace.status)}</div>
                  </div>
                </div>
              </div>
            )}
            <DialogFooter>
              {selectedSpace?.status === "pending" && (
                <>
                  <Button
                    variant="destructive"
                    onClick={() => updateSpaceStatus(selectedSpace.id, "rejected")}
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    onClick={() => updateSpaceStatus(selectedSpace.id, "approved")}
                  >
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Approve
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add City Dialog */}
        <Dialog open={showCityDialog} onOpenChange={setShowCityDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New City</DialogTitle>
              <DialogDescription>Add a new city to the platform</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="cityName">City Name</Label>
                <Input
                  id="cityName"
                  value={newCity.name}
                  onChange={(e) => setNewCity({ ...newCity, name: e.target.value })}
                  placeholder="e.g., Mumbai"
                />
              </div>
              <div>
                <Label htmlFor="stateName">State</Label>
                <Input
                  id="stateName"
                  value={newCity.state}
                  onChange={(e) => setNewCity({ ...newCity, state: e.target.value })}
                  placeholder="e.g., Maharashtra"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCityDialog(false)}>
                Cancel
              </Button>
              <Button onClick={addCity}>Add City</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
};

export default AdminDashboard;
