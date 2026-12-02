import React, { Suspense } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/contexts/AuthContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { PushManager } from "@/components/push/PushManager";
import { useAnalytics } from "@/hooks/useAnalytics";
import Home from "@/pages/Home";
import Landing from "@/pages/Landing";
import Index from "@/pages/Index";
import Auth from "@/pages/Auth";
import AreaParkingPage from "@/pages/AreaParkingPage";
import ParkingAreasIndex from "@/pages/ParkingAreasIndex";
import ListYourSpace from "@/pages/ListYourSpace";
import Privacy from "@/pages/Privacy";
import Terms from "@/pages/Terms";
import About from "@/pages/About";
import Help from "@/pages/Help";
import HowItWorks from "@/pages/HowItWorks";

const PageVisitTracker = () => { useAnalytics(); return null; };
const areaSlugs = new Set(["gachibowli", "madhapur", "kukatpally", "hitech-city", "kondapur", "banjara-hills", "financial-district", "nanakramguda", "jubilee-hills", "manikonda", "miyapur", "ameerpet", "begumpet", "secunderabad", "kondapur-extension", "raidurg"]);
const ParkingRoute = () => {
  const { id } = useParams();
  return id && areaSlugs.has(id) ? <AreaParkingPage /> : <Navigate to="/" replace />;
};

const createQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/** Render the same public React routes used by the browser app at build time. */
export function render(url: string) {
  const queryClient = createQueryClient();
  const app = (
    <AppErrorBoundary>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <MemoryRouter initialEntries={[url]}>
                <PushManager />
                <PageVisitTracker />
                <Suspense fallback={null}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/welcome" element={<Landing />} />
                    <Route path="/home" element={<Index />} />
                    <Route path="/auth" element={<Auth />} />
                    <Route path="/login" element={<Auth />} />
                    <Route path="/signup" element={<Auth />} />
                    <Route path="/parking" element={<ParkingAreasIndex />} />
                    <Route path="/parking/:id" element={<ParkingRoute />} />
                    <Route path="/list-your-space" element={<ListYourSpace />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="/terms" element={<Terms />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/help" element={<Help />} />
                    <Route path="/how-it-works" element={<HowItWorks />} />
                    <Route path="*" element={<Home />} />
                  </Routes>
                </Suspense>
              </MemoryRouter>
            </TooltipProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
  return renderToString(app);
}
