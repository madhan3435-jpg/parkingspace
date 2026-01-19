import { useEffect, useState } from "react";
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
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import SimpleMap from "@/components/SimpleMap";
import { LocationPickerMap } from "@/components/LocationPickerMap";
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
  TicketIcon,
  AlertCircle,
  Shield,
  Globe,
  Activity,
  UserCheck,
  LogIn,
  FileText,
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";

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
  latitude: number;
  longitude: number;
  parking_type: string | null;
}

interface Profile {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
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

interface PageVisit {
  id: string;
  page_path: string;
  user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  referrer: string | null;
}

interface UserActivity {
  id: string;
  user_id: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  created_at: string;
}

const AdminDashboard = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("analytics");
  
  // Data states
  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [pageVisits, setPageVisits] = useState<PageVisit[]>([]);
  const [userActivity, setUserActivity] = useState<UserActivity[]>([]);
  
  // Dialog states
  const [selectedSpace, setSelectedSpace] = useState<ParkingSpace | null>(null);
  const [showSpaceDialog, setShowSpaceDialog] = useState(false);
  const [showCityDialog, setShowCityDialog] = useState(false);
  const [newCity, setNewCity] = useState({ name: "", state: "" });
  const [editLocation, setEditLocation] = useState<{ lat: number; lng: number; address: string } | null>(null);
  const [savingLocation, setSavingLocation] = useState(false);

