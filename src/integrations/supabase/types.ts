export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      areas: {
        Row: {
          city_id: string
          created_at: string
          id: string
          name: string
        }
        Insert: {
          city_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          city_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "areas_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          amount: number
          billed_minutes: number | null
          checked_in_at: string | null
          checked_out_at: string | null
          created_at: string
          end_time: string
          fee_percent: number
          hourly_total: number | null
          hours: number
          id: string
          is_free: boolean
          parking_space_id: string
          paid_at: string | null
          payment_id: string | null
          platform_fee: number | null
          qr_code: string | null
          start_time: string
          status: Database["public"]["Enums"]["booking_status"]
          total_amount: number
          updated_at: string
          user_id: string
          vehicle_count: number
          vehicle_id: string | null
        }
        Insert: {
          amount: number
          billed_minutes?: number | null
          checked_in_at?: string | null
          checked_out_at?: string | null
          created_at?: string
          end_time: string
          fee_percent?: number
          hourly_total?: number | null
          hours: number
          id?: string
          is_free?: boolean
          parking_space_id: string
          paid_at?: string | null
          payment_id?: string | null
          platform_fee?: number | null
          qr_code?: string | null
          start_time: string
          status?: Database["public"]["Enums"]["booking_status"]
          total_amount: number
          updated_at?: string
          user_id: string
          vehicle_count?: number
          vehicle_id?: string | null
        }
        Update: {
          amount?: number
          billed_minutes?: number | null
          checked_in_at?: string | null
          checked_out_at?: string | null
          created_at?: string
          end_time?: string
          fee_percent?: number
          hourly_total?: number | null
          hours?: number
          id?: string
          is_free?: boolean
          parking_space_id?: string
          paid_at?: string | null
          payment_id?: string | null
          platform_fee?: number | null
          qr_code?: string | null
          start_time?: string
          status?: Database["public"]["Enums"]["booking_status"]
          total_amount?: number
          updated_at?: string
          user_id?: string
          vehicle_count?: number
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      cities: {
        Row: {
          created_at: string
          id: string
          is_active: boolean | null
          name: string
          state: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          name: string
          state: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          name?: string
          state?: string
        }
        Relationships: []
      }
      favorite_spaces: {
        Row: {
          created_at: string
          id: string
          parking_space_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          parking_space_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parking_space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_spaces_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorite_spaces_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces_public"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          created_at: string | null
          id: string
          is_read: boolean | null
          parking_space_id: string | null
          receiver_id: string
          sender_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          parking_space_id?: string | null
          receiver_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          parking_space_id?: string | null
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces_public"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string | null
          data: Json | null
          id: string
          is_read: boolean | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          data?: Json | null
          id?: string
          is_read?: boolean | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          data?: Json | null
          id?: string
          is_read?: boolean | null
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      page_visits: {
        Row: {
          created_at: string | null
          id: string
          ip_address: string | null
          page_path: string
          referrer: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          ip_address?: string | null
          page_path: string
          referrer?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          ip_address?: string | null
          page_path?: string
          referrer?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      parking_spaces: {
        Row: {
          address: string
          amenities: string[] | null
          area_id: string | null
          available_slots: number
          bike_capacity: number | null
          bike_rate: number | null
          car_capacity: number | null
          car_rate: number | null
          city_id: string
          created_at: string
          description: string | null
          has_cctv: boolean | null
          has_ev_charging: boolean | null
          heavy_vehicle_capacity: number | null
          heavy_vehicle_rate: number | null
          hourly_rate: number
          id: string
          images: string[] | null
          is_available: boolean | null
          is_covered: boolean | null
          latitude: number
          longitude: number
          max_hourly_rate: number | null
          min_hourly_rate: number | null
          name: string
          operating_hours_end: string | null
          operating_hours_start: string | null
          owner_id: string
          owner_phone: string | null
          parking_category: string | null
          parking_type: Database["public"]["Enums"]["parking_type"] | null
          status: Database["public"]["Enums"]["parking_space_status"]
          total_slots: number
          updated_at: string
        }
        Insert: {
          address: string
          amenities?: string[] | null
          area_id?: string | null
          available_slots?: number
          bike_capacity?: number | null
          bike_rate?: number | null
          car_capacity?: number | null
          car_rate?: number | null
          city_id: string
          created_at?: string
          description?: string | null
          has_cctv?: boolean | null
          has_ev_charging?: boolean | null
          heavy_vehicle_capacity?: number | null
          heavy_vehicle_rate?: number | null
          hourly_rate: number
          id?: string
          images?: string[] | null
          is_available?: boolean | null
          is_covered?: boolean | null
          latitude: number
          longitude: number
          max_hourly_rate?: number | null
          min_hourly_rate?: number | null
          name: string
          operating_hours_end?: string | null
          operating_hours_start?: string | null
          owner_id: string
          owner_phone?: string | null
          parking_category?: string | null
          parking_type?: Database["public"]["Enums"]["parking_type"] | null
          status?: Database["public"]["Enums"]["parking_space_status"]
          total_slots?: number
          updated_at?: string
        }
        Update: {
          address?: string
          amenities?: string[] | null
          area_id?: string | null
          available_slots?: number
          bike_capacity?: number | null
          bike_rate?: number | null
          car_capacity?: number | null
          car_rate?: number | null
          city_id?: string
          created_at?: string
          description?: string | null
          has_cctv?: boolean | null
          has_ev_charging?: boolean | null
          heavy_vehicle_capacity?: number | null
          heavy_vehicle_rate?: number | null
          hourly_rate?: number
          id?: string
          images?: string[] | null
          is_available?: boolean | null
          is_covered?: boolean | null
          latitude?: number
          longitude?: number
          max_hourly_rate?: number | null
          min_hourly_rate?: number | null
          name?: string
          operating_hours_end?: string | null
          operating_hours_start?: string | null
          owner_id?: string
          owner_phone?: string | null
          parking_category?: string | null
          parking_type?: Database["public"]["Enums"]["parking_type"] | null
          status?: Database["public"]["Enums"]["parking_space_status"]
          total_slots?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parking_spaces_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parking_spaces_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_verifications: {
        Row: {
          created_at: string | null
          expires_at: string
          id: string
          otp_code: string
          phone: string
          user_id: string
          verified: boolean | null
        }
        Insert: {
          created_at?: string | null
          expires_at: string
          id?: string
          otp_code: string
          phone: string
          user_id: string
          verified?: boolean | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string
          id?: string
          otp_code?: string
          phone?: string
          user_id?: string
          verified?: boolean | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          blocked_at: string | null
          blocked_until: string | null
          blocked_reason: string | null
          closed_at: string | null
          created_at: string
          date_of_birth: string | null
          city: string | null
          state: string | null
          email: string | null
          full_name: string | null
          govt_id_number: string | null
          govt_id_type: string | null
          govt_id_verified: boolean | null
          id: string
          is_blocked: boolean | null
          is_first_login: boolean | null
          phone: string | null
          phone_verified: boolean | null
          preferred_role: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          blocked_at?: string | null
          blocked_until?: string | null
          blocked_reason?: string | null
          closed_at?: string | null
          created_at?: string
          date_of_birth?: string | null
          city?: string | null
          state?: string | null
          email?: string | null
          full_name?: string | null
          govt_id_number?: string | null
          govt_id_type?: string | null
          govt_id_verified?: boolean | null
          id?: string
          is_blocked?: boolean | null
          is_first_login?: boolean | null
          phone?: string | null
          phone_verified?: boolean | null
          preferred_role?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          date_of_birth?: string | null
          blocked_at?: string | null
          blocked_until?: string | null
          blocked_reason?: string | null
          closed_at?: string | null
          created_at?: string
          city?: string | null
          state?: string | null
          email?: string | null
          full_name?: string | null
          govt_id_number?: string | null
          govt_id_type?: string | null
          govt_id_verified?: boolean | null
          id?: string
          is_blocked?: boolean | null
          is_first_login?: boolean | null
          phone?: string | null
          phone_verified?: boolean | null
          preferred_role?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          code: string
          created_at: string
          current_uses: number | null
          discount_amount: number | null
          discount_percent: number | null
          id: string
          is_active: boolean | null
          max_uses: number | null
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          code: string
          created_at?: string
          current_uses?: number | null
          discount_amount?: number | null
          discount_percent?: number | null
          id?: string
          is_active?: boolean | null
          max_uses?: number | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          current_uses?: number | null
          discount_amount?: number | null
          discount_percent?: number | null
          id?: string
          is_active?: boolean | null
          max_uses?: number | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          id: string
          parking_space_id: string
          rating: number
          user_id: string
        }
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          id?: string
          parking_space_id: string
          rating: number
          user_id: string
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          parking_space_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "owner_bookings_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces_public"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          created_at: string
          description: string
          id: string
          priority: string | null
          status: string | null
          subject: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          priority?: string | null
          status?: string | null
          subject: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          priority?: string | null
          status?: string | null
          subject?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          booking_id: string | null
          created_at: string
          id: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          status: string | null
          type: string
          user_id: string | null
        }
        Insert: {
          amount: number
          booking_id?: string | null
          created_at?: string
          id?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string | null
          type: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          booking_id?: string | null
          created_at?: string
          id?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: string | null
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "owner_bookings_view"
            referencedColumns: ["id"]
          },
        ]
      }
      user_activity_log: {
        Row: {
          action: string
          created_at: string | null
          id: string
          metadata: Json | null
          resource_id: string | null
          resource_type: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          id?: string
          metadata?: Json | null
          resource_id?: string | null
          resource_type?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          id?: string
          metadata?: Json | null
          resource_id?: string | null
          resource_type?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_warnings: {
        Row: {
          admin_id: string
          created_at: string | null
          id: string
          is_read: boolean | null
          severity: string | null
          user_id: string
          warning_message: string
        }
        Insert: {
          admin_id: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          severity?: string | null
          user_id: string
          warning_message: string
        }
        Update: {
          admin_id?: string
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          severity?: string | null
          user_id?: string
          warning_message?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          created_at: string
          id: string
          is_default: boolean | null
          user_id: string
          vehicle_name: string | null
          vehicle_number: string
          vehicle_type: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean | null
          user_id: string
          vehicle_name?: string | null
          vehicle_number: string
          vehicle_type?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean | null
          user_id?: string
          vehicle_name?: string | null
          vehicle_number?: string
          vehicle_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      owner_bookings_view: {
        Row: {
          amount: number | null
          created_at: string | null
          end_time: string | null
          hours: number | null
          id: string | null
          owner_id: string | null
          parking_space_id: string | null
          qr_code: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["booking_status"] | null
          updated_at: string | null
          user_id: string | null
          vehicle_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_parking_space_id_fkey"
            columns: ["parking_space_id"]
            isOneToOne: false
            referencedRelation: "parking_spaces_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      parking_spaces_public: {
        Row: {
          address: string | null
          amenities: string[] | null
          available_slots: number | null
          bike_capacity: number | null
          car_capacity: number | null
          city_id: string | null
          created_at: string | null
          description: string | null
          has_cctv: boolean | null
          has_ev_charging: boolean | null
          hourly_rate: number | null
          id: string | null
          images: string[] | null
          is_available: boolean | null
          is_covered: boolean | null
          latitude: number | null
          longitude: number | null
          max_hourly_rate: number | null
          min_hourly_rate: number | null
          name: string | null
          operating_hours_end: string | null
          operating_hours_start: string | null
          parking_category: string | null
          parking_type: Database["public"]["Enums"]["parking_type"] | null
          status: Database["public"]["Enums"]["parking_space_status"] | null
          total_slots: number | null
          updated_at: string | null
        }
        Insert: {
          address?: string | null
          amenities?: string[] | null
          available_slots?: number | null
          bike_capacity?: number | null
          car_capacity?: number | null
          city_id?: string | null
          created_at?: string | null
          description?: string | null
          has_cctv?: boolean | null
          has_ev_charging?: boolean | null
          hourly_rate?: number | null
          id?: string | null
          images?: string[] | null
          is_available?: boolean | null
          is_covered?: boolean | null
          latitude?: number | null
          longitude?: number | null
          max_hourly_rate?: number | null
          min_hourly_rate?: number | null
          name?: string | null
          operating_hours_end?: string | null
          operating_hours_start?: string | null
          parking_category?: string | null
          parking_type?: Database["public"]["Enums"]["parking_type"] | null
          status?: Database["public"]["Enums"]["parking_space_status"] | null
          total_slots?: number | null
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          amenities?: string[] | null
          available_slots?: number | null
          bike_capacity?: number | null
          car_capacity?: number | null
          city_id?: string | null
          created_at?: string | null
          description?: string | null
          has_cctv?: boolean | null
          has_ev_charging?: boolean | null
          hourly_rate?: number | null
          id?: string | null
          images?: string[] | null
          is_available?: boolean | null
          is_covered?: boolean | null
          latitude?: number | null
          longitude?: number | null
          max_hourly_rate?: number | null
          min_hourly_rate?: number | null
          name?: string | null
          operating_hours_end?: string | null
          operating_hours_start?: string | null
          parking_category?: string | null
          parking_type?: Database["public"]["Enums"]["parking_type"] | null
          status?: Database["public"]["Enums"]["parking_space_status"] | null
          total_slots?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parking_spaces_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_verifications_safe: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string | null
          phone: string | null
          user_id: string | null
          verified: boolean | null
        }
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string | null
          phone?: string | null
          user_id?: string | null
          verified?: boolean | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string | null
          phone?: string | null
          user_id?: string | null
          verified?: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_booking: {
        Args: {
          _hours: number
          _parking_space_id: string
          _start_time?: string
          _vehicle_count?: number
          _vehicle_type?: string
        }
        Returns: string
      }
      create_phone_verification: {
        Args: { _otp_code: string; _phone: string; _user_id: string }
        Returns: boolean
      }
      get_owner_phone: { Args: { _parking_space_id: string }; Returns: string }
      get_parking_space_details: {
        Args: { _parking_id: string }
        Returns: Json
      }
      get_public_parking_spaces:
        | {
            Args: { _city_id?: string; _search_query?: string }
            Returns: {
              address: string
              amenities: string[]
              bike_capacity: number
              car_capacity: number
              city_id: string
              description: string
              has_cctv: boolean
              has_ev_charging: boolean
              id: string
              images: string[]
              is_covered: boolean
              latitude: number
              longitude: number
              name: string
              parking_category: string
              parking_type: Database["public"]["Enums"]["parking_type"]
            }[]
          }
        | {
            Args: { _city_id?: string; _limit?: number; _search_query?: string }
            Returns: {
              address: string
              amenities: string[]
              available_slots: number
              bike_capacity: number
              car_capacity: number
              city_id: string
              city_name: string
              city_state: string
              description: string
              has_cctv: boolean
              has_ev_charging: boolean
              hourly_rate: number
              id: string
              images: string[]
              is_covered: boolean
              latitude: number
              longitude: number
              name: string
              operating_hours_end: string
              operating_hours_start: string
              owner_id: string
              owner_phone: string
              parking_category: string
              parking_type: Database["public"]["Enums"]["parking_type"]
              total_slots: number
            }[]
          }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hash_otp: { Args: { otp_code: string }; Returns: string }
      insert_payment_transaction: {
        Args: {
          _amount: number
          _booking_id: string
          _razorpay_order_id?: string
          _razorpay_payment_id?: string
          _status?: string
          _type: string
          _user_id: string
        }
        Returns: string
      }
      verify_phone_otp: {
        Args: { _otp_code: string; _phone: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "driver" | "owner"
      booking_status:
        | "pending"
        | "confirmed"
        | "active"
        | "completed"
        | "cancelled"
      parking_space_status: "pending" | "approved" | "rejected" | "suspended"
      parking_type:
        | "paid"
        | "free"
        | "government"
        | "mall"
        | "hotel"
        | "highway"
        | "restaurant"
        | "others"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "driver", "owner"],
      booking_status: [
        "pending",
        "confirmed",
        "active",
        "completed",
        "cancelled",
      ],
      parking_space_status: ["pending", "approved", "rejected", "suspended"],
      parking_type: [
        "paid",
        "free",
        "government",
        "mall",
        "hotel",
        "highway",
        "restaurant",
        "others",
      ],
    },
  },
} as const
