import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Json } from "@/integrations/supabase/types";

export const useAnalytics = () => {
  const location = useLocation();
  const { user } = useAuth();

  // Track page visits
  useEffect(() => {
    const trackPageVisit = async () => {
      if (!user?.id) return;   // visits are saved for logged-in people only
      try {
        const insertData: {
          page_path: string;
          user_id?: string;
          referrer?: string;
          user_agent?: string;
        } = {
          page_path: location.pathname,
        };

        if (user?.id) insertData.user_id = user.id;
        if (document.referrer) insertData.referrer = document.referrer;
        if (navigator.userAgent) insertData.user_agent = navigator.userAgent;

        await supabase.from("page_visits").insert([insertData]);
      } catch (error) {
        // Silently fail - analytics should not break the app
        console.debug("Analytics tracking failed:", error);
      }
    };

    trackPageVisit();
  }, [location.pathname, user?.id]);

  // Function to track custom events
  const trackEvent = async (
    action: string,
    resourceType?: string,
    resourceId?: string,
    metadata?: Record<string, Json>
  ) => {
    try {
      const insertData: {
        action: string;
        user_id?: string;
        resource_type?: string;
        resource_id?: string;
        metadata?: Json;
      } = { action };
      
      if (user?.id) insertData.user_id = user.id;
      if (resourceType) insertData.resource_type = resourceType;
      if (resourceId) insertData.resource_id = resourceId;
      if (metadata) insertData.metadata = metadata;

      await supabase.from("user_activity_log").insert([insertData]);
    } catch (error) {
      console.debug("Event tracking failed:", error);
    }
  };

  return { trackEvent };
};

// Pre-defined event types for consistency
export const AnalyticsEvents = {
  // Auth events
  USER_SIGNUP: "user_signup",
  USER_LOGIN: "user_login",
  USER_LOGOUT: "user_logout",

  // Parking events
  PARKING_SEARCH: "parking_search",
  PARKING_VIEW: "parking_view",
  PARKING_BOOK: "parking_book",
  PARKING_FAVORITE: "parking_favorite",

  // Owner events
  SPACE_CREATE: "space_create",
  SPACE_UPDATE: "space_update",

  // Booking events
  BOOKING_CREATE: "booking_create",
  BOOKING_CANCEL: "booking_cancel",
  BOOKING_COMPLETE: "booking_complete",
};
