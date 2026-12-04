export type Profile = {
  display_name: string;
  location_id: string;
};

export type ViewerProfile = Profile & {
  role: 'user' | 'moderator' | 'admin';
  is_banned: boolean;
  posting_limited_until?: string | null;
};
