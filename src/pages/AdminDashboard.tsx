import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import SimpleMap from "@/components/SimpleMap";
import { LocationPickerMap } from "@/components/LocationPickerMap";
import { Users, MapPin, Calendar, IndianRupee, CheckCircle, XCircle, Clock, Eye, Trash2, TicketIcon, AlertCircle, Shield, Globe, Activity, UserCheck, LogIn, FileText, Plus, Ban, AlertTriangle, MoreHorizontal, Home, MapPinned, Building2, Search } from "lucide-react";
import { rpc } from "@/lib/rpc";
import { VerifiedTick } from "@/components/VerifiedTick";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { FounderSummary } from "@/components/admin/FounderSummary";
import { PlatformSettings } from "@/components/admin/PlatformSettings";
import { PublicPlacesAdmin } from "@/components/admin/PublicPlacesAdmin";
import { EventParkingAdmin } from "@/components/admin/EventParkingAdmin";
import { PrivateSpacesAdmin } from "@/components/admin/PrivateSpacesAdmin";
import { UserDetailsDialog } from "@/components/admin/UserDetailsDialog";
import { SearchDemandAdmin } from "@/components/admin/SearchDemandAdmin";
import { ParkingSpaceCard } from "@/components/ParkingSpaceCard";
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
  is_blocked?: boolean;
  blocked_at?: string;
  blocked_until?: string | null;
  blocked_reason?: string;
  is_verified?: boolean;
  email_verified?: boolean;
  closed_at?: string | null;
  city?: string | null;
  state?: string | null;
}
interface UserWarning {
  id: string;
  user_id: string;
  admin_id: string;
  warning_message: string;
  severity: 'low' | 'medium' | 'high';
  is_read: boolean;
  created_at: string;
}
interface TpsUserId {
  user_id: string;
  tps_id: string;
  registration_month: string;
  registered_at: string;
  full_name: string | null;
  email: string | null;
}
interface UserRole {
  id: string;
  user_id: string;
  role: string;
  created_at: string;
}
interface DeletedUserHistory {
  user_id: string;
  full_name: string;
  deleted_by: string;
  deleted_at: string;
  deletion_reason: string;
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
interface AdminDashboardProps {
  defaultTab?: string;
}

const AdminDashboard = ({ defaultTab = "overview" }: AdminDashboardProps) => {
  const {
    toast
  } = useToast();
  const {
    user,
    isFounder
  } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(defaultTab);
  // Follow the sidebar links (/admin/settings etc.) when the page is already open
  useEffect(() => setActiveTab(defaultTab), [defaultTab]);

  // Data states
  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [tpsUserIds, setTpsUserIds] = useState<TpsUserId[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "driver" | "owner" | "admin">("all");
  const [userCityFilter, setUserCityFilter] = useState("all");
  const [userStateFilter, setUserStateFilter] = useState("all");
  const [userPage, setUserPage] = useState(1);
  const USERS_PER_PAGE = 25;
  useEffect(() => setUserPage(1), [userSearch, userCityFilter, userStateFilter, userRoleFilter]);
  const [showDeletedHistory, setShowDeletedHistory] = useState(false);
  const [showPrivateTpsIds, setShowPrivateTpsIds] = useState(false);
  const [deletedUserHistory, setDeletedUserHistory] = useState<DeletedUserHistory[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [citySearch, setCitySearch] = useState("");
  const [bookingSearch, setBookingSearch] = useState("");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [pageVisits, setPageVisits] = useState<PageVisit[]>([]);
  const [userActivity, setUserActivity] = useState<UserActivity[]>([]);
  const [userWarnings, setUserWarnings] = useState<UserWarning[]>([]);

  // Dialog states
  const [selectedSpace, setSelectedSpace] = useState<ParkingSpace | null>(null);
  const [showSpaceDialog, setShowSpaceDialog] = useState(false);
  const [showCityDialog, setShowCityDialog] = useState(false);
  const [showAddSpaceDialog, setShowAddSpaceDialog] = useState(false);
  const [newCity, setNewCity] = useState({
    name: "",
    state: ""
  });
  const [editLocation, setEditLocation] = useState<{
    lat: number;
    lng: number;
    address: string;
  } | null>(null);
  const [savingLocation, setSavingLocation] = useState(false);
  const [savingSpace, setSavingSpace] = useState(false);

  // User management states
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [showBlockDialog, setShowBlockDialog] = useState(false);
  const [showDeleteUserDialog, setShowDeleteUserDialog] = useState(false);
  const [showAdminRoleDialog, setShowAdminRoleDialog] = useState(false);
  // The person whose details are open (update 29)
  const [detailsUserId, setDetailsUserId] = useState<string | null>(null);
  const detailsProfile = profiles.find(p => p.user_id === detailsUserId);
  const [showWarningDialog, setShowWarningDialog] = useState(false);
  const [showUserWarningsDialog, setShowUserWarningsDialog] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [blockDurationHours, setBlockDurationHours] = useState("168");
  const [warningMessage, setWarningMessage] = useState("");
  const [warningType, setWarningType] = useState<"warning" | "information">("warning");
  const [warningSeverity, setWarningSeverity] = useState<'low' | 'medium' | 'high'>('low');
  const [processingAction, setProcessingAction] = useState(false);
  const [clearingPending, setClearingPending] = useState(false);
  const [newSpace, setNewSpace] = useState({
    name: "",
    address: "",
    description: "",
    city_id: "",
    hourly_rate: 0,
    total_slots: 1,
    parking_type: "paid",
    is_covered: false,
    has_cctv: false,
    has_ev_charging: false,
    owner_phone: "",
    latitude: 0,
    longitude: 0
  });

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
    ownersCount: 0
  });
  useEffect(() => {
    fetchAllData();
  }, []);
  const fetchAllData = async () => {
    setLoading(true);
    const [{
      data: spacesData
    }, {
      data: profilesData
    }, {
      data: rolesData
    }, {
      data: bookingsData
    }, {
      data: citiesData
    }, {
      data: ticketsData
    }, {
      data: pageVisitsData
    }, {
      data: activityData
    }, {
      data: warningsData
    }] = await Promise.all([supabase.from("parking_spaces").select("id, owner_id, name, description, address, city_id, area_id, latitude, longitude, hourly_rate, total_slots, available_slots, amenities, images, status, is_covered, has_cctv, has_ev_charging, operating_hours_start, operating_hours_end, created_at, updated_at, parking_type, min_hourly_rate, max_hourly_rate, car_capacity, bike_capacity, parking_category, is_available, bike_rate, car_rate, heavy_vehicle_rate, heavy_vehicle_capacity").order("created_at", {
      ascending: false
    }), supabase.from("profiles").select("id, user_id, full_name, email, phone, city, state, created_at, updated_at, is_blocked, blocked_at, blocked_until, blocked_reason, closed_at, preferred_role, is_first_login, phone_verified, govt_id_verified, govt_id_type, avatar_url, is_verified, email_verified").order("created_at", {
      ascending: false
    }), supabase.from("user_roles").select("*"), supabase.from("bookings").select("*").order("created_at", {
      ascending: false    }), supabase.from("cities").select("*").order("name"), supabase.from("support_tickets").select("*").order("created_at", {
      ascending: false
    }), supabase.from("page_visits").select("*").order("created_at", {
      ascending: false
    }).limit(500), supabase.from("user_activity_log").select("*").order("created_at", {
      ascending: false
    }).limit(500), supabase.from("user_warnings").select("*").order("created_at", {
      ascending: false
    })]);
    if (spacesData) setParkingSpaces(spacesData);
    if (profilesData) setProfiles(profilesData as unknown as Profile[]);
    if (isFounder) {
      const { data: deletedHistoryData, error: deletedHistoryError } = await rpc("founder_get_deleted_user_history");
      if (!deletedHistoryError && deletedHistoryData) setDeletedUserHistory(deletedHistoryData as DeletedUserHistory[]);
    }
    const { data: tpsIdsData, error: tpsIdsError } = await rpc("get_tps_user_ids");
    if (!tpsIdsError && tpsIdsData) setTpsUserIds(tpsIdsData as TpsUserId[]);
    if (rolesData) setUserRoles(rolesData);
    if (bookingsData) setBookings(bookingsData);
    if (citiesData) setCities(citiesData);
    if (ticketsData) setTickets(ticketsData);
    if (pageVisitsData) setPageVisits(pageVisitsData);
    if (activityData) setUserActivity(activityData);
    if (warningsData) setUserWarnings(warningsData as UserWarning[]);

    // Calculate stats
    const uniqueIps = new Set(pageVisitsData?.map(v => v.ip_address).filter(Boolean));
    const loggedInVisits = new Set(pageVisitsData?.filter(v => v.user_id).map(v => v.user_id));
    const ownerCount = new Set((spacesData ?? []).map(s => s.owner_id).filter(Boolean)).size;
    setStats({
      totalUsers: profilesData?.length || 0,
      totalSpaces: spacesData?.length || 0,
      pendingSpaces: spacesData?.filter(s => s.status === "pending").length || 0,
      totalBookings: bookingsData?.length || 0,
      // Turnover = finished parking only (not requests, cancellations or cars still parked)
      // Monthly passes count once the money is collected (same rule as the Space Provider's earnings)
      totalRevenue: bookingsData?.filter(b => (b as { booking_type?: string }).booking_type === "monthly"
        ? !!(b as { paid_at?: string | null }).paid_at && (b.status === "active" || b.status === "completed")
        : b.status === "completed").reduce((sum, b) => sum + Number(b.total_amount), 0) || 0,
      openTickets: ticketsData?.filter(t => t.status === "open").length || 0,
      totalPageVisits: pageVisitsData?.length || 0,
      uniqueVisitors: uniqueIps.size,
      loggedInUsers: loggedInVisits.size,
      ownersCount: ownerCount
    });
    setLoading(false);
  };
  const updateSpaceStatus = async (spaceId: string, status: "approved" | "rejected") => {
    setProcessingAction(true);
    const { error } = await supabase.from("parking_spaces").update({ status }).eq("id", spaceId);
    setProcessingAction(false);
    if (error) {
      console.error("updateSpaceStatus error:", error);
      toast({ title: "Error", description: "Failed to update space status", variant: "destructive" });
    } else {
      toast({ title: "Success", description: `Space ${status} successfully` });
      fetchAllData();
      setShowSpaceDialog(false);
    }
  };

  const clearAllPendingSpaces = async () => {
    setClearingPending(true);
    const { error } = await supabase
      .from("parking_spaces")
      .update({ status: "rejected" as any })
      .eq("status", "pending");
    setClearingPending(false);
    if (error) {
      console.error("clearAllPending error:", error);
      toast({ title: "Error", description: "Failed to clear pending spaces", variant: "destructive" });
    } else {
      toast({ title: "Success", description: "All pending spaces rejected" });
      fetchAllData();
    }
  };
  const addCity = async () => {
    if (!newCity.name || !newCity.state) {
      toast({
        title: "Error",
        description: "Please fill all fields",
        variant: "destructive"
      });
      return;
    }
    const {
      error
    } = await supabase.from("cities").insert({
      name: newCity.name,
      state: newCity.state,
      is_active: true
    });
    if (error) {
      toast({
        title: "Error",
        description: "Failed to add city",
        variant: "destructive"
      });
    } else {
      toast({
        title: "Success",
        description: "City added successfully"
      });
      setNewCity({
        name: "",
        state: ""
      });
      setShowCityDialog(false);
      fetchAllData();
    }
  };
  const deleteCity = async (cityId: string) => {
    const {
      error
    } = await supabase.from("cities").delete().eq("id", cityId);
    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete city. It may have associated parking spaces.",
        variant: "destructive"
      });
    } else {
      toast({
        title: "Success",
        description: "City deleted successfully"
      });
      fetchAllData();
    }
  };
  const updateTicketStatus = async (ticketId: string, status: string) => {
    const {
      error
    } = await supabase.from("support_tickets").update({
      status
    }).eq("id", ticketId);
    if (error) {
      toast({
        title: "Error",
        description: "Failed to update ticket status",
        variant: "destructive"
      });
    } else {
      toast({
        title: "Success",
        description: "Ticket updated successfully"
      });
      fetchAllData();
    }
  };
  const handleLocationSelect = (lat: number, lng: number, address: string) => {
    setEditLocation({
      lat,
      lng,
      address
    });
  };
  const saveSpaceLocation = async () => {
    if (!selectedSpace || !editLocation) return;
    setSavingLocation(true);
    const {
      error
    } = await supabase.from("parking_spaces").update({
      latitude: editLocation.lat,
      longitude: editLocation.lng,
      address: editLocation.address || selectedSpace.address
    }).eq("id", selectedSpace.id);
    if (error) {
      toast({
        title: "Error",
        description: "Failed to update location",
        variant: "destructive"
      });
    } else {
      toast({
        title: "Success",
        description: "Location updated successfully"
      });
      setShowSpaceDialog(false);
      setEditLocation(null);
      fetchAllData();
    }
    setSavingLocation(false);
  };
  const handleNewSpaceLocationSelect = (lat: number, lng: number, address: string) => {
    setNewSpace(prev => ({
      ...prev,
      latitude: lat,
      longitude: lng,
      address: address || prev.address
    }));
  };
  const resetNewSpaceForm = () => {
    setNewSpace({
      name: "",
      address: "",
      description: "",
      city_id: "",
      hourly_rate: 0,
      total_slots: 1,
      parking_type: "paid",
      is_covered: false,
      has_cctv: false,
      has_ev_charging: false,
      owner_phone: "",
      latitude: 0,
      longitude: 0
    });
  };
  const addParkingSpace = async () => {
    if (!newSpace.name || !newSpace.address || !newSpace.city_id) {
      toast({
        title: "Error",
        description: "Please fill required fields (Name, Address, City)",
        variant: "destructive"
      });
      return;
    }
    if (newSpace.latitude === 0 && newSpace.longitude === 0) {
      toast({
        title: "Error",
        description: "Please select a location on the map",
        variant: "destructive"
      });
      return;
    }
    setSavingSpace(true);
    const {
      error
    } = await supabase.from("parking_spaces").insert({
      name: newSpace.name,
      address: newSpace.address,
      description: newSpace.description || null,
      city_id: newSpace.city_id,
      hourly_rate: newSpace.hourly_rate,
      total_slots: newSpace.total_slots,
      available_slots: newSpace.total_slots,
      parking_type: newSpace.parking_type as any,
      is_covered: newSpace.is_covered,
      has_cctv: newSpace.has_cctv,
      has_ev_charging: newSpace.has_ev_charging,
      owner_phone: newSpace.owner_phone || null,
      latitude: newSpace.latitude,
      longitude: newSpace.longitude,
      owner_id: user?.id,
      status: "approved"
    });
    if (error) {
      console.error("Error adding space:", error);
      toast({
        title: "Error",
        description: "Failed to add parking space",
        variant: "destructive"
      });
    } else {      toast({
        title: "Success",
        description: "Parking space added successfully"
      });
      setShowAddSpaceDialog(false);
      resetNewSpaceForm();
      fetchAllData();
    }
    setSavingSpace(false);
  };
  // A user can have several roles (e.g. driver from sign-up + admin); show the highest
  const getUserRole = (userId: string) => {
    if (isFounder && userId === user?.id) return "founder";
    const roles = userRoles.filter(r => r.user_id === userId).map(r => r.role);
    if (roles.includes("admin")) return "admin";
    // Anyone who has listed a space counts as an owner
    if (roles.includes("owner") || parkingSpaces.some(s => s.owner_id === userId)) return "owner";
    return "driver";
  };
  // Users tab: search by name, email or phone, and filter by role
  const userRoleGroup = (userId: string) => {
    const r = getUserRole(userId);
    return r === "founder" ? "admin" : r;
  };
  const searchedProfiles = profiles.filter(p => !p.closed_at && (() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    const digits = q.replace(/\D/g, "");
    return (p.full_name || "").toLowerCase().includes(q)
      || (p.email || "").toLowerCase().includes(q)
      || (digits.length >= 3 && (p.phone || "").replace(/\D/g, "").includes(digits))
      || (p.city || "").toLowerCase().includes(q)
      || (p.state || "").toLowerCase().includes(q);
  })());
  const filteredProfiles = searchedProfiles.filter(p =>
    (isFounder || userRoleFilter === "all" || userRoleGroup(p.user_id) === userRoleFilter)
    && (!isFounder || userCityFilter === "all" || (p.city || "") === userCityFilter)
    && (!isFounder || userStateFilter === "all" || (p.state || "") === userStateFilter)
  );
  const totalUserPages = Math.max(1, Math.ceil(filteredProfiles.length / USERS_PER_PAGE));
  const safeUserPage = Math.min(userPage, totalUserPages);
  const paginatedProfiles = filteredProfiles.slice((safeUserPage - 1) * USERS_PER_PAGE, safeUserPage * USERS_PER_PAGE);
  const locationSignupStats = Object.values(profiles.filter(p => !p.closed_at && p.city?.trim() && p.state?.trim()).reduce((acc, p) => {
    const key = `${p.city!.trim()}|||${p.state!.trim()}`;
    acc[key] = acc[key] || { city: p.city!.trim(), state: p.state!.trim(), count: 0 };
    acc[key].count++;
    return acc;
  }, {} as Record<string, { city: string; state: string; count: number }>)).sort((a, b) => b.count - a.count);
  const usersWithoutLocation = profiles.filter(p => !p.closed_at && (!p.city?.trim() || !p.state?.trim())).length;
  const roleCount = (role: "driver" | "owner" | "admin") => searchedProfiles.filter(p => userRoleGroup(p.user_id) === role).length;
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
      case "approved":
        return <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">Approved</Badge>;
      case "pending":
        return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20">Pending</Badge>;
      case "rejected":
        return <Badge className="bg-red-500/10 text-red-500 border-red-500/20">Rejected</Badge>;
      case "confirmed":
        return <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">Confirmed</Badge>;
      case "active":
        return <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20">Active</Badge>;
      case "completed":
        return <Badge variant="outline">Completed</Badge>;
      case "cancelled":
        return <Badge className="bg-red-500/10 text-red-500 border-red-500/20">Cancelled</Badge>;
      case "open":
        return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20">Open</Badge>;
      case "closed":
        return <Badge variant="outline">Closed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // User management functions
  const handleBlockUser = async () => {
    if (!selectedUser) return;
    setProcessingAction(true);
    const isCurrentlyBlocked = !!selectedUser.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now());
    const { error } = await rpc("admin_set_user_blocked", {
      _user_id: selectedUser.user_id,
      _blocked: !isCurrentlyBlocked,
      _reason: isCurrentlyBlocked ? null : blockReason.trim(),
      _duration_hours: isCurrentlyBlocked ? null : Number(blockDurationHours)
    });
    if (error) {
      toast({
        title: "Error",
        description: `Failed to ${isCurrentlyBlocked ? 'unblock' : 'block'} user`,
        variant: "destructive"
      });
    } else {
      toast({
        title: "Success",
        description: `User ${isCurrentlyBlocked ? 'unblocked' : 'blocked'} successfully`
      });
      setShowBlockDialog(false);
      setBlockReason("");
      setBlockDurationHours("168");
      fetchAllData();
    }
    setProcessingAction(false);
  };
  const handleDeleteUser = async () => {
    if (!isFounder || !selectedUser) return;
    setProcessingAction(true);
    const { error } = await rpc("founder_delete_user", { _user_id: selectedUser.user_id });
    setProcessingAction(false);
    if (error) {
      toast({ title: "Unable to delete user", description: error.message || "Please try again.", variant: "destructive" });
      return;
    }
    toast({ title: "User moved to Deleted History", description: "Sign-in is disabled. Profile details and booking/payment history are retained." });
    setShowDeleteUserDialog(false);
    setSelectedUser(null);
    await fetchAllData();
  };
  const handleSetAdminRole = async () => {
    if (!isFounder || !selectedUser || selectedUser.user_id === user?.id || selectedUser.closed_at) return;
    const currentlyAdmin = userRoles.some(r => r.user_id === selectedUser.user_id && r.role === "admin");
    setProcessingAction(true);
    const { error } = await rpc("founder_set_admin_role", {
      _user_id: selectedUser.user_id,
      _enabled: !currentlyAdmin
    });
    setProcessingAction(false);
    if (error) {
      toast({
        title: currentlyAdmin ? "Unable to remove Admin access" : "Unable to make this user an Admin",
        description: error.message || "Please try again.",
        variant: "destructive"
      });
      return;
    }
    toast({
      title: currentlyAdmin ? "Admin access removed" : "Admin access granted",
      description: currentlyAdmin
        ? "This user no longer has Admin access."
        : "This user can now access the Admin dashboard."
    });
    setShowAdminRoleDialog(false);
    setSelectedUser(null);
    await fetchAllData();
  };

  const handleSendWarning = async () => {
    if (!selectedUser || !warningMessage.trim()) return;
    setProcessingAction(true);
    const result = warningType === "warning"
      ? await supabase.from("user_warnings").insert({
          user_id: selectedUser.user_id, admin_id: user?.id,
          warning_message: warningMessage.trim(), severity: warningSeverity
        })
      : await rpc("admin_send_user_information", {
          _user_id: selectedUser.user_id, _message: warningMessage.trim()
        });
    if (result.error) {
      toast({ title: "Error", description: `Failed to send ${warningType}`, variant: "destructive" });
    } else {
      toast({ title: "Success", description: `${warningType === "warning" ? "Warning" : "Information"} sent to the user.` });
      setShowWarningDialog(false); setWarningMessage(""); setWarningSeverity("low"); setWarningType("warning");
      fetchAllData();
    }
    setProcessingAction(false);
  };
  const getUserWarningsCount = (userId: string) => {
    return userWarnings.filter(w => w.user_id === userId).length;
  };
  const getUserWarningsList = (userId: string) => {
    return userWarnings.filter(w => w.user_id === userId);
  };

  // Prepare chart data
  const getVisitsByDay = () => {
    const last7Days: {
      [key: string]: number;
    } = {};
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const key = date.toLocaleDateString('en-US', {
        weekday: 'short'
      });
      last7Days[key] = 0;
    }
    pageVisits.forEach(visit => {
      const date = new Date(visit.created_at);
      const key = date.toLocaleDateString('en-US', {
        weekday: 'short'
      });
      if (last7Days[key] !== undefined) {
        last7Days[key]++;
      }
    });
    return Object.entries(last7Days).map(([day, visits]) => ({
      day,
      visits
    }));
  };
  const getSpacesByType = () => {
    const types: {
      [key: string]: number;
    } = {
      paid: 0,
      free: 0,
      government: 0,
      mall: 0
    };
    parkingSpaces.forEach(space => {
      const type = space.parking_type || 'paid';
      if (types[type] !== undefined) types[type]++;
    });
    return Object.entries(types).map(([type, count]) => ({
      type: type.charAt(0).toUpperCase() + type.slice(1),
      count
    }));
  };
  const mapLocations = parkingSpaces.map(space => ({
    id: space.id,
    name: space.name,
    latitude: Number(space.latitude),
    longitude: Number(space.longitude)
  }));
  if (loading) {
    return (
      <AdminLayout>
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </AdminLayout>
    );
  }
  return (
    <AdminLayout>
      <div className="min-h-screen bg-background text-foreground">
        <div className="p-4 sm:p-6">
          {/* Quick Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
          {[{
          label: "Page Views",
          value: stats.totalPageVisits,
          icon: Globe,
          color: "text-primary"
        }, {
          label: "Unique Visitors",
          value: stats.uniqueVisitors,
          icon: Users,
          color: "text-primary"
        }, {
          label: "Logged In",
          value: stats.loggedInUsers,
          icon: UserCheck,
          color: "text-primary"
        }, {
          label: "Space Providers",
          value: stats.ownersCount,
          icon: MapPin,
          color: "text-primary"
        }, {
          label: "Revenue",
          value: `₹${stats.totalRevenue.toLocaleString()}`,
          icon: IndianRupee,
          color: "text-primary"
        }].map(stat => <Card key={stat.label} className="bg-card border-border shadow-sm">
              <CardContent className="p-3 sm:p-4">
                <div className="flex items-center gap-2 sm:gap-3">
                  <div className={`h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 ${stat.color}`}>
                    <stat.icon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{stat.label}</p>
                    <p className="text-base sm:text-xl font-bold text-foreground truncate">{stat.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>)}
        </div>

        {/* Main Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-muted border border-border w-full justify-start mb-4 overflow-x-auto">
            <TabsTrigger value="overview" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <IndianRupee className="h-4 w-4" />
              <span className="hidden sm:inline">Overview</span>
            </TabsTrigger>            <TabsTrigger value="analytics" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Activity className="h-4 w-4" />
              <span className="hidden sm:inline">Analytics</span>
            </TabsTrigger>
            <TabsTrigger value="spaces" aria-label="Private spaces" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Home className="h-4 w-4" />
              <span className="hidden sm:inline">Private spaces</span>
            </TabsTrigger>
            <TabsTrigger value="places" aria-label="Public places" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <MapPinned className="h-4 w-4" />
              <span className="hidden sm:inline">Public places</span>
            </TabsTrigger>
            <TabsTrigger value="users" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Users className="h-4 w-4" />
              <span className="hidden sm:inline">Users</span>
            </TabsTrigger>
            <TabsTrigger value="bookings" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Calendar className="h-4 w-4" />
              <span className="hidden sm:inline">Bookings</span>
            </TabsTrigger>
            <TabsTrigger value="locations" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Globe className="h-4 w-4" />
              <span className="hidden sm:inline">Map</span>
            </TabsTrigger>
            <TabsTrigger value="cities" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Building2 className="h-4 w-4" />
              <span className="hidden sm:inline">Cities</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="text-xs sm:text-sm px-2 sm:px-3 gap-1 sm:gap-2">
              <Shield className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </TabsTrigger>
          </TabsList>


          {/* Overview Tab: money and growth with date filters */}
          <TabsContent value="overview" className="space-y-4">
            {isFounder && <FounderSummary />}
            <AdminOverview />
          </TabsContent>

          {/* Analytics Tab */}
          <TabsContent value="analytics" className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Visits Chart */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Globe className="h-5 w-5 text-primary" />
                    Page Visits (Last 7 Days)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={getVisitsByDay()}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="day" className="text-muted-foreground" fontSize={12} />
                        <YAxis className="text-muted-foreground" fontSize={12} />
                        <Tooltip contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        color: 'hsl(var(--foreground))'
                      }} labelStyle={{
                        color: 'hsl(var(--foreground))'
                      }} />
                        <Area type="monotone" dataKey="visits" stroke="hsl(217, 91%, 50%)" fill="hsl(217, 91%, 50%)" fillOpacity={0.2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Spaces by Type */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <MapPin className="h-5 w-5 text-primary" />
                    Parking Spaces by Type
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getSpacesByType()}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="type" className="text-muted-foreground" fontSize={12} />
                        <YAxis className="text-muted-foreground" fontSize={12} />
                        <Tooltip contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        color: 'hsl(var(--foreground))'
                      }} labelStyle={{
                        color: 'hsl(var(--foreground))'
                      }} />
                        <Bar dataKey="count" fill="hsl(217, 91%, 50%)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Recent Activity */}
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Recent Page Visits */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Eye className="h-5 w-5 text-primary" />
                    Recent Page Visits
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">Who viewed the website</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-80 overflow-auto">
                    {pageVisits.slice(0, 10).map(visit => <div key={visit.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className={`h-8 w-8 rounded-full flex items-center justify-center ${visit.user_id ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                            {visit.user_id ? <UserCheck className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                          </div>
                          <div>
                            <p className="font-medium text-sm text-foreground">{getUserName(visit.user_id)}</p>
                            <p className="text-xs text-muted-foreground">{visit.page_path}</p>
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(visit.created_at).toLocaleTimeString()}
                        </span>
                      </div>)}
                  </div>
                </CardContent>
              </Card>

              {/* Recent User Activity */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Activity className="h-5 w-5 text-primary" />
                    Recent User Activity
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">Logins, signups, and actions</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-80 overflow-auto">
                    {userActivity.slice(0, 10).map(activity => <div key={activity.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                            <LogIn className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-medium text-sm text-foreground">{getUserName(activity.user_id)}</p>
                            <p className="text-xs text-muted-foreground">{activity.action}</p>
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(activity.created_at).toLocaleTimeString()}
                        </span>
                      </div>)}
                    {userActivity.length === 0 && <p className="text-muted-foreground text-center py-8">No activity recorded yet</p>}
                  </div>
                  <div className="mt-4 pt-4 border-t border-border">
                    <Button 
                      variant="outline" 
                      className="w-full"
                      onClick={() => window.location.href = '/'}
                    >
                      <Home className="h-4 w-4 mr-2" />
                      Back to Home
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Spaces Tab */}
          {/* Private spaces: listed by Space Providers */}
          <TabsContent value="spaces">
            <PrivateSpacesAdmin onChanged={fetchAllData} />
          </TabsContent>

          {/* Public places: shown for information with a Directions button */}
          <TabsContent value="places" className="space-y-4">
            <PublicPlacesAdmin />
            {isFounder ? <EventParkingAdmin /> : <Card><CardContent className="py-6 text-sm text-muted-foreground">Event parking publishing is restricted to the Founder. Use the Founder verification page to review partner applications.</CardContent></Card>}
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users">
            {isFounder && (
              <Card className="bg-card border-border mb-4">
                <CardHeader>
                  <CardTitle className="text-foreground text-base sm:text-lg flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> Signup locations</CardTitle>
                  <CardDescription className="text-muted-foreground text-sm">Self-reported city and state from user profiles. This is not GPS tracking.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Locations collected</p><p className="text-2xl font-semibold">{profiles.filter(p => !p.closed_at && p.city?.trim() && p.state?.trim()).length}</p></div>
                    <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Awaiting location</p><p className="text-2xl font-semibold">{usersWithoutLocation}</p></div>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader><TableRow><TableHead>City</TableHead><TableHead>State</TableHead><TableHead className="text-right">Signups</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {locationSignupStats.slice(0, 20).map(row => <TableRow key={row.city + row.state}><TableCell>{row.city}</TableCell><TableCell>{row.state}</TableCell><TableCell className="text-right tabular-nums">{row.count}</TableCell></TableRow>)}
                        {locationSignupStats.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">No location details have been submitted yet.</TableCell></TableRow>}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              {isFounder && (
                <Button type="button" variant="outline" className="justify-between sm:min-w-48" aria-expanded={showDeletedHistory} onClick={() => setShowDeletedHistory(open => !open)}>
                  <span className="flex items-center gap-2"><Trash2 className="h-4 w-4" /> Deleted History</span>
                  <span className="text-xs text-muted-foreground">{showDeletedHistory ? "Hide" : "Show"}</span>
                </Button>
              )}
              <Button type="button" variant="outline" className="justify-between sm:min-w-48" aria-expanded={showPrivateTpsIds} onClick={() => setShowPrivateTpsIds(open => !open)}>
                <span className="flex items-center gap-2"><Shield className="h-4 w-4" /> Private TPS IDs</span>
                <span className="text-xs text-muted-foreground">{showPrivateTpsIds ? "Hide" : "Show"}</span>
              </Button>
            </div>
                        {isFounder && showDeletedHistory && (
                <Card className="bg-card border-border mt-4">
                  <CardHeader>
                    <CardTitle className="text-foreground text-base sm:text-lg flex items-center gap-2"><Trash2 className="h-4 w-4" /> Deleted History</CardTitle>
                    <CardDescription className="text-muted-foreground text-sm">Founder-only record of deleted accounts. Original names are retained here; email and phone are anonymised. Booking/payment history remains separate.</CardDescription>
                  </CardHeader>
                  <CardContent className="p-0 sm:p-6">
                    <div className="overflow-x-auto"><Table>
                      <TableHeader><TableRow className="border-border">
                        <TableHead>Name</TableHead><TableHead className="hidden sm:table-cell">Email</TableHead><TableHead className="hidden lg:table-cell">Phone</TableHead><TableHead>Deleted On</TableHead><TableHead>Reason</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {deletedUserHistory.map(item => <TableRow key={item.user_id} className="border-border">
                          <TableCell className="font-medium text-foreground">{item.full_name || "Name not available"}</TableCell>
                          <TableCell className="hidden sm:table-cell text-muted-foreground">Anonymised</TableCell>
                          <TableCell className="hidden lg:table-cell text-muted-foreground">Anonymised</TableCell>
                          <TableCell className="text-muted-foreground whitespace-nowrap">{new Date(item.deleted_at).toLocaleString("en-IN")}</TableCell>
                          <TableCell className="text-muted-foreground">{item.deletion_reason}</TableCell>
                        </TableRow>)}
                        {deletedUserHistory.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-sm text-muted-foreground py-8">No deleted-user history is available yet.</TableCell></TableRow>}
                      </TableBody>
                    </Table></div>
                  </CardContent>
                </Card>
            )}
                        {showPrivateTpsIds && (
            <Card className="bg-card border-border mt-2">
              <CardHeader>
                <CardTitle className="text-foreground text-base sm:text-lg">Private TPS IDs</CardTitle>
                <CardDescription className="text-muted-foreground text-sm">Internal account reference numbers. Visible only to the Founder and staff accounts authorised to view customers. IDs are read-only and never shown to users or on public pages.</CardDescription>
              </CardHeader>
              <CardContent className="p-0 sm:p-6">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">TPS ID</TableHead>
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground hidden sm:table-cell">Email</TableHead>
                        <TableHead className="text-muted-foreground">Registered</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tpsUserIds.filter(item => {
                        const q = userSearch.trim().toLowerCase();
                        return !q || item.tps_id.toLowerCase().includes(q) || (item.full_name || "").toLowerCase().includes(q) || (item.email || "").toLowerCase().includes(q);
                      }).map(item => (
                        <TableRow key={item.user_id} className="border-border">
                          <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{item.tps_id}</TableCell>
                          <TableCell className="text-foreground">{item.full_name || "Name unavailable"}</TableCell>
                          <TableCell className="text-muted-foreground hidden sm:table-cell">{item.email || "—"}</TableCell>
                          <TableCell className="text-muted-foreground whitespace-nowrap">{new Date(item.registered_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</TableCell>
                        </TableRow>
                      ))}
                      {tpsUserIds.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-8">TPS IDs are unavailable for this account or are still loading.</TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            )}
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground text-base sm:text-lg">All Users</CardTitle>
                <CardDescription className="text-muted-foreground text-sm">User details are read-only for the Founder and Admin. Only the account owner can edit their own personal details. Staff actions are limited to moderation.</CardDescription>
                <div className="flex flex-col sm:flex-row gap-2 pt-3">
                  <Input
                    type="search"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search name, email, phone, city or state"
                    aria-label="Search users"
                    className="sm:max-w-xs"
                  />
                  {isFounder && (
                    <div className="w-full sm:w-44">
                      <Select value={userStateFilter} onValueChange={setUserStateFilter}>
                        <SelectTrigger aria-label="Filter users by state"><SelectValue placeholder="All states" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All states</SelectItem>
                          {[...new Set(profiles.map(p => p.state).filter((v): v is string => !!v?.trim()))].sort().map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  {isFounder && (
                    <div className="w-full sm:w-44">
                      <Select value={userCityFilter} onValueChange={setUserCityFilter}>
                        <SelectTrigger aria-label="Filter users by city"><SelectValue placeholder="All cities" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All cities</SelectItem>
                          {[...new Set(profiles.map(p => p.city).filter((v): v is string => !!v?.trim()))].sort().map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0 sm:p-6">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Name</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden sm:table-cell">Email</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden lg:table-cell">Phone</TableHead>
                        {isFounder && <TableHead className="text-muted-foreground text-xs sm:text-sm">City</TableHead>}
                        {isFounder && <TableHead className="text-muted-foreground text-xs sm:text-sm">State</TableHead>}
                        {!isFounder && <TableHead className="text-muted-foreground text-xs sm:text-sm">Role</TableHead>}
                        {!isFounder && <TableHead className="text-muted-foreground text-xs sm:text-sm">Status</TableHead>}
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden md:table-cell">Warns</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden lg:table-cell">Joined</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredProfiles.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-10">
                            No users match “{userSearch}”. Try part of the name, email or the last digits of the phone.
                          </TableCell>
                        </TableRow>
                      )}                      {paginatedProfiles.map(profile => {
                      const warningsCount = getUserWarningsCount(profile.user_id);
                      const isAdmin = ['admin', 'founder'].includes(getUserRole(profile.user_id));
                      return <TableRow key={profile.id} className="border-border hover:bg-muted/50">
                            <TableCell className="font-medium text-foreground text-xs sm:text-sm max-w-[140px]">
                              <button
                                type="button"
                                onClick={() => setDetailsUserId(profile.user_id)}
                                title="See this person's details"
                                className="flex w-full min-w-0 items-center gap-1 py-1 text-left text-primary underline-offset-2 hover:underline"
                              >
                                <span className="truncate">{profile.full_name || "N/A"}</span>
                                <VerifiedTick show={profile.is_verified} />
                              </button>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-xs sm:text-sm hidden sm:table-cell max-w-[150px] truncate">{profile.email || "N/A"}</TableCell>
                            <TableCell className="text-muted-foreground text-xs sm:text-sm hidden lg:table-cell">{profile.phone || "N/A"}</TableCell>
                            {isFounder && <TableCell className="text-muted-foreground text-xs sm:text-sm">{profile.city || "—"}</TableCell>}
                            {isFounder && <TableCell className="text-muted-foreground text-xs sm:text-sm">{profile.state || "—"}</TableCell>}
                            {!isFounder && <>
                              <TableCell><Badge className={`whitespace-nowrap capitalize text-[10px] sm:text-xs ${getUserRole(profile.user_id) === 'founder' ? 'bg-amber-400/15 text-amber-400 border-amber-400/30' : isAdmin ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : getUserRole(profile.user_id) === 'owner' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>{({ driver: "Space Seeker", owner: "Space Provider" } as Record<string, string>)[getUserRole(profile.user_id)] ?? getUserRole(profile.user_id)}</Badge></TableCell>
                              <TableCell>{profile.is_blocked && (!profile.blocked_until || new Date(profile.blocked_until).getTime() > Date.now()) ? <Badge className="bg-red-500/10 text-red-400 border-red-500/20">Blocked</Badge> : <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">Active</Badge>}</TableCell>
                            </>}
                            <TableCell className="hidden md:table-cell">
                              {warningsCount > 0 ? <Button variant="ghost" size="sm" className="text-amber-400 hover:text-amber-300 p-0 h-auto text-xs" onClick={() => {
                            setSelectedUser(profile);
                            setShowUserWarningsDialog(true);
                          }}>
                                  <AlertTriangle className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                                  {warningsCount}
                                </Button> : <span className="text-muted-foreground text-xs">0</span>}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-xs hidden lg:table-cell">
                              {new Date(profile.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-0.5 sm:gap-1">
                                {isFounder && !profile.closed_at && profile.user_id !== user?.id && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className={`h-7 px-2 text-[11px] whitespace-nowrap ${isAdmin ? "border-orange-500/40 text-orange-400 hover:bg-orange-500/10" : "border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10"}`}
                                    onClick={() => {
                                      setSelectedUser(profile);
                                      setShowAdminRoleDialog(true);
                                    }}
                                    title={isAdmin ? "Remove Admin access" : "Make Admin"}
                                  >
                                    {isAdmin ? "Remove Admin" : "Make Admin"}
                                  </Button>
                                )}
                              {!isAdmin && (
                                <div className="flex items-center gap-0.5 sm:gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 w-6 sm:h-8 sm:w-8 p-0 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                                    onClick={() => {
                                      setSelectedUser(profile);
                                      setShowWarningDialog(true);
                                    }}
                                    title="Send Warning"
                                  >
                                    <AlertTriangle className="h-3 w-3 sm:h-4 sm:w-4" />
                                  </Button>

                                </div>
                              )}
                                {isFounder && !profile.closed_at && (
                                  <>
                                  <Button variant="ghost" size="sm" className={profile.is_blocked && (!profile.blocked_until || new Date(profile.blocked_until).getTime() > Date.now()) ? "h-6 w-6 sm:h-8 sm:w-8 p-0 text-emerald-400" : "h-6 w-6 sm:h-8 sm:w-8 p-0 text-orange-400"}
                                    onClick={() => { setSelectedUser(profile); setShowBlockDialog(true); }}
                                    title={profile.is_blocked && (!profile.blocked_until || new Date(profile.blocked_until).getTime() > Date.now()) ? "Restore User Access" : "Temporarily Suspend User"} aria-label="Suspend or restore user">
                                    <Ban className="h-3 w-3 sm:h-4 sm:w-4" />
                                  </Button>
                                  <Button variant="ghost" size="sm" className="h-6 w-6 sm:h-8 sm:w-8 p-0 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                    onClick={() => { setSelectedUser(profile); setShowDeleteUserDialog(true); }}
                                    title="Delete User" aria-label={`Delete ${profile.full_name || profile.email || "user"}`}>
                                    <Trash2 className="h-3 w-3 sm:h-4 sm:w-4" />
                                  </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>;
                    })}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">Showing {filteredProfiles.length === 0 ? 0 : (safeUserPage - 1) * USERS_PER_PAGE + 1}–{Math.min(safeUserPage * USERS_PER_PAGE, filteredProfiles.length)} of {filteredProfiles.length} users</p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setUserPage(page => Math.max(1, page - 1))} disabled={safeUserPage <= 1}>Previous</Button>
                    <span className="text-xs text-muted-foreground tabular-nums">Page {safeUserPage} of {totalUserPages}</span>
                    <Button variant="outline" size="sm" onClick={() => setUserPage(page => Math.min(totalUserPages, page + 1))} disabled={safeUserPage >= totalUserPages}>Next</Button>
                  </div>
                </div>
              </CardContent>
            </Card>

          </TabsContent>

          {/* Bookings Tab */}
          <TabsContent value="bookings">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground text-base sm:text-lg">All Bookings</CardTitle>
                <CardDescription className="text-muted-foreground text-sm">View all parking bookings</CardDescription>
              </CardHeader>
              <CardContent className="p-0 sm:p-6">
                <div className="pb-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={bookingSearch} onChange={(e) => setBookingSearch(e.target.value)} placeholder="Search booking ID, user, email or status..." className="pl-9" aria-label="Search bookings" />
                  </div>
                </div>
                {bookings.length === 0 ? <p className="text-muted-foreground text-center py-8">No bookings yet</p> : 
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">ID</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden sm:table-cell">User</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Start</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden md:table-cell">End</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Amt</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bookings.filter(booking => { const q = bookingSearch.trim().toLowerCase(); if (!q) return true; const user = profiles.find(p => p.user_id === booking.user_id); return `${booking.id} ${booking.status} ${user?.full_name ?? ""} ${user?.email ?? ""}`.toLowerCase().includes(q); }).map(booking => <TableRow key={booking.id} className="border-border hover:bg-muted/50">
                          <TableCell className="font-mono text-[10px] sm:text-xs text-muted-foreground">
                            {booking.id.slice(0, 6)}..
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs sm:text-sm hidden sm:table-cell max-w-[120px] truncate">{getUserName(booking.user_id)}</TableCell>
                          <TableCell className="text-muted-foreground text-[10px] sm:text-xs">
                            {new Date(booking.start_time).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-[10px] sm:text-xs hidden md:table-cell">
                            {new Date(booking.end_time).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs sm:text-sm">₹{booking.total_amount}</TableCell>
                          <TableCell>{getStatusBadge(booking.status)}</TableCell>
                        </TableRow>)}
                    </TableBody>
                  </Table>
                </div>}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Map View Tab */}
          <TabsContent value="locations">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-emerald-400" />
                  All Parking Locations
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  {parkingSpaces.length} locations registered by Space Providers
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SimpleMap locations={mapLocations} height="500px" />
                
                {/* Location List */}
                <div className="mt-6">
                  <h4 className="font-semibold mb-4 text-foreground">Locations Added by Space Providers</h4>
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {parkingSpaces.slice(0, 9).map(space => (
                      <ParkingSpaceCard
                        key={space.id}
                        space={{
                          ...space,
                          car_capacity: space.total_slots,
                          bike_capacity: 0,
                          is_covered: false,
                          has_cctv: false,
                          has_ev_charging: false,
                          images: null
                        }}
                        isLoggedIn={true}
                        variant="admin"
                        showActions={false}
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Cities Tab */}
          <TabsContent value="cities">
            <Card className="bg-card border-border">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
                <div>                  <CardTitle className="text-foreground flex items-center gap-2 text-base sm:text-lg">
                    <Home className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400" />
                    Cities Management
                  </CardTitle>
                  <CardDescription className="text-muted-foreground text-sm">
                    Manage available cities
                  </CardDescription>
                </div>
                <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600 w-full sm:w-auto" onClick={() => setShowCityDialog(true)}>
                  <Plus className="h-4 w-4 sm:mr-2" />
                  <span className="sm:inline">Add City</span>
                </Button>
              </CardHeader>
              <CardContent className="p-0 sm:p-6">
                <div className="px-4 sm:px-0 pb-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={citySearch} onChange={(e) => setCitySearch(e.target.value)} placeholder="Search city or state..." className="pl-9" aria-label="Search cities" />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">City</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden sm:table-cell">State</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Status</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden md:table-cell">Spaces</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm hidden lg:table-cell">Added</TableHead>
                        <TableHead className="text-muted-foreground text-xs sm:text-sm">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cities.filter(city => `${city.name} ${city.state}`.toLowerCase().includes(citySearch.trim().toLowerCase())).map(city => {
                        const spacesInCity = parkingSpaces.filter(s => s.city_id === city.id).length;
                        return (
                          <TableRow key={city.id} className="border-border">
                            <TableCell className="font-medium text-foreground text-xs sm:text-sm">
                              <div>
                                {city.name}
                                <span className="sm:hidden text-muted-foreground text-[10px] block">{city.state}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-xs sm:text-sm hidden sm:table-cell">{city.state}</TableCell>
                            <TableCell>
                              <Badge className={`text-[10px] sm:text-xs ${city.is_active 
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                : "bg-slate-500/10 text-muted-foreground border-slate-500/20"
                              }`}>
                                {city.is_active ? "Active" : "Off"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-xs hidden md:table-cell">{spacesInCity}</TableCell>
                            <TableCell className="text-muted-foreground text-xs hidden lg:table-cell">
                              {new Date(city.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className={`h-6 w-6 sm:h-8 sm:w-auto p-0 sm:px-2 text-[10px] sm:text-xs ${city.is_active 
                                    ? "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
                                    : "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                                  }`}
                                  onClick={async () => {
                                    const { error } = await supabase
                                      .from("cities")
                                      .update({ is_active: !city.is_active })
                                      .eq("id", city.id);
                                    if (error) {
                                      toast({ title: "Error", description: "Failed to update city status", variant: "destructive" });
                                    } else {
                                      toast({ title: "Success", description: `City ${city.is_active ? "deactivated" : "activated"}` });
                                      fetchAllData();
                                    }
                                  }}
                                >
                                  <span className="hidden sm:inline">{city.is_active ? "Off" : "On"}</span>
                                  <span className="sm:hidden">{city.is_active ? "○" : "●"}</span>
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 sm:h-8 sm:w-8 p-0 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                  onClick={() => deleteCity(city.id)}
                                >
                                  <Trash2 className="h-3 w-3 sm:h-4 sm:w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {cities.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    No cities added yet. Click "Add City" to get started.
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings">
            <PlatformSettings />
            <div className="mt-6"><SearchDemandAdmin /></div>
          </TabsContent>
        </Tabs>

        {/* Space Details Dialog */}
        <Dialog open={showSpaceDialog} onOpenChange={open => {
        setShowSpaceDialog(open);
        if (!open) setEditLocation(null);
      }}>
          <DialogContent className="bg-slate-900 border-border max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-foreground">Parking Space Details</DialogTitle>
              <DialogDescription className="text-muted-foreground">Review and edit space information</DialogDescription>
            </DialogHeader>
            {selectedSpace && <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Name</Label>
                    <p className="font-medium text-foreground">{selectedSpace.name}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Space Provider</Label>
                    <p className="font-medium text-foreground">{getOwnerName(selectedSpace.owner_id)}</p>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-muted-foreground">Address</Label>
                    <p className="font-medium text-foreground">{editLocation?.address || selectedSpace.address}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Hourly Rate</Label>
                    <p className="font-medium text-foreground">₹{selectedSpace.hourly_rate}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Total Slots</Label>
                    <p className="font-medium text-foreground">{selectedSpace.total_slots}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Type</Label>
                    <p className="font-medium text-foreground capitalize">{selectedSpace.parking_type || 'Paid'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Status</Label>
                    <div className="mt-1">{getStatusBadge(selectedSpace.status)}</div>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-muted-foreground">Coordinates</Label>
                    <p className="font-medium text-foreground">
                      {selectedSpace.latitude === 0 && selectedSpace.longitude === 0 ? <span className="text-amber-400">⚠️ No location set - select on map below</span> : `${selectedSpace.latitude.toFixed(6)}, ${selectedSpace.longitude.toFixed(6)}`}
                    </p>
                  </div>
                </div>

                {/* Location Picker */}
                <div className="space-y-2 pt-4 border-t border-border">
                  <Label className="text-muted-foreground">Update Location</Label>
                  <p className="text-xs text-muted-foreground mb-2">Click on the map to set the correct parking location</p>
                  <LocationPickerMap onLocationSelect={handleLocationSelect} initialLat={selectedSpace.latitude !== 0 ? selectedSpace.latitude : undefined} initialLng={selectedSpace.longitude !== 0 ? selectedSpace.longitude : undefined} />
                  {editLocation && <div className="flex items-center justify-between p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                      <div>
                        <p className="text-sm text-emerald-400">New location selected</p>
                        <p className="text-xs text-muted-foreground">{editLocation.address || `${editLocation.lat.toFixed(6)}, ${editLocation.lng.toFixed(6)}`}</p>
                      </div>
                      <Button size="sm" className="bg-emerald-500 hover:bg-emerald-600" onClick={saveSpaceLocation} disabled={savingLocation}>
                        {savingLocation ? "Saving..." : "Save Location"}
                      </Button>
                    </div>}
                </div>
              </div>}
            <DialogFooter>
              {selectedSpace?.status === "pending" && <>
                  <Button className="bg-red-500/10 text-red-400 hover:bg-red-500/20" onClick={() => updateSpaceStatus(selectedSpace.id, "rejected")}>
                    <XCircle className="mr-2 h-4 w-4" />
                    Reject
                  </Button>
                  <Button className="bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20" onClick={() => updateSpaceStatus(selectedSpace.id, "approved")}>
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Approve
                  </Button>
                </>}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add City Dialog */}
        <Dialog open={showCityDialog} onOpenChange={setShowCityDialog}>
          <DialogContent className="bg-slate-900 border-border">
            <DialogHeader>
              <DialogTitle className="text-foreground">Add New City</DialogTitle>
              <DialogDescription className="text-muted-foreground">Add a new city to the platform</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="cityName" className="text-muted-foreground">City Name</Label>
                <Input id="cityName" value={newCity.name} onChange={e => setNewCity({
                ...newCity,
                name: e.target.value
              })} placeholder="e.g., Mumbai" className="bg-muted border-border" />
              </div>
              <div>
                <Label htmlFor="stateName" className="text-muted-foreground">State</Label>
                <Input id="stateName" value={newCity.state} onChange={e => setNewCity({
                ...newCity,
                state: e.target.value
              })} placeholder="e.g., Maharashtra" className="bg-muted border-border" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" className="border-border" onClick={() => setShowCityDialog(false)}>
                Cancel
              </Button>
              <Button className="bg-emerald-500 hover:bg-emerald-600" onClick={addCity}>Add City</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Parking Space Dialog */}
        <Dialog open={showAddSpaceDialog} onOpenChange={open => {
        setShowAddSpaceDialog(open);
        if (!open) resetNewSpaceForm();
      }}>
          <DialogContent className="bg-slate-900 border-border max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-foreground">Add New Parking Space</DialogTitle>
              <DialogDescription className="text-muted-foreground">Add a new parking location to the platform</DialogDescription>
            </DialogHeader>
            <div className="space-y-6">
              {/* Basic Info */}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="spaceName" className="text-muted-foreground">Name *</Label>
                  <Input id="spaceName" value={newSpace.name} onChange={e => setNewSpace({
                  ...newSpace,
                  name: e.target.value
                })} placeholder="e.g., Central Mall Parking" className="bg-muted border-border" />
                </div>
                <div>
                  <Label htmlFor="ownerPhone" className="text-muted-foreground">Contact Phone</Label>
                  <Input id="ownerPhone" value={newSpace.owner_phone} onChange={e => setNewSpace({
                  ...newSpace,
                  owner_phone: e.target.value
                })} placeholder="e.g., +91 9876543210" className="bg-muted border-border" />                </div>
              </div>

              <div>
                <Label htmlFor="spaceAddress" className="text-muted-foreground">Address *</Label>
                <Input id="spaceAddress" value={newSpace.address} onChange={e => setNewSpace({
                ...newSpace,
                address: e.target.value
              })} placeholder="e.g., 123 Main Street, Hyderabad" className="bg-muted border-border" />
              </div>

              <div>
                <Label htmlFor="spaceDescription" className="text-muted-foreground">Description</Label>
                <Textarea id="spaceDescription" value={newSpace.description} onChange={e => setNewSpace({
                ...newSpace,
                description: e.target.value
              })} placeholder="Brief description of the parking space..." className="bg-muted border-border" rows={3} />
              </div>

              {/* Dropdowns */}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">City *</Label>
                  <Select value={newSpace.city_id} onValueChange={value => setNewSpace({
                  ...newSpace,
                  city_id: value
                })}>
                    <SelectTrigger className="bg-muted border-border">
                      <SelectValue placeholder="Select city" />
                    </SelectTrigger>
                    <SelectContent className="bg-muted border-border">
                      {cities.map(city => <SelectItem key={city.id} value={city.id}>{city.name}, {city.state}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-muted-foreground">Parking Type</Label>
                  <Select value={newSpace.parking_type} onValueChange={value => setNewSpace({
                  ...newSpace,
                  parking_type: value
                })}>
                    <SelectTrigger className="bg-muted border-border">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent className="bg-muted border-border">
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="free">Free</SelectItem>
                      <SelectItem value="government">Government</SelectItem>
                      <SelectItem value="mall">Mall</SelectItem>
                      <SelectItem value="hotel">Hotel</SelectItem>
                      <SelectItem value="highway">Highway</SelectItem>
                      <SelectItem value="restaurant">Restaurant</SelectItem>
                      <SelectItem value="others">Others</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Numbers */}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="hourlyRate" className="text-muted-foreground">Hourly Rate (₹)</Label>
                  <Input id="hourlyRate" type="number" value={newSpace.hourly_rate} onChange={e => setNewSpace({
                  ...newSpace,
                  hourly_rate: parseFloat(e.target.value) || 0
                })} placeholder="e.g., 50" className="bg-muted border-border" />
                </div>
                <div>
                  <Label htmlFor="totalSlots" className="text-muted-foreground">Total Slots</Label>
                  <Input id="totalSlots" type="number" value={newSpace.total_slots} onChange={e => setNewSpace({
                  ...newSpace,
                  total_slots: parseInt(e.target.value) || 1
                })} placeholder="e.g., 50" className="bg-muted border-border" />
                </div>
              </div>

              {/* Amenities */}
              <div>
                <Label className="text-muted-foreground mb-3 block">Amenities</Label>
                <div className="flex flex-wrap gap-6">
                  <div className="flex items-center gap-2">
                    <Checkbox id="isCovered" checked={newSpace.is_covered} onCheckedChange={checked => setNewSpace({
                    ...newSpace,
                    is_covered: !!checked
                  })} />
                    <Label htmlFor="isCovered" className="text-muted-foreground cursor-pointer">Covered Parking</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="hasCCTV" checked={newSpace.has_cctv} onCheckedChange={checked => setNewSpace({
                    ...newSpace,
                    has_cctv: !!checked
                  })} />
                    <Label htmlFor="hasCCTV" className="text-muted-foreground cursor-pointer">CCTV Surveillance</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox id="hasEV" checked={newSpace.has_ev_charging} onCheckedChange={checked => setNewSpace({
                    ...newSpace,
                    has_ev_charging: !!checked
                  })} />
                    <Label htmlFor="hasEV" className="text-muted-foreground cursor-pointer">EV Charging</Label>
                  </div>
                </div>
              </div>

              {/* Location Picker */}
              <div className="space-y-2 pt-4 border-t border-border">
                <Label className="text-muted-foreground">Select Location on Map *</Label>
                <p className="text-xs text-muted-foreground mb-2">Click on the map to set the parking location</p>
                <LocationPickerMap onLocationSelect={handleNewSpaceLocationSelect} />
                {newSpace.latitude !== 0 && newSpace.longitude !== 0 && <div className="p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                    <p className="text-sm text-emerald-400">Location selected</p>
                    <p className="text-xs text-muted-foreground">
                      {newSpace.latitude.toFixed(6)}, {newSpace.longitude.toFixed(6)}
                    </p>
                  </div>}
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button variant="outline" className="border-border" onClick={() => setShowAddSpaceDialog(false)}>
                Cancel
              </Button>
              <Button className="bg-emerald-500 hover:bg-emerald-600" onClick={addParkingSpace} disabled={savingSpace}>
                {savingSpace ? "Adding..." : "Add Parking Space"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Block User Dialog */}
        {/* One person's details. The founder also sees money and the ID number. */}
        <UserDetailsDialog
          userId={detailsUserId}
          onClose={() => setDetailsUserId(null)}
          stamp={detailsProfile ? `${detailsProfile.is_blocked}-${detailsProfile.is_verified}-${userWarnings.filter(w => w.user_id === detailsProfile.user_id).length}` : undefined}
          onWarn={(id) => {
            const person = profiles.find(p => p.user_id === id);
            if (person) { setSelectedUser(person); setShowWarningDialog(true); }
          }}
          onBlock={isFounder ? (id) => {
            const person = profiles.find(p => p.user_id === id);
            if (person) { setSelectedUser(person); setShowBlockDialog(true); }
          } : undefined}
        />

        <AlertDialog open={showBlockDialog} onOpenChange={setShowBlockDialog}>
          <AlertDialogContent className="bg-slate-900 border-border">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground flex items-center gap-2">
                <Ban className="h-5 w-5 text-orange-400" />
                {selectedUser?.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now()) ? "Restore User Access" : "Temporarily Suspend User"}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground">
                {selectedUser?.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now()) ? `Restore access for ${selectedUser?.full_name || selectedUser?.email} immediately?` : `This will suspend ${selectedUser?.full_name || selectedUser?.email}, disable sign-in, and hide their parking listings until the selected expiry.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {!(selectedUser?.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now())) && <div className="space-y-3 py-4">
                <div>
                  <Label className="text-muted-foreground">Suspension duration</Label>
                  <Select value={blockDurationHours} onValueChange={setBlockDurationHours}>
                    <SelectTrigger className="mt-2 bg-muted border-border text-foreground"><SelectValue placeholder="Choose duration" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="24">24 hours</SelectItem>
                      <SelectItem value="168">7 days</SelectItem>
                      <SelectItem value="720">30 days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-muted-foreground">Reason (required)</Label>
                  <Textarea value={blockReason} onChange={e => setBlockReason(e.target.value)} maxLength={500} placeholder="Enter the reason for this suspension..." className="mt-2 bg-muted border-border text-foreground" />
                </div>
              </div>}
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-muted border-border text-muted-foreground hover:bg-muted">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction onClick={handleBlockUser} disabled={processingAction || (!(selectedUser?.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now())) && blockReason.trim().length < 3)} className={selectedUser?.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now()) ? "bg-emerald-500 hover:bg-emerald-600" : "bg-orange-500 hover:bg-orange-600"}>
                {processingAction ? "Processing..." : selectedUser?.is_blocked && (!selectedUser.blocked_until || new Date(selectedUser.blocked_until).getTime() > Date.now()) ? "Restore Access" : "Suspend User"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={showAdminRoleDialog} onOpenChange={setShowAdminRoleDialog}>
          <AlertDialogContent className="bg-slate-900 border-border">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground">
                {selectedUser && userRoles.some(r => r.user_id === selectedUser.user_id && r.role === "admin")
                  ? "Remove Admin access?"
                  : "Make this user an Admin?"}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground">
                {selectedUser && userRoles.some(r => r.user_id === selectedUser.user_id && r.role === "admin")
                  ? "This user will lose access to the Admin dashboard. Their normal TPS account will remain active."
                  : "This grants access to the Admin dashboard. You can remove this access later from this same Users list."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="rounded-lg bg-muted p-3 text-sm text-foreground">
              <div className="font-medium">{selectedUser?.full_name || "User"}</div>
              <div className="text-muted-foreground">{selectedUser?.email || selectedUser?.phone || selectedUser?.user_id}</div>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-muted border-border text-muted-foreground">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleSetAdminRole}
                disabled={processingAction}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {processingAction ? "Saving..." : selectedUser && userRoles.some(r => r.user_id === selectedUser.user_id && r.role === "admin") ? "Remove Admin" : "Make Admin"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={showDeleteUserDialog} onOpenChange={setShowDeleteUserDialog}>
          <AlertDialogContent className="bg-slate-900 border-border">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground">Move this user to Deleted History?</AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground">
                This permanently disables sign-in and withdraws the user's active parking listings. Profile details, bookings, payments, reviews and support history remain available in Deleted History. This action cannot be undone from the dashboard.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="rounded-lg bg-muted p-3 text-sm text-foreground">
              <div className="font-medium">{selectedUser?.full_name || "User"}</div>
              <div className="text-muted-foreground">{selectedUser?.email || selectedUser?.phone || selectedUser?.user_id}</div>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-muted border-border text-muted-foreground">Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteUser} disabled={processingAction} className="bg-red-600 hover:bg-red-700">{processingAction ? "Deleting..." : "Delete User"}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Warning Dialog */}
        <Dialog open={showWarningDialog} onOpenChange={setShowWarningDialog}>
          <DialogContent className="bg-slate-900 border-border">
            <DialogHeader>
              <DialogTitle className="text-foreground flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                Send Warning to {selectedUser?.full_name || selectedUser?.email}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">Choose whether this is a formal warning or general information.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label className="text-muted-foreground">Message Type</Label>
                <Select value={warningType} onValueChange={v => setWarningType(v as "warning" | "information")}>
                  <SelectTrigger className="mt-2 bg-muted border-border text-foreground"><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-muted border-border">
                    <SelectItem value="warning">Warning</SelectItem><SelectItem value="information">Information</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {warningType === "warning" && <div>
                <Label className="text-muted-foreground">Severity</Label>
                <Select value={warningSeverity} onValueChange={v => setWarningSeverity(v as 'low' | 'medium' | 'high')}>
                  <SelectTrigger className="mt-2 bg-muted border-border text-foreground"><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-muted border-border">
                    <SelectItem value="low">Low - Minor Issue</SelectItem><SelectItem value="medium">Medium - Needs Attention</SelectItem><SelectItem value="high">High - Serious Violation</SelectItem>
                  </SelectContent>
                </Select>
              </div>}
              <div>
                <Label className="text-muted-foreground">{warningType === "warning" ? "Warning Message *" : "Information Message *"}</Label>
                <Textarea value={warningMessage} onChange={e => setWarningMessage(e.target.value)} placeholder={warningType === "warning" ? "Describe the issue or violation..." : "Enter information for the user..."} className="mt-2 bg-muted border-border text-foreground min-h-[100px]" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" className="border-border" onClick={() => setShowWarningDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleSendWarning} disabled={processingAction || !warningMessage.trim()} className="bg-amber-500 hover:bg-amber-600">
                {processingAction ? "Sending..." : warningType === "warning" ? "Send Warning" : "Send Information"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>


        {/* View User Warnings Dialog */}
        <Dialog open={showUserWarningsDialog} onOpenChange={setShowUserWarningsDialog}>
          <DialogContent className="bg-slate-900 border-border max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-foreground flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                Warnings for {selectedUser?.full_name || selectedUser?.email}
              </DialogTitle>
            </DialogHeader>
            <div className="max-h-[400px] overflow-y-auto space-y-3 py-4">
              {selectedUser && getUserWarningsList(selectedUser.user_id).map(warning => <div key={warning.id} className="p-3 rounded-lg bg-muted border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <Badge className={warning.severity === 'high' ? 'bg-red-500/10 text-red-400 border-red-500/20' : warning.severity === 'medium' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}>
                      {warning.severity.toUpperCase()}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(warning.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{warning.warning_message}</p>
                </div>)}
              {selectedUser && getUserWarningsList(selectedUser.user_id).length === 0 && <p className="text-center text-muted-foreground py-4">No warnings found</p>}
            </div>
            <DialogFooter>
              <Button variant="outline" className="border-border" onClick={() => setShowUserWarningsDialog(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      </div>
    </AdminLayout>
  );
};
export default AdminDashboard;