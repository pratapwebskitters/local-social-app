export const adminSections = ['dashboard', 'reports', 'posts', 'comments', 'settings',
  'flags', 'keywords', 'users', 'businesses', 'locations', 'logs'] as const;
export type AdminSection = typeof adminSections[number];
