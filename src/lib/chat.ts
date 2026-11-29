import { useQuery, useQueryClient } from "@tanstack/react-query";
import { rpc } from "@/lib/rpc";

/**
 * Chat between a Space Seeker and a Space Provider, about one space
 * (update 28). One chat per Space Seeker per space. Text only.
 */
export interface ChatThread {
  space_id: string;
  space_name: string;
  space_image: string | null;
  other_id: string;
  other_name: string;
  /** true when I am the Space Provider in this chat */
  i_am_owner: boolean;
  last_text: string;
  last_at: string;
  last_from_me: boolean;
  unread: number;
}

export const MESSAGE_MAX = 500;

/** First lines a Space Seeker can tap instead of typing */
export const QUICK_LINES = [
  "Is hourly parking possible?",
  "Is weekly parking possible?",
  "Is the space free from this week?",
  "Can I come and see the space first?",
];

export const CHATS_KEY = ["my-chats"];
export const UNREAD_CHATS_KEY = ["my-unread-chats"];

/** My chats, newest first. Empty before the update 28 SQL is run. */
export const useMyChats = (enabled: boolean) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: CHATS_KEY,
    enabled,
    staleTime: 15_000,
    refetchInterval: enabled ? 30_000 : false,
    retry: false,
    queryFn: async () => {
      const { data, error } = await rpc("get_my_chats");
      if (error) throw error;
      return (data ?? []) as ChatThread[];
    },
  });
  return { chats: data ?? [], loading: isLoading, error: error ? (error as { message?: string }).message ?? "Could not load" : null, refetch };
};

/** How many chat messages are waiting for me. 0 when logged out or when it can't be read. */
export const useUnreadChats = (enabled: boolean) => {
  const { data } = useQuery({
    queryKey: UNREAD_CHATS_KEY,
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? 60_000 : false,
    retry: false,
    queryFn: async () => {
      const { data, error } = await rpc("my_unread_chats");
      return error ? 0 : Number(data ?? 0);
    },
  });
  return data ?? 0;
};

export const useInvalidateChats = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: CHATS_KEY });
    qc.invalidateQueries({ queryKey: UNREAD_CHATS_KEY });
  };
};

/** "10:42 am" today, "Yesterday", or "12 Nov" */
export const chatTime = (iso: string) => {
  const d = new Date(iso), now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
