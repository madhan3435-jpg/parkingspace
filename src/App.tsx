import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ThemeProvider } from "next-themes";
import { lazy, Suspense, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { BrandMark } from "@/components/Brand";
import { PushManager } from "@/components/push/PushManager";
import { useAnalytics } from "@/hooks/useAnalytics";

/** Notes each page a logged-in person opens, for Admin → Analytics */
const PageVisitTracker = () => { useAnalytics(); return null; };

// Eagerly loaded (critical path)
import Home from "./pages/Home";
import Landing from "./pages/Landing";
import Index from "./pages/Index";
import Auth from "./pages/Auth";

// Lazy loaded pages
const SelectRole = lazy(() => import("./pages/SelectRole"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Search = lazy(() => import("./pages/Search"));
const MapExplore = lazy(() => import("./pages/MapExplore"));
const OwnerDashboard = lazy(() => import("./pages/OwnerDashboard"));
const AddParkingSpace = lazy(() => import("./pages/AddParkingSpace"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const SupportTickets = lazy(() => import("./pages/SupportTickets"));
const EventParkingRegister = lazy(() => import("./pages/EventParkingRegister"));
const EventParkingPartnerReview = lazy(() => import("./pages/EventParkingPartnerReview"));
const Profile = lazy(() => import("./pages/Profile"));
const ParkingDetail = lazy(() => import("./pages/ParkingDetail"));
const AreaParkingPage = lazy(() => import("./pages/AreaParkingPage"));
const ListYourSpace = lazy(() => import("./pages/ListYourSpace"));
const Privacy = lazy(() => import("./pages/Privacy"));
const About = lazy(() => import("./pages/About"));
const HowItWorks = lazy(() => import("./pages/HowItWorks"));
const Messages = lazy(() => import("./pages/Messages"));
const Terms = lazy(() => import("./pages/Terms"));
const Help = lazy(() => import("./pages/Help"));
const NotFound = lazy(() => import("./pages/NotFound"));
const MyBookings = lazy(() => import("./pages/MyBookings"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));

const GuestOnly = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  return user ? <Navigate to="/" replace /> : <>{children}</>;
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const seoAreaSlugs = new Set(["gachibowli", "madhapur", "kukatpally", "hitech-city", "kondapur", "banjara-hills", "financial-district", "nanakramguda", "jubilee-hills", "manikonda", "miyapur", "ameerpet", "begumpet", "secunderabad", "kondapur-extension", "raidurg"]);

const ParkingRoute = () => {
  const { id } = useParams();
  return id && seoAreaSlugs.has(id) ? <AreaParkingPage /> : <ParkingDetail />;
};

const PageLoader = () => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-4">
    <BrandMark size="lg" />
    <Loader2 className="h-5 w-5 animate-spin text-primary" />
  </div>
);

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <PushManager />
            <PageVisitTracker />
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<Home />} />
                <Route path="/welcome" element={<GuestOnly><Landing /></GuestOnly>} />
                <Route path="/home" element={<Index />} />
                <Route path="/auth" element={<GuestOnly><Auth /></GuestOnly>} />
                <Route path="/login" element={<GuestOnly><Auth /></GuestOnly>} />
                <Route path="/signup" element={<GuestOnly><Auth /></GuestOnly>} />
                <Route path="/search" element={<Search />} />
                <Route path="/map" element={<MapExplore />} />
                <Route path="/parking/:id" element={<ParkingRoute />} />
                <Route path="/list-your-space" element={<ListYourSpace />} />
                <Route path="/how-it-works" element={<HowItWorks />} />
                <Route path="/about" element={<About />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/help" element={<Help />} />
                <Route path="/support" element={<Help />} />
                <Route path="/event-parking/register" element={<EventParkingRegister />} />
                <Route path="/reset-password" element={<ResetPassword />} />

                {/* Protected Routes */}
                <Route path="/select-role" element={<ProtectedRoute><SelectRole /></ProtectedRoute>} />
                <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/bookings" element={<ProtectedRoute><MyBookings /></ProtectedRoute>} />
                <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
                <Route path="/owner/dashboard" element={<ProtectedRoute><OwnerDashboard /></ProtectedRoute>} />
                <Route path="/owner/spaces/new" element={<ProtectedRoute><AddParkingSpace /></ProtectedRoute>} />

                {/* Admin Routes */}
                <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="overview" /></ProtectedRoute>} />
                <Route path="/admin/analytics" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="analytics" /></ProtectedRoute>} />
                <Route path="/admin/spaces" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="spaces" /></ProtectedRoute>} />
                <Route path="/admin/places" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="places" /></ProtectedRoute>} />
                <Route path="/admin/users" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="users" /></ProtectedRoute>} />
                <Route path="/admin/bookings" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="bookings" /></ProtectedRoute>} />
                <Route path="/admin/cities" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="cities" /></ProtectedRoute>} />
                <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard defaultTab="settings" /></ProtectedRoute>} />
                <Route path="/admin/support" element={<ProtectedRoute allowedRoles={["admin"]}><SupportTickets /></ProtectedRoute>} />
                <Route path="/admin/event-parking-partners" element={<ProtectedRoute allowedRoles={["admin"]}><EventParkingPartnerReview /></ProtectedRoute>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
