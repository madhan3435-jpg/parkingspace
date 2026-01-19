-- Add is_available column to parking_spaces for visibility control
ALTER TABLE public.parking_spaces 
ADD COLUMN IF NOT EXISTS is_available boolean DEFAULT true;

-- Add owner_phone column to parking_spaces
ALTER TABLE public.parking_spaces 
ADD COLUMN IF NOT EXISTS owner_phone text;

-- Create messages table for in-app chat
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL,
  receiver_id uuid NOT NULL,
  parking_space_id uuid REFERENCES public.parking_spaces(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS on messages
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Users can view messages they sent or received
CREATE POLICY "Users can view own messages"
ON public.messages
FOR SELECT
USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

-- Users can send messages
CREATE POLICY "Users can send messages"
ON public.messages
FOR INSERT
WITH CHECK (auth.uid() = sender_id);

-- Users can update messages they received (mark as read)
CREATE POLICY "Users can mark messages as read"
ON public.messages
FOR UPDATE
USING (auth.uid() = receiver_id);

-- Create index for faster queries
CREATE INDEX idx_messages_sender ON public.messages(sender_id);
CREATE INDEX idx_messages_receiver ON public.messages(receiver_id);
CREATE INDEX idx_messages_parking_space ON public.messages(parking_space_id);

-- Create unique constraint to prevent duplicate parking listings at same location by same user
-- Using a function to round coordinates to 4 decimal places (~11m precision)
CREATE UNIQUE INDEX idx_unique_parking_location 
ON public.parking_spaces (owner_id, ROUND(latitude::numeric, 4), ROUND(longitude::numeric, 4))
WHERE status != 'rejected';

-- Enable realtime for messages table
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;