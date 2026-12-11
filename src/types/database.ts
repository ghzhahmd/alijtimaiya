/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * تعريفات النماذج وقواعد البيانات - منصة الاجتماعية
 * الهوية الرسمية: الاجتماعية | "حيث يلتقي الإصلاح بالتقنية، والخير بالإنسان، والرؤية بالواقع."
 */

export type PageStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';
export type PagePlacement = 'main' | 'header' | 'footer' | 'custom';
export type PageVisibility = 'public' | 'authenticated' | 'role_restricted';

export type BlockType = 
  | 'hero' 
  | 'text' 
  | 'image' 
  | 'video' 
  | 'metrics' 
  | 'cards' 
  | 'gallery' 
  | 'faq' 
  | 'table' 
  | 'map' 
  | 'partners' 
  | 'news' 
  | 'project' 
  | 'campaign' 
  | 'donation' 
  | 'form' 
  | 'cta' 
  | 'custom';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description?: string;
  logo_url?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganizationSetting {
  id: string;
  organization_id: string;
  setting_key: string;
  setting_value: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  name: string;
  slug: 'super_admin' | 'platform_manager' | 'department_head' | 'division_director' | 'read_only' | string;
  description: string;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface Permission {
  id: string;
  name: string;
  slug: string;
  module: string;
  description?: string;
  created_at?: string;
}

export interface RolePermission {
  role_id: string;
  permission_id: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  avatar_url?: string;
  organization_id?: string;
  is_active: boolean;
  last_login_at?: string;
  created_at: string;
  updated_at: string;
  roles?: Role[];
}

export interface UserRole {
  user_id: string;
  role_id: string;
}

export interface HomeSectionTitleStyle {
  text?: string;
  font?: string;
  size?: string;
  color?: string;
}

export type HomeSectionTitleKey =
  | 'news_events'
  | 'showcase'
  | 'media_podcast'
  | 'social_photos'
  | 'productive_families'
  | 'metrics'
  | 'events'
  | 'volunteering'
  | 'impact'
  | 'partners'
  | 'cta'
  | 'achievements';

export interface HomeSectionTitlesConfig {
  global_font?: string;
  global_size?: string;
  global_color?: string;
  news_events?: HomeSectionTitleStyle;
  showcase?: HomeSectionTitleStyle;
  media_podcast?: HomeSectionTitleStyle;
  social_photos?: HomeSectionTitleStyle;
  productive_families?: HomeSectionTitleStyle;
  metrics?: HomeSectionTitleStyle;
  events?: HomeSectionTitleStyle;
  volunteering?: HomeSectionTitleStyle;
  impact?: HomeSectionTitleStyle;
  partners?: HomeSectionTitleStyle;
  cta?: HomeSectionTitleStyle;
  achievements?: HomeSectionTitleStyle;
}

export interface SiteSettings {
  id: string;
  key: string;
  value: {
    name?: string;
    site_name_color?: string;
    footer_name_color?: string;
    site_name_font?: string;
    motto?: string;
    logo_url?: string;
    logo_icon_url?: string;
    primary_color?: string;
    accent_color?: string;
    bg_color?: string;
    header_bg_color?: string;
    font_family?: string;
    font_scale?: 'compact' | 'normal' | 'large';
    hero_title?: string;
    hero_title_font?: string;
    hero_title_size?: string;
    hero_title_color?: string;
    hero_subtitle?: string;
    hero_subtitle_font?: string;
    hero_subtitle_size?: string;
    hero_subtitle_color?: string;
    hero_description?: string;
    hero_description_font?: string;
    hero_description_size?: string;
    hero_description_color?: string;
    show_hero_description?: boolean;
    hero_cta_primary?: string;
    hero_cta_secondary?: string;
    hero_image_url?: string;
    hero_bg_image_url?: string;
    section_titles_style?: HomeSectionTitlesConfig;
    show_ads_banner?: boolean;
    show_hero_section?: boolean;
    show_breaking_ticker?: boolean;
    show_campaigns_bar?: boolean;
    show_featured_news_section?: boolean;
    show_news_events_section?: boolean;
    show_showcase_section?: boolean;
    show_between_ads_banner?: boolean;
    show_media_podcast_section?: boolean;
    show_media_sub_articles?: boolean;
    show_media_sub_reels?: boolean;
    show_media_sub_videos?: boolean;
    show_media_sub_infographics?: boolean;
    show_media_sub_podcast?: boolean;
    show_social_photos_section?: boolean;
    show_productive_families_section?: boolean;
    show_metrics_section?: boolean;
    show_volunteering_section?: boolean;
    show_impact_summary?: boolean;
    show_events_section?: boolean;
    show_partners_section?: boolean;
    show_cta_section?: boolean;
    show_achievements_section?: boolean;
    show_footer?: boolean;
    show_footer_text?: boolean;
    show_footer_live_counter?: boolean;
    home_sections_order?: string[];
    footer_text?: string;
    email?: string;
    phone?: string;
    address?: string;
    timezone?: string;
    locale?: string;
    meta_title?: string;
    meta_description?: string;
    og_image?: string;
    robots?: string;
    facebook_url?: string;
    twitter_url?: string;
    linkedin_url?: string;
    youtube_url?: string;
    [key: string]: unknown;
  };
  category: 'identity' | 'seo' | 'contact' | 'supabase' | 'appearance' | 'sections' | string;
  description?: string;
  updated_at: string;
}

export type CategoryModule =
  | 'pages'
  | 'media'
  | 'articles'
  | 'awareness'
  | 'news'
  | 'news_ticker'
  | 'projects'
  | 'initiatives'
  | 'campaigns'
  | 'products'
  | string;

export interface Category {
  id: string;
  name: string;
  slug: string;
  module: CategoryModule;
  description?: string;
  parent_id?: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MediaItem {
  id: string;
  title: string;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  file_extension: string;
  category_id?: string;
  tags: string[];
  alt_text?: string;
  uploaded_by?: string;
  is_archived: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Menu {
  id: string;
  name: string;
  location: 'header' | 'footer' | 'mobile' | string;
  description?: string;
  is_active: boolean;
  items?: MenuItem[];
  created_at: string;
  updated_at: string;
}

export interface MenuItem {
  id: string;
  menu_id: string;
  title: string;
  url: string;
  target: '_self' | '_blank';
  parent_id?: string;
  sort_order: number;
  is_active: boolean;
  children?: MenuItem[];
  created_at: string;
  updated_at: string;
}

export interface PageBlock {
  id: string;
  section_id: string;
  page_id: string;
  block_type: BlockType;
  title?: string;
  content: Record<string, unknown>;
  sort_order: number;
  is_visible: boolean;
  created_at: string;
  updated_at: string;
}

export interface PageSection {
  id: string;
  page_id: string;
  name: string;
  sort_order: number;
  is_visible: boolean;
  settings?: Record<string, unknown>;
  blocks: PageBlock[];
  created_at: string;
  updated_at: string;
}

export interface Page {
  id: string;
  name: string;
  slug: string;
  title: string;
  description?: string;
  featured_image?: string;
  icon?: string;
  placement: PagePlacement;
  sort_order: number;
  status: PageStatus;
  seo_title?: string;
  seo_description?: string;
  seo_keywords?: string[];
  visibility: PageVisibility;
  allowed_roles: string[];
  author_id?: string;
  published_at?: string;
  sections?: PageSection[];
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PageVersion {
  id: string;
  page_id: string;
  version_number: number;
  title: string;
  snapshot: {
    page: Page;
    sections: PageSection[];
  };
  created_by?: string;
  created_by_name?: string;
  changelog?: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id?: string;
  user_email?: string;
  user_name?: string;
  action: 'login' | 'logout' | 'create' | 'update' | 'delete' | 'publish' | 'restore' | 'change_role' | 'setting_update' | 'ban_user' | 'unban_user' | 'export' | 'import';
  entity_type: 'page' | 'menu' | 'media' | 'role' | 'setting' | 'user' | 'category' | 'auth' | 'contact_message';
  entity_id?: string;
  entity_name?: string;
  details?: Record<string, unknown>;
  status: 'success' | 'failed';
  ip_address?: string;
  created_at: string;
}

export interface ContactMessage {
  id: string;
  reference_number?: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  department?: string;
  status: 'new' | 'read' | 'in_progress' | 'replied' | 'archived';
  reply_notes?: string;
  created_at: string;
  updated_at: string;
}
