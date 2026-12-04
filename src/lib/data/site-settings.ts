export const defaultSiteSettings = {
  read_only_mode: false, maintenance_banner_enabled: false, maintenance_banner_text_en: '',
  maintenance_banner_text_bn: '', default_language: 'en' as 'en' | 'bn', signups_open: true,
  max_images_per_post: 2, max_image_kb: 80, post_title_max: 160, post_body_max: 10000,
  comment_edit_window_minutes: 15, post_edit_window_hours: 24, replies_enabled: true, allow_post_edit: true, allow_post_delete: true
};
export type SiteSettings = typeof defaultSiteSettings;
