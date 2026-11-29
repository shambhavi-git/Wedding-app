export type Room = {
  id: string;
  kind: "announcements" | "admins" | "group";
  name: string;
  posting: "everyone" | "admins";
  members: number;
  last_body: string | null;
  last_sender: string | null;
  last_at: string | null;
};

export type ChatMessage = { id: string; sender_id: string; sender_name: string; body: string; created_at: string; mine: boolean };

/** When you last opened a room (this device), for the "new messages" dot. */
export const seenKey = (room: string) => `jh:chat-seen:${room}`;
