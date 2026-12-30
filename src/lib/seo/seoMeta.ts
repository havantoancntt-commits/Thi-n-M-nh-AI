import type { Language, ScreenId } from '../types';

export const CANONICAL_ORIGIN = 'https://thienmenhai.vercel.app';

export interface SeoEntry {
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  canonicalPath: string;
}

const DEFAULT_SEO: SeoEntry = {
  titleVi: 'Thiên Mệnh AI – Trí Tuệ Vận Mệnh Đông Tây | Prof.TOAN',
  titleEn: 'Thiên Mệnh AI – Omni Destiny Intelligence | Prof.TOAN',
  descriptionVi:
    'Khám phá Tử Vi, Bát Tự, Kinh Dịch, Chiêm Tinh, Big Five, Hội đồng 7 AI và Sổ cái dự báo SHA-256 minh bạch trên Thiên Mệnh AI bởi Prof.TOAN.',
  descriptionEn:
    'Unite Tử Vi, Four Pillars, I Ching, Astrology, Big Five psychology, a 7-Agent AI Council, and an immutable SHA-256 Prediction Ledger by Prof.TOAN.',
  canonicalPath: '/',
};

export const SCREEN_SEO_MAP: Partial<Record<ScreenId, SeoEntry>> = {
  landing: DEFAULT_SEO,
  dashboard: {
    titleVi: 'Nhịp Ngày & Giờ Hoàng Đạo | Thiên Mệnh AI',
    titleEn: 'Daily Cosmic Pulse & Golden Hours | Thiên Mệnh AI',
    descriptionVi:
      'Xem dòng năng lượng 24 giờ, 2 khung Giờ Hoàng Đạo cá nhân hóa, dự báo 7 ngày và xuất lịch .ics trên Thiên Mệnh AI.',
    descriptionEn:
      'Explore your 24-hour energy curve, personalized golden windows, 7-day rhythm strip, and RFC 5545 calendar export.',
    canonicalPath: '/?screen=dashboard',
  },
  synthesis: {
    titleVi: 'Tổng Hợp ODF Đa Hệ Thống | Thiên Mệnh AI',
    titleEn: 'ODF Cross-System Synthesis | Thiên Mệnh AI',
    descriptionVi:
      'Đối chiếu song song Đông – Tây và tâm lý học Big Five, tách bạch lớp biểu tượng và bằng chứng kiểm chứng.',
    descriptionEn:
      'Cross-system synthesis uniting Eastern traditions, Western charts, and Big Five traits with explicit epistemic labels.',
    canonicalPath: '/?screen=synthesis',
  },
  'tu-vi': {
    titleVi: 'Lá Số Tử Vi Đẩu Số 12 Cung | Thiên Mệnh AI',
    titleEn: 'Tử Vi 12-Palace Birth Chart | Thiên Mệnh AI',
    descriptionVi:
      'Lập lá số Tử Vi Đẩu Số 12 cung, 14 chính tinh chuẩn xác theo chuyển đổi âm lịch có kiểm thử tháng nhuận.',
    descriptionEn:
      'Deterministic 12-palace Tử Vi chart with 14 main stars grounded in leap-month-tested lunar conversion.',
    canonicalPath: '/?screen=tu-vi',
  },
  'bat-tu': {
    titleVi: 'Bát Tự Tứ Trụ & Ngũ Hành | Thiên Mệnh AI',
    titleEn: 'Bát Tự Four Pillars & Elements | Thiên Mệnh AI',
    descriptionVi:
      'Phân tích Tứ Trụ Bát Tự theo tiết khí chuẩn xác, Nhật Chủ, cân bằng Ngũ Hành và chu kỳ Đại Vận.',
    descriptionEn:
      'Solar-term-accurate Four Pillars chart showing Day Master strength, Five Elements balance, and Đại Vận cycles.',
    canonicalPath: '/?screen=bat-tu',
  },
  'kinh-dich': {
    titleVi: 'Kinh Dịch 64 Quẻ Văn Vương | Thiên Mệnh AI',
    titleEn: 'I Ching 64 King Wen Hexagrams | Thiên Mệnh AI',
    descriptionVi:
      'Tra cứu và gieo 64 quẻ Kinh Dịch Văn Vương kèm hào động, quẻ biến để chiêm nghiệm quyết định sáng suốt.',
    descriptionEn:
      'Reflect with all 64 King Wen I Ching hexagrams, changing lines, and transformed hexagram insights.',
    canonicalPath: '/?screen=kinh-dich',
  },
  physiognomy: {
    titleVi: 'Nhân Tướng Học AI Đa Góc | Thiên Mệnh AI',
    titleEn: 'AI Multi-Angle Physiognomy Studio | Thiên Mệnh AI',
    descriptionVi:
      'Hướng dẫn chụp ảnh Camera thông minh tự động căn góc hoặc tải ảnh lên để đối chiếu Tam Đình, Ngũ Quan và 12 Cung khuôn mặt theo tinh thần văn hóa Đông phương.',
    descriptionEn:
      'Smart guided multi-angle camera capture or photo upload to reflect on classical Three Zones, Five Organs, and Twelve Facial Palaces without biometric retention.',
    canonicalPath: '/?screen=physiognomy',
  },
  palmistry: {
    titleVi: 'Phân Tích Chỉ Tay Học AI | Thiên Mệnh AI',
    titleEn: 'AI Palmistry & Hand Reflection Studio | Thiên Mệnh AI',
    descriptionVi:
      'Quét 2 lòng bàn tay bằng Camera thông minh hoặc tải ảnh bảo mật trên thiết bị để xem Ngũ Hành dáng tay, 4 đường chỉ chính và 8 gò kinh điển theo tinh thần tham khảo văn hóa.',
    descriptionEn:
      'Private dual-hand camera guide or upload to explore Five-Element palm shapes, 4 major creases with an interactive SVG overlay, and 8 classical mounts.',
    canonicalPath: '/?screen=palmistry',
  },
  astrology: {
    titleVi: 'Bản Đồ Sao Chiêm Tinh Học | Thiên Mệnh AI',
    titleEn: 'Western Tropical Natal Chart | Thiên Mệnh AI',
    descriptionVi:
      'Tính tọa độ Mặt Trời, Mặt Trăng, Cung Mọc và các hành tinh theo Chiêm tinh học Nhiệt đới chuẩn xác.',
    descriptionEn:
      'Calculate Sun, Moon, Ascendant, planetary longitudes, and houses with deterministic Tropical astrology math.',
    canonicalPath: '/?screen=astrology',
  },
  numerology: {
    titleVi: 'Thần Số Học Pythagoras | Thiên Mệnh AI',
    titleEn: 'Pythagorean Numerology Chart | Thiên Mệnh AI',
    descriptionVi:
      'Khám phá chỉ số Đường Đời, Sứ Mệnh, Linh Hồn, Năm Cá Nhân và Ngày Cá Nhân theo chuẩn Pythagoras.',
    descriptionEn:
      'Compute Life Path, Expression, Soul Urge, Personal Year, and Personal Day numbers transparently.',
    canonicalPath: '/?screen=numerology',
  },
  psychology: {
    titleVi: 'Tâm Lý Học Big Five (OCEAN) | Thiên Mệnh AI',
    titleEn: 'Big Five (OCEAN) Psychology | Thiên Mệnh AI',
    descriptionVi:
      'Bài trắc nghiệm tính cách Big Five có đảo chiều điểm, kiểm tra độ trung thực và đồng ý dữ liệu Nghị định 13.',
    descriptionEn:
      'Reverse-scored Big Five personality assessment with response-validity checks and strict opt-in privacy consent.',
    canonicalPath: '/?screen=psychology',
  },
  relationships: {
    titleVi: 'Tương Hợp Synastry Đa Hệ Thống | Thiên Mệnh AI',
    titleEn: 'Dual-Chart Synastry Analysis | Thiên Mệnh AI',
    descriptionVi:
      'Phân tích tương hợp tình cảm, sự nghiệp và hợp tác bằng đối chiếu Bát Tự, Chiêm tinh và Thần số học.',
    descriptionEn:
      'Compare two charts across Eastern, Western, and numerological lenses for love, career, and partnership.',
    canonicalPath: '/?screen=relationships',
  },
  council: {
    titleVi: 'Hội Đồng 7 AI Agent Phản Biện | Thiên Mệnh AI',
    titleEn: '7-Agent AI Council Debate | Thiên Mệnh AI',
    descriptionVi:
      'Tham vấn 7 chuyên gia AI phản biện chéo, phát hiện thiên lệch xác nhận và tách bạch biểu tượng với bằng chứng.',
    descriptionEn:
      'Run structured debates across 7 specialist AI agents to surface assumptions and counter confirmation bias.',
    canonicalPath: '/?screen=council',
  },
  'timing-radar': {
    titleVi: 'Radar Nhịp Thời Gian 12 Tháng | Thiên Mệnh AI',
    titleEn: '12-Month Timing Radar | Thiên Mệnh AI',
    descriptionVi:
      'Theo dõi nhịp chu kỳ 12 tháng tới kèm mốc tiết khí và xuất trực tiếp sang Google/Apple Calendar (.ics).',
    descriptionEn:
      'Plan across the next 12 sequential months with solar terms and one-click RFC 5545 calendar export.',
    canonicalPath: '/?screen=timing-radar',
  },
  ledger: {
    titleVi: 'Sổ Cái Dự Báo SHA-256 | Thiên Mệnh AI',
    titleEn: 'SHA-256 Prediction Ledger | Thiên Mệnh AI',
    descriptionVi:
      'Khóa dự báo xác suất bằng băm SHA-256 bất biến và kiểm chứng minh bạch bằng Brier Score & chỉ số ECE.',
    descriptionEn:
      'Lock probability forecasts via immutable SHA-256 hashes and verify accuracy honestly using Brier Score.',
    canonicalPath: '/?screen=ledger',
  },
  calibration: {
    titleVi: 'Hộ Chiếu Hiệu Chuẩn Xác Suất | Thiên Mệnh AI',
    titleEn: 'Forecast Calibration Passport | Thiên Mệnh AI',
    descriptionVi:
      'Theo dõi đường cong hiệu chuẩn, khoảng tin cậy Wilson và lịch sử độ chính xác thực tế của dự báo.',
    descriptionEn:
      'Track calibration curves, Log Loss, ECE, and Wilson confidence intervals on verified prediction outcomes.',
    canonicalPath: '/?screen=calibration',
  },
  'personal-codex': {
    titleVi: 'Hiến Pháp Cá Nhân Sống | Thiên Mệnh AI',
    titleEn: 'Living Personal Codex | Thiên Mệnh AI',
    descriptionVi:
      'Văn kiện chiến lược cá nhân 5 điều luật được chưng cất từ Đông – Tây, Big Five và Sổ cái hiệu chuẩn SHA-256.',
    descriptionEn:
      'A versioned five-law personal charter uniting East–West charts, Big Five traits, and verified SHA-256 ledger calibration.',
    canonicalPath: '/?screen=personal-codex',
  },
  'decade-map': {
    titleVi: 'Bản Đồ Thế Cờ 10 Năm | Thiên Mệnh AI',
    titleEn: '10-Year Strategic Map | Thiên Mệnh AI',
    descriptionVi:
      'Mô phỏng 3 quỹ đạo chiến lược 10 năm giao thoa Đại Vận Bát Tự, chu kỳ Mộc – Thổ tinh và Thần số học.',
    descriptionEn:
      'Three-timeline 10-year simulation uniting Luck Pillars, Jupiter–Saturn cycles, and Personal Years.',
    canonicalPath: '/?screen=decade-map',
  },
  'bias-court': {
    titleVi: 'Tòa Án Thiên Kiến (Phản Biện) | Thiên Mệnh AI',
    titleEn: 'Bias Court Red-Team Council | Thiên Mệnh AI',
    descriptionVi:
      'Phản biện không nịnh cho quyết định lớn: lý do sụp đổ số 1, ngưỡng Kill-Switch và 3 việc khóa rủi ro 48 giờ.',
    descriptionEn:
      'Zero-flattery cross-examination surfacing the #1 failure mode, Kill-Switch threshold, and 48-hour risk locks.',
    canonicalPath: '/?screen=bias-court',
  },
  astrolabe: {
    titleVi: 'Thiên Cầu Cơ Khí Sống | Thiên Mệnh AI',
    titleEn: 'Interactive Precision Astrolabe | Thiên Mệnh AI',
    descriptionVi:
      'Cỗ máy chiêm tinh cơ khí tương tác hợp nhất 12 cung Tử Vi, 12 Hoàng Đạo, góc chiếu động và quá cảnh J2000.0 theo thời gian thực.',
    descriptionEn:
      'Interactive brass astrolabe uniting 12 Tử Vi palaces, Tropical Zodiac, dynamic aspects, and live J2000.0 planetary transits.',
    canonicalPath: '/?screen=astrolabe',
  },
  'life-chronicle': {
    titleVi: 'Trục Thời Gian Ký Ức | Thiên Mệnh AI',
    titleEn: 'Living Life-Arc Chronicle | Thiên Mệnh AI',
    descriptionVi:
      'Hành trình sóng cuộc đời từ năm sinh đến +10 năm, đồng bộ Đại Vận Bát Tự, cột mốc ký ức SHA-256 và Sổ cái dự báo.',
    descriptionEn:
      'Interactive life-wave chronicle syncing Luck Pillars, outer cycles, SHA-256-sealed personal milestones, and Ledger forecasts.',
    canonicalPath: '/?screen=life-chronicle',
  },
};

export function getSeoForScreen(screen: ScreenId, lang: Language): {
  title: string;
  description: string;
  canonicalUrl: string;
} {
  const entry = SCREEN_SEO_MAP[screen] ?? DEFAULT_SEO;
  const isVi = lang === 'vi';
  const queryLang = lang === 'en' ? (entry.canonicalPath.includes('?') ? '&lang=en' : '?lang=en') : '';
  return {
    title: isVi ? entry.titleVi : entry.titleEn,
    description: isVi ? entry.descriptionVi : entry.descriptionEn,
    canonicalUrl: `${CANONICAL_ORIGIN}${entry.canonicalPath}${queryLang}`,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

export function applyDocumentSeo(screen: ScreenId, lang: Language): void {
  if (typeof document === 'undefined') return;
  const { title, description, canonicalUrl } = getSeoForScreen(screen, lang);
  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);

  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', canonicalUrl);
}
