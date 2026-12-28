/**
 * Single source of truth for official Thiên Mệnh AI social channels.
 * Preserves exact verified URLs and bilingual metadata across UI & SEO schema.
 */

export type SocialChannelId = 'facebook' | 'tiktok';

export interface SocialChannel {
  id: SocialChannelId;
  name: string;
  handle: string;
  url: string;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  ctaVi: string;
  ctaEn: string;
  ariaLabelVi: string;
  ariaLabelEn: string;
}

export const SOCIAL_CHANNELS: readonly SocialChannel[] = [
  {
    id: 'facebook',
    name: 'Facebook',
    handle: 'Thiên Mệnh AI',
    url: 'https://www.facebook.com/share/1FibbW7cXN/',
    labelVi: 'Trang Facebook chính thức',
    labelEn: 'Official Facebook Page',
    descriptionVi:
      'Cập nhật bài viết chiêm nghiệm, giải đáp trực tiếp và trao đổi cùng cộng đồng.',
    descriptionEn:
      'Read reflective essays, Q&A discussions, and official platform updates.',
    ctaVi: 'Theo dõi trên Facebook',
    ctaEn: 'Follow on Facebook',
    ariaLabelVi: 'Mở trang Facebook chính thức của Thiên Mệnh AI (tab mới)',
    ariaLabelEn: 'Open official Facebook page (new tab)',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    handle: '@huyenphongphatdao',
    url: 'https://www.tiktok.com/@huyenphongphatdao?_r=1&_t=ZS-9CaiyNoiiEI',
    labelVi: 'Kênh TikTok @huyenphongphatdao',
    labelEn: 'TikTok @huyenphongphatdao',
    descriptionVi:
      'Video ngắn dễ hiểu mỗi ngày về triết lý sống, Phật đạo và trí tuệ Đông phương.',
    descriptionEn:
      'Short daily reflections on mindful living, Buddhist wisdom, and Eastern philosophy.',
    ctaVi: 'Xem kênh TikTok',
    ctaEn: 'Visit TikTok Channel',
    ariaLabelVi: 'Mở kênh TikTok @huyenphongphatdao (tab mới)',
    ariaLabelEn: 'Open TikTok channel @huyenphongphatdao (new tab)',
  },
] as const;

export function getSocialSameAsUrls(): string[] {
  return SOCIAL_CHANNELS.map((c) => c.url);
}
