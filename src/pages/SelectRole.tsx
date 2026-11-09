import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Car, MapPin, Search, ParkingCircle, ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";

type Role = "driver" | "owner";

const SelectRole = () => {
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(true);
  
  const { user, role, setPreferredRole } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }

    // Admins and the founder go straight to the admin dashboard
    if (role === "admin") {
      navigate("/admin", { replace: true });
      return;
    }

    // Check if user already has a preferred role set (not first login)
    checkExistingRole();
  }, [user, role]);

  const checkExistingRole = async () => {
    // If user already has a role and it's not first login, redirect to appropriate dashboard
    if (role && role !== "admin") {
      // Check if first login from profile
      const { data: profile } = await (await import("@/integrations/supabase/client")).supabase
        .from("profiles")
        .select("is_first_login")
        .eq("user_id", user?.id)
        .single();
      
      if (profile && !profile.is_first_login) {
        const dashboardPath = role === "owner" ? "/owner/dashboard" : "/dashboard";
        navigate(dashboardPath);
        return;
      }
    }
    setCheckingProfile(false);
  };

  const handleSelectRole = async () => {
    if (!selectedRole) {
      toast({
        title: "Select a Role",
        description: "Please select how you want to use TheParkingSpace",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    
    const { error } = await setPreferredRole(selectedRole);
    
    if (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Welcome!",
        description: selectedRole === "owner" 
          ? "You can now list your parking spaces" 
          : "Start finding parking spots near you",
      });
      
      const dashboardPath = selectedRole === "owner" ? "/owner/dashboard" : "/dashboard";
      navigate(dashboardPath);
    }
    
    setLoading(false);
  };

  if (checkingProfile) {
    return (
      <MainLayout hideFooter>
        <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout hideFooter>
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-muted/30">
        <div className="w-full max-w-2xl">
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="h-14 w-14 bg-primary rounded-2xl flex items-center justify-center">
                <Car className="h-7 w-7 text-primary-foreground" />
              </div>
            </div>
            <h1 className="text-3xl font-bold mb-2">What would you like to do first?</h1>
            <p className="text-muted-foreground">
              One account does both. You can book parking and list your space anytime.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-4 mb-6">
            {/* Driver Option */}
            <Card 
              className={cn(
                "cursor-pointer transition-all hover:shadow-lg border-2",
                selectedRole === "driver" 
                  ? "border-primary bg-primary/5" 
                  : "border-transparent hover:border-muted-foreground/20"
              )}
              onClick={() => setSelectedRole("driver")}
            >
              <CardHeader className="text-center pb-2">
                <div className={cn(
                  "mx-auto h-16 w-16 rounded-2xl flex items-center justify-center mb-2 transition-colors",
                  selectedRole === "driver" ? "bg-primary text-primary-foreground" : "bg-muted"
                )}>
                  <Search className="h-8 w-8" />
                </div>
                <CardTitle className="flex items-center justify-center gap-2">
                  Find Parking
                  {selectedRole === "driver" && (
                    <Check className="h-5 w-5 text-primary" />
                  )}
                </CardTitle>
                <CardDescription>I'm looking for parking spots</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    Search nearby parking
                  </li>
                  <li className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-primary" />
                    Book parking spots
                  </li>
                  <li className="flex items-center gap-2">
                    <ParkingCircle className="h-4 w-4 text-primary" />
                    Manage your bookings
                  </li>
                </ul>
              </CardContent>
            </Card>

            {/* Owner Option */}
            <Card 
              className={cn(
                "cursor-pointer transition-all hover:shadow-lg border-2",
                selectedRole === "owner" 
                  ? "border-primary bg-primary/5" 
                  : "border-transparent hover:border-muted-foreground/20"
              )}
              onClick={() => setSelectedRole("owner")}
            >
              <CardHeader className="text-center pb-2">
                <div className={cn(
                  "mx-auto h-16 w-16 rounded-2xl flex items-center justify-center mb-2 transition-colors",
                  selectedRole === "owner" ? "bg-primary text-primary-foreground" : "bg-muted"
                )}>
                  <ParkingCircle className="h-8 w-8" />
                </div>
                <CardTitle className="flex items-center justify-center gap-2">
                  List Parking
                  {selectedRole === "owner" && (
                    <Check className="h-5 w-5 text-primary" />
                  )}
                </CardTitle>
                <CardDescription>I have parking space to rent</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    List your parking spaces
                  </li>
                  <li className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-primary" />
                    Manage bookings
                  </li>
                  <li className="flex items-center gap-2">
                    <ParkingCircle className="h-4 w-4 text-primary" />
                    Track earnings
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          <Button 
            size="lg" 
            className="w-full" 
            disabled={!selectedRole || loading}
            onClick={handleSelectRole}
          >
            {loading ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <ArrowRight className="mr-2 h-5 w-5" />
            )}
            {selectedRole === "owner" ? "Start with listing my space" : selectedRole === "driver" ? "Start with finding parking" : "Choose one to start"}
          </Button>
        </div>
      </div>
    </MainLayout>
  );
};

export default SelectRole;