  // Stats
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalSpaces: 0,
    pendingSpaces: 0,
    totalBookings: 0,
    totalRevenue: 0,
    openTickets: 0,
    totalPageVisits: 0,
    uniqueVisitors: 0,
    loggedInUsers: 0,
    ownersCount: 0,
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
      { data: pageVisitsData },
      { data: activityData },
    ] = await Promise.all([
      supabase.from("parking_spaces").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
      supabase.from("bookings").select("*").order("created_at", { ascending: false }),
      supabase.from("cities").select("*").order("name"),
      supabase.from("support_tickets").select("*").order("created_at", { ascending: false }),
      supabase.from("page_visits").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("user_activity_log").select("*").order("created_at", { ascending: false }).limit(500),
    ]);

    if (spacesData) setParkingSpaces(spacesData);
    if (profilesData) setProfiles(profilesData);
    if (rolesData) setUserRoles(rolesData);
    if (bookingsData) setBookings(bookingsData);
    if (citiesData) setCities(citiesData);
    if (ticketsData) setTickets(ticketsData);
    if (pageVisitsData) setPageVisits(pageVisitsData);
    if (activityData) setUserActivity(activityData);

    // Calculate stats
    const uniqueIps = new Set(pageVisitsData?.map(v => v.ip_address).filter(Boolean));
    const loggedInVisits = new Set(pageVisitsData?.filter(v => v.user_id).map(v => v.user_id));
    const ownerRoles = rolesData?.filter(r => r.role === 'owner') || [];

    setStats({
      totalUsers: profilesData?.length || 0,
      totalSpaces: spacesData?.length || 0,
      pendingSpaces: spacesData?.filter((s) => s.status === "pending").length || 0,
      totalBookings: bookingsData?.length || 0,
      totalRevenue: bookingsData?.reduce((sum, b) => sum + Number(b.total_amount), 0) || 0,
      openTickets: ticketsData?.filter((t) => t.status === "open").length || 0,
      totalPageVisits: pageVisitsData?.length || 0,
      uniqueVisitors: uniqueIps.size,
      loggedInUsers: loggedInVisits.size,
      ownersCount: ownerRoles.length,
    });

    setLoading(false);
  };

  const updateSpaceStatus = async (spaceId: string, status: "approved" | "rejected") => {
    const { error } = await supabase
      .from("parking_spaces")
      .update({ status })
      .eq("id", spaceId);

    if (error) {
      toast({ title: "Error", description: "Failed to update space status", variant: "destructive" });
    } else {
      toast({ title: "Success", description: `Space ${status} successfully` });
      fetchAllData();
      setShowSpaceDialog(false);
    }
  };

  const addCity = async () => {
    if (!newCity.name || !newCity.state) {
      toast({ title: "Error", description: "Please fill all fields", variant: "destructive" });
      return;
    }

    const { error } = await supabase.from("cities").insert({
      name: newCity.name,
      state: newCity.state,
      is_active: true,
    });

    if (error) {
      toast({ title: "Error", description: "Failed to add city", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "City added successfully" });
      setNewCity({ name: "", state: "" });
      setShowCityDialog(false);
      fetchAllData();
    }
  };

  const deleteCity = async (cityId: string) => {
    const { error } = await supabase.from("cities").delete().eq("id", cityId);

    if (error) {
      toast({ title: "Error", description: "Failed to delete city. It may have associated parking spaces.", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "City deleted successfully" });
      fetchAllData();
    }
  };

  const updateTicketStatus = async (ticketId: string, status: string) => {
    const { error } = await supabase
      .from("support_tickets")
      .update({ status })
      .eq("id", ticketId);

    if (error) {
      toast({ title: "Error", description: "Failed to update ticket status", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "Ticket updated successfully" });
      fetchAllData();
    }
  };

  const handleLocationSelect = (lat: number, lng: number, address: string) => {
    setEditLocation({ lat, lng, address });
  };

  const saveSpaceLocation = async () => {
    if (!selectedSpace || !editLocation) return;
    
    setSavingLocation(true);
    const { error } = await supabase
      .from("parking_spaces")
      .update({
        latitude: editLocation.lat,
        longitude: editLocation.lng,
        address: editLocation.address || selectedSpace.address,
      })
      .eq("id", selectedSpace.id);

    if (error) {
      toast({ title: "Error", description: "Failed to update location", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "Location updated successfully" });
      setShowSpaceDialog(false);
      setEditLocation(null);
      fetchAllData();
    }
    setSavingLocation(false);
  };

  const getUserRole = (userId: string) => {
    const role = userRoles.find((r) => r.user_id === userId);
    return role?.role || "driver";
  };

  const getUserName = (userId: string | null) => {
    if (!userId) return "Anonymous";
    const profile = profiles.find(p => p.user_id === userId);
    return profile?.full_name || profile?.email || "Unknown User";
  };

  const getOwnerName = (ownerId: string) => {
    const profile = profiles.find(p => p.user_id === ownerId);
    return profile?.full_name || profile?.email || "Unknown Owner";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved": return <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">Approved</Badge>;
      case "pending": return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20">Pending</Badge>;
      case "rejected": return <Badge className="bg-red-500/10 text-red-500 border-red-500/20">Rejected</Badge>;
      case "confirmed": return <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">Confirmed</Badge>;
      case "active": return <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20">Active</Badge>;
      case "completed": return <Badge variant="outline">Completed</Badge>;
      case "cancelled": return <Badge className="bg-red-500/10 text-red-500 border-red-500/20">Cancelled</Badge>;
      case "open": return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20">Open</Badge>;
      case "closed": return <Badge variant="outline">Closed</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  // Prepare chart data
  const getVisitsByDay = () => {
    const last7Days: { [key: string]: number } = {};
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const key = date.toLocaleDateString('en-US', { weekday: 'short' });
      last7Days[key] = 0;
    }
    
    pageVisits.forEach(visit => {
      const date = new Date(visit.created_at);
      const key = date.toLocaleDateString('en-US', { weekday: 'short' });
      if (last7Days[key] !== undefined) {
        last7Days[key]++;
      }
    });
    
    return Object.entries(last7Days).map(([day, visits]) => ({ day, visits }));
  };

  const getSpacesByType = () => {
    const types: { [key: string]: number } = { paid: 0, free: 0, government: 0, mall: 0 };
    parkingSpaces.forEach(space => {
      const type = space.parking_type || 'paid';
      if (types[type] !== undefined) types[type]++;
    });
    return Object.entries(types).map(([type, count]) => ({ type: type.charAt(0).toUpperCase() + type.slice(1), count }));
  };

  const mapLocations = parkingSpaces.map(space => ({
    id: space.id,
    name: space.name,
    latitude: Number(space.latitude),
    longitude: Number(space.longitude),
  }));

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="h-8 w-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Admin Header */}
      <div className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 bg-emerald-500/10 rounded-lg flex items-center justify-center">
              <Shield className="h-5 w-5 text-emerald-500" />
            </div>
            <div>
              <h1 className="font-bold text-lg">Admin Control Center</h1>
              <p className="text-xs text-slate-400">Full system access</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
              <Shield className="h-3 w-3 mr-1" />
              Administrator
            </Badge>
            <span className="text-sm text-slate-400">{user?.email}</span>
          </div>
        </div>
      </div>

      <div className="container py-6">
        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 mb-6">
          {[
            { label: "Page Views", value: stats.totalPageVisits, icon: Globe, color: "text-blue-400" },
            { label: "Unique Visitors", value: stats.uniqueVisitors, icon: Users, color: "text-purple-400" },
            { label: "Logged In Users", value: stats.loggedInUsers, icon: UserCheck, color: "text-emerald-400" },
            { label: "Parking Owners", value: stats.ownersCount, icon: MapPin, color: "text-amber-400" },
            { label: "Total Revenue", value: `₹${stats.totalRevenue.toLocaleString()}`, icon: IndianRupee, color: "text-emerald-400" },
          ].map((stat) => (
            <Card key={stat.label} className="bg-slate-900/50 border-slate-800">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className={`h-10 w-10 rounded-lg bg-slate-800 flex items-center justify-center ${stat.color}`}>
                    <stat.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">{stat.label}</p>
                    <p className="text-xl font-bold">{stat.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Main Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-slate-900 border border-slate-800 mb-6">
            <TabsTrigger value="analytics" className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400">
              <Activity className="h-4 w-4 mr-2" />
              Analytics
            </TabsTrigger>
            <TabsTrigger value="spaces" className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400">
              <MapPin className="h-4 w-4 mr-2" />
              Spaces
            </TabsTrigger>
            <TabsTrigger value="users" className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400">
              <Users className="h-4 w-4 mr-2" />
              Users
            </TabsTrigger>
            <TabsTrigger value="bookings" className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400">
              <Calendar className="h-4 w-4 mr-2" />
              Bookings
            </TabsTrigger>
            <TabsTrigger value="locations" className="data-[state=active]:bg-emerald-500/10 data-[state=active]:text-emerald-400">
              <Globe className="h-4 w-4 mr-2" />
              Map View
            </TabsTrigger>
          </TabsList>

          {/* Analytics Tab */}
          <TabsContent value="analytics" className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Visits Chart */}
              <Card className="bg-slate-900/50 border-slate-800">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-100">
                    <Globe className="h-5 w-5 text-blue-400" />
                    Page Visits (Last 7 Days)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={getVisitsByDay()}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                          labelStyle={{ color: '#f1f5f9' }}
                        />
                        <Area type="monotone" dataKey="visits" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Spaces by Type */}
              <Card className="bg-slate-900/50 border-slate-800">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-100">
                    <MapPin className="h-5 w-5 text-amber-400" />
                    Parking Spaces by Type
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getSpacesByType()}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="type" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                          labelStyle={{ color: '#f1f5f9' }}
                        />
                        <Bar dataKey="count" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Recent Activity */}
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Recent Page Visits */}
              <Card className="bg-slate-900/50 border-slate-800">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-100">
                    <Eye className="h-5 w-5 text-purple-400" />
                    Recent Page Visits
                  </CardTitle>
                  <CardDescription className="text-slate-400">Who viewed the website</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-80 overflow-auto">
                    {pageVisits.slice(0, 10).map((visit) => (
                      <div key={visit.id} className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className={`h-8 w-8 rounded-full flex items-center justify-center ${visit.user_id ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-700 text-slate-400'}`}>
                            {visit.user_id ? <UserCheck className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                          </div>
                          <div>
                            <p className="font-medium text-sm text-slate-200">{getUserName(visit.user_id)}</p>
                            <p className="text-xs text-slate-400">{visit.page_path}</p>
                          </div>
                        </div>
                        <span className="text-xs text-slate-500">
                          {new Date(visit.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Recent User Activity */}
              <Card className="bg-slate-900/50 border-slate-800">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-100">
                    <Activity className="h-5 w-5 text-emerald-400" />
                    Recent User Activity
                  </CardTitle>
                  <CardDescription className="text-slate-400">Logins, signups, and actions</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-80 overflow-auto">
                    {userActivity.slice(0, 10).map((activity) => (
                      <div key={activity.id} className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center">
                            <LogIn className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-medium text-sm text-slate-200">{getUserName(activity.user_id)}</p>
                            <p className="text-xs text-slate-400">{activity.action}</p>
                          </div>
                        </div>
                        <span className="text-xs text-slate-500">
                          {new Date(activity.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                    {userActivity.length === 0 && (
                      <p className="text-slate-500 text-center py-8">No activity recorded yet</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Spaces Tab */}
          <TabsContent value="spaces">
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-slate-100">All Parking Spaces</CardTitle>
                  <CardDescription className="text-slate-400">Manage and approve parking listings</CardDescription>
                </div>
                <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">
                  {stats.pendingSpaces} pending
                </Badge>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800">
                      <TableHead className="text-slate-400">Name</TableHead>
                      <TableHead className="text-slate-400">Owner</TableHead>
                      <TableHead className="text-slate-400">Type</TableHead>
                      <TableHead className="text-slate-400">Rate/hr</TableHead>
                      <TableHead className="text-slate-400">Status</TableHead>
                      <TableHead className="text-slate-400">Created</TableHead>
                      <TableHead className="text-slate-400">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parkingSpaces.map((space) => (
                      <TableRow key={space.id} className="border-slate-800 hover:bg-slate-800/50">
                        <TableCell className="font-medium text-slate-200">{space.name}</TableCell>
                        <TableCell className="text-slate-300">{getOwnerName(space.owner_id)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize text-slate-300">
                            {space.parking_type || 'paid'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-slate-300">₹{space.hourly_rate}</TableCell>
                        <TableCell>{getStatusBadge(space.status)}</TableCell>
                        <TableCell className="text-slate-400">
                          {new Date(space.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" className="border-slate-700" onClick={() => { setSelectedSpace(space); setShowSpaceDialog(true); }}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            {space.status === "pending" && (
                              <>
                                <Button size="sm" className="bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20" onClick={() => updateSpaceStatus(space.id, "approved")}>
                                  <CheckCircle className="h-4 w-4" />
                                </Button>
                                <Button size="sm" className="bg-red-500/10 text-red-400 hover:bg-red-500/20" onClick={() => updateSpaceStatus(space.id, "rejected")}>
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
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-slate-100">All Users</CardTitle>
                <CardDescription className="text-slate-400">Registered users and their roles</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800">
                      <TableHead className="text-slate-400">Name</TableHead>
                      <TableHead className="text-slate-400">Email</TableHead>
                      <TableHead className="text-slate-400">Phone</TableHead>
                      <TableHead className="text-slate-400">Role</TableHead>
                      <TableHead className="text-slate-400">Joined</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {profiles.map((profile) => (
                      <TableRow key={profile.id} className="border-slate-800 hover:bg-slate-800/50">
                        <TableCell className="font-medium text-slate-200">{profile.full_name || "N/A"}</TableCell>
                        <TableCell className="text-slate-300">{profile.email || "N/A"}</TableCell>
                        <TableCell className="text-slate-300">{profile.phone || "N/A"}</TableCell>
                        <TableCell>
                          <Badge 
                            className={`capitalize ${
                              getUserRole(profile.user_id) === 'admin' 
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                                : getUserRole(profile.user_id) === 'owner'
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                            }`}
                          >
                            {getUserRole(profile.user_id)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-slate-400">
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
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-slate-100">All Bookings</CardTitle>
                <CardDescription className="text-slate-400">View all parking bookings</CardDescription>
              </CardHeader>
              <CardContent>
                {bookings.length === 0 ? (
                  <p className="text-slate-500 text-center py-8">No bookings yet</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-800">
                        <TableHead className="text-slate-400">Booking ID</TableHead>
                        <TableHead className="text-slate-400">User</TableHead>
                        <TableHead className="text-slate-400">Start Time</TableHead>
                        <TableHead className="text-slate-400">End Time</TableHead>
                        <TableHead className="text-slate-400">Amount</TableHead>
                        <TableHead className="text-slate-400">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bookings.map((booking) => (
                        <TableRow key={booking.id} className="border-slate-800 hover:bg-slate-800/50">
                          <TableCell className="font-mono text-sm text-slate-300">
                            {booking.id.slice(0, 8)}...
                          </TableCell>
                          <TableCell className="text-slate-300">{getUserName(booking.user_id)}</TableCell>
                          <TableCell className="text-slate-300">
                            {new Date(booking.start_time).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-slate-300">
                            {new Date(booking.end_time).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-slate-300">₹{booking.total_amount}</TableCell>
                          <TableCell>{getStatusBadge(booking.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Map View Tab */}
          <TabsContent value="locations">
            <Card className="bg-slate-900/50 border-slate-800">
              <CardHeader>
                <CardTitle className="text-slate-100 flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-emerald-400" />
                  All Parking Locations
                </CardTitle>
                <CardDescription className="text-slate-400">
                  {parkingSpaces.length} locations registered by owners
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SimpleMap locations={mapLocations} height="500px" />
                
                {/* Location List */}
                <div className="mt-6">
                  <h4 className="font-semibold mb-4 text-slate-200">Locations Added by Owners</h4>
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {parkingSpaces.slice(0, 9).map((space) => (
                      <div key={space.id} className="p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                        <div className="flex items-start justify-between mb-2">
                          <h5 className="font-medium text-slate-200">{space.name}</h5>
                          {getStatusBadge(space.status)}
                        </div>
                        <p className="text-sm text-slate-400 mb-2">{space.address}</p>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500">By: {getOwnerName(space.owner_id)}</span>
                          <span className="text-emerald-400">₹{space.hourly_rate}/hr</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Space Details Dialog */}
        <Dialog open={showSpaceDialog} onOpenChange={(open) => {
          setShowSpaceDialog(open);
          if (!open) setEditLocation(null);
        }}>
          <DialogContent className="bg-slate-900 border-slate-800 max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-slate-100">Parking Space Details</DialogTitle>
              <DialogDescription className="text-slate-400">Review and edit space information</DialogDescription>
            </DialogHeader>
            {selectedSpace && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-slate-400">Name</Label>
                    <p className="font-medium text-slate-200">{selectedSpace.name}</p>
                  </div>
                  <div>
                    <Label className="text-slate-400">Owner</Label>
                    <p className="font-medium text-slate-200">{getOwnerName(selectedSpace.owner_id)}</p>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-slate-400">Address</Label>
                    <p className="font-medium text-slate-200">{editLocation?.address || selectedSpace.address}</p>
                  </div>
                  <div>
                    <Label className="text-slate-400">Hourly Rate</Label>
                    <p className="font-medium text-slate-200">₹{selectedSpace.hourly_rate}</p>
                  </div>
                  <div>
                    <Label className="text-slate-400">Total Slots</Label>
                    <p className="font-medium text-slate-200">{selectedSpace.total_slots}</p>
                  </div>
                  <div>
                    <Label className="text-slate-400">Type</Label>
                    <p className="font-medium text-slate-200 capitalize">{selectedSpace.parking_type || 'Paid'}</p>
                  </div>
                  <div>
                    <Label className="text-slate-400">Status</Label>
                    <div className="mt-1">{getStatusBadge(selectedSpace.status)}</div>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-slate-400">Coordinates</Label>
                    <p className="font-medium text-slate-200">
                      {selectedSpace.latitude === 0 && selectedSpace.longitude === 0 ? (
                        <span className="text-amber-400">⚠️ No location set - select on map below</span>
                      ) : (
                        `${selectedSpace.latitude.toFixed(6)}, ${selectedSpace.longitude.toFixed(6)}`
                      )}
                    </p>
                  </div>
                </div>

                {/* Location Picker */}
                <div className="space-y-2 pt-4 border-t border-slate-800">
                  <Label className="text-slate-300">Update Location</Label>
                  <p className="text-xs text-slate-500 mb-2">Click on the map to set the correct parking location</p>
                  <LocationPickerMap
                    onLocationSelect={handleLocationSelect}
                    initialLat={selectedSpace.latitude !== 0 ? selectedSpace.latitude : undefined}
                    initialLng={selectedSpace.longitude !== 0 ? selectedSpace.longitude : undefined}
                  />
                  {editLocation && (
                    <div className="flex items-center justify-between p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                      <div>
                        <p className="text-sm text-emerald-400">New location selected</p>
                        <p className="text-xs text-slate-400">{editLocation.address || `${editLocation.lat.toFixed(6)}, ${editLocation.lng.toFixed(6)}`}</p>
                      </div>
                      <Button 
                        size="sm" 
                        className="bg-emerald-500 hover:bg-emerald-600"
                        onClick={saveSpaceLocation}
                        disabled={savingLocation}
                      >
                        {savingLocation ? "Saving..." : "Save Location"}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
            <DialogFooter>
              {selectedSpace?.status === "pending" && (
                <>
                  <Button className="bg-red-500/10 text-red-400 hover:bg-red-500/20" onClick={() => updateSpaceStatus(selectedSpace.id, "rejected")}>
                    <XCircle className="mr-2 h-4 w-4" />
                    Reject
                  </Button>
                  <Button className="bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20" onClick={() => updateSpaceStatus(selectedSpace.id, "approved")}>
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
          <DialogContent className="bg-slate-900 border-slate-800">
            <DialogHeader>
              <DialogTitle className="text-slate-100">Add New City</DialogTitle>
              <DialogDescription className="text-slate-400">Add a new city to the platform</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="cityName" className="text-slate-400">City Name</Label>
                <Input
                  id="cityName"
                  value={newCity.name}
                  onChange={(e) => setNewCity({ ...newCity, name: e.target.value })}
                  placeholder="e.g., Mumbai"
                  className="bg-slate-800 border-slate-700"
                />
              </div>
              <div>
                <Label htmlFor="stateName" className="text-slate-400">State</Label>
                <Input
                  id="stateName"
                  value={newCity.state}
                  onChange={(e) => setNewCity({ ...newCity, state: e.target.value })}
                  placeholder="e.g., Maharashtra"
                  className="bg-slate-800 border-slate-700"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" className="border-slate-700" onClick={() => setShowCityDialog(false)}>
                Cancel
              </Button>
              <Button className="bg-emerald-500 hover:bg-emerald-600" onClick={addCity}>Add City</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default AdminDashboard;
