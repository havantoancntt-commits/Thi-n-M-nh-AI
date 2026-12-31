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
      'Quét 2 lòng bàn tay bảo mật trên thiết bị để xem Ngũ Hành dáng tay, 4 đường chỉ chính và 8 gò kinh điển theo tinh thần tham khảo văn hóa.',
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
  'annual-events': {
    titleVi: 'Lịch Sự Kiện Trọng Đại & Đếm Ngược | Thiên Mệnh AI',
    titleEn: 'Annual Events & Smart Countdown | Thiên Mệnh AI',
    descriptionVi:
      'Theo dõi Lễ Tết Việt Nam, Tiết Khí, Trăng Tròn và mốc cá nhân sắp tới với đếm ngược từng giây, tự động ẩn sự kiện đã qua và xuất lịch .ics.',
    descriptionEn:
      'Track upcoming Vietnamese holidays, exact Solar Terms, Moon Phases, and personal milestones with live countdowns and .ics export.',
    canonicalPath: '/?screen=annual-events',
  },
  sanctuary: {
    titleVi: 'Buồng Cộng Hưởng Ngũ Hành 432Hz | Thiên Mệnh AI',
    titleEn: 'Five-Element Resonance Sanctuary 432Hz | Thiên Mệnh AI',
    descriptionVi:
      'Không gian âm thanh Ngũ Âm 432Hz và hình học thiêng đồng bộ nhịp thở, tinh chỉnh từ Dụng Thần Bát Tự, Tiết Khí và Nhịp Ngày của bạn.',
    descriptionEn:
      'Real-time procedural 432Hz soundscape and breathing sacred geometry aligned to your balancing element, Solar Term, and daily rhythm.',
    canonicalPath: '/?screen=sanctuary',
  },
  'pattern-radar': {
    titleVi: 'Radar Quy Luật Cá Nhân | Thiên Mệnh AI',
    titleEn: 'Personal Pattern Radar | Thiên Mệnh AI',
    descriptionVi:
      'Phân tích chu kỳ năng lượng thật từ Nhịp Ngày, Gương Quyết Định và Buồng Cộng Hưởng theo thứ, tuần trăng và Can Ngày.',
    descriptionEn:
      'Synthesize real logs from Daily Pulse, Decision Mirror, and Sanctuary against weekdays, lunar phases, and day stems.',
    canonicalPath: '/?screen=pattern-radar',
  },
  'meridian-atlas': {
    titleVi: 'Bản Đồ Địa – Khí Toàn Cầu | Thiên Mệnh AI',
    titleEn: 'Global Meridian Atlas | Thiên Mệnh AI',
    descriptionVi:
      'Tính giờ Mặt Trời thật theo kinh độ, bình minh, hoàng hôn, phương hướng Bát Trạch và kinh tuyến thiên văn MC/IC cho 18 thành phố.',
    descriptionEn:
      'True Solar Time by longitude, sunrise/sunset, Eight Mansions bearings, and natal Astrocartography MC/IC lines across 18 global cities.',
    canonicalPath: '/?screen=meridian-atlas',
  },
  'solar-compass': {
    titleVi: 'La Bàn AR & Giờ Mặt Trời Thực | Thiên Mệnh AI',
    titleEn: 'AR Compass & True Solar Time | Thiên Mệnh AI',
    descriptionVi:
      'La bàn AR và đồng hồ Giờ Mặt Trời thực theo GPS: xem hướng nắng, bình minh, hoàng hôn, góc chống lóa và hướng Bát Trạch ngay trên máy.',
    descriptionEn:
      'Live GPS True Solar Time and Camera AR compass with sun path arc, glare advice, circadian light cues, and Eight Mansions sectors on-device.',
    canonicalPath: '/?screen=solar-compass',
  },
  'bio-pulse': {
    titleVi: 'Cảm Biến Nhịp Tim Quang Học rPPG | Thiên Mệnh AI',
    titleEn: 'Optical Pulse & Calm Sensor | Thiên Mệnh AI',
    descriptionVi:
      'Đo nhịp tim ước tính và chỉ số tĩnh tại bằng camera sau ngay trên thiết bị, tự động đồng bộ nhịp thở phù hợp với Buồng Cộng Hưởng Ngũ Hành.',
    descriptionEn:
      'On-device camera optical pulse and calm readiness estimator that syncs your ideal breathing cadence directly into the Resonance Sanctuary.',
    canonicalPath: '/?screen=bio-pulse',
  },
  'sky-dome': {
    titleVi: 'Vòm Sao Thực Tại AR & Góc Chiếu Transit | Thiên Mệnh AI',
    titleEn: 'AR Sky Dome & Live Natal Transits | Thiên Mệnh AI',
    descriptionVi:
      'Chiếu chính xác vị trí Mặt Trời, Mặt Trăng, 5 hành tinh cổ điển và 12 cung Hoàng Đạo lên bầu trời thực tại GPS, kèm góc chiếu lên Bản đồ sao gốc.',
    descriptionEn:
      'Live astronomical sky dome over your GPS coordinates with AR camera projection and active planetary transits to your natal chart.',
    canonicalPath: '/?screen=sky-dome',
  },
  'element-lens': {
    titleVi: 'Thấu Kính Ngũ Hành — Quét Phổ Màu | Thiên Mệnh AI',
    titleEn: 'Five-Element Lens & Palette Harmony | Thiên Mệnh AI',
    descriptionVi:
      'Phân tích 3 gam màu chủ đạo từ camera hoặc ảnh ngay trên thiết bị, đối chiếu Dụng Thần Bát Tự và gợi ý 1 màu nhấn cân bằng tinh tế.',
    descriptionEn:
      'Extract dominant hues on-device from camera or photo, score Five-Element harmony with your chart, and discover one balancing accent swatch.',
    canonicalPath: '/?screen=element-lens',
  },
  auth: {
    titleVi: 'Đăng Nhập Tài Khoản | Thiên Mệnh AI',
    titleEn: 'Sign In & Account Sync | Thiên Mệnh AI',
    descriptionVi:
      'Đăng nhập an toàn bằng Google hoặc Email để đồng bộ lá số, hồ sơ tâm lý và Sổ cái dự báo bất biến trên Thiên Mệnh AI.',
    descriptionEn:
      'Sign in securely with Google or Email to sync charts, psychological profiles, and immutable SHA-256 forecasts.',
    canonicalPath: '/?screen=auth',
  },
  profile: {
    titleVi: 'Hồ Sơ Cá Nhân & Mục Tiêu | Thiên Mệnh AI',
    titleEn: 'Personal Profile & Goals | Thiên Mệnh AI',
    descriptionVi:
      'Quản lý thông tin tài khoản, múi giờ, mục tiêu ưu tiên và trạng thái đồng ý dữ liệu Nghị định 13 trên Thiên Mệnh AI.',
    descriptionEn:
      'Manage account details, timezone settings, active priorities, and personal data consent on Thiên Mệnh AI.',
    canonicalPath: '/?screen=profile',
  },
  'birth-input': {
    titleVi: 'Nhập Dữ Liệu Sinh Chuẩn Xác | Thiên Mệnh AI',
    titleEn: 'Astronomical Birth Data Entry | Thiên Mệnh AI',
    descriptionVi:
      'Nhập ngày giờ sinh Dương lịch hoặc Âm lịch (kiểm tra tháng nhuận), tọa độ và múi giờ để tính toán đồng bộ Đông – Tây.',
    descriptionEn:
      'Enter Solar or Lunar birth details (with leap-month validation), coordinates, and timezone for exact chart computation.',
    canonicalPath: '/?screen=birth-input',
  },
  'birth-chart': {
    titleVi: 'Biểu Đồ & Đồ Thị Tri Thức | Thiên Mệnh AI',
    titleEn: 'Charts & Knowledge Graph | Thiên Mệnh AI',
    descriptionVi:
      'Trực quan hóa vòng tròn sao Chiêm tinh, cân bằng Ngũ Hành Bát Tự và đồ thị kết nối đa hệ thống trên Thiên Mệnh AI.',
    descriptionEn:
      'Visualize your Tropical natal wheel, Five Elements balance, and cross-system knowledge graph interactively.',
    canonicalPath: '/?screen=birth-chart',
  },
  'career-wealth': {
    titleVi: 'Tài Vận & Sự Nghiệp | Thiên Mệnh AI',
    titleEn: 'Career & Financial Reflection | Thiên Mệnh AI',
    descriptionVi:
      'Góc nhìn tham khảo kết hợp lá số, thói quen tài chính và mức kỷ luật để định hướng sự nghiệp tỉnh táo hơn.',
    descriptionEn:
      'Combine symbolic chart themes with behavioral habits and discipline to reflect thoughtfully on career and finances.',
    canonicalPath: '/?screen=career-wealth',
  },
  forecast: {
    titleVi: 'Khóa Dự Báo Xác Suất Mới | Thiên Mệnh AI',
    titleEn: 'Lock a Probability Forecast | Thiên Mệnh AI',
    descriptionVi:
      'Tạo dự báo định lượng có điều kiện, xác lập 3 kịch bản và niêm phong vào Sổ cái kiểm chứng bất biến SHA-256.',
    descriptionEn:
      'Create conditional probability forecasts with 3 scenarios and seal them into the immutable SHA-256 ledger.',
    canonicalPath: '/?screen=forecast',
  },
  report: {
    titleVi: 'Báo Cáo Tổng Hợp Master | Thiên Mệnh AI',
    titleEn: 'Master Synthesis Report | Thiên Mệnh AI',
    descriptionVi:
      'Xuất bản báo cáo tổng hợp đa hệ thống sạch đẹp sẵn sàng in ấn hoặc lưu PDF kèm đầy đủ nhãn nhận thức luận.',
    descriptionEn:
      'View and print your complete multi-system synthesis report with explicit epistemic classifications and verification stats.',
    canonicalPath: '/?screen=report',
  },
  settings: {
    titleVi: 'Cài Đặt & Quyền Riêng Tư | Thiên Mệnh AI',
    titleEn: 'Settings & Privacy Controls | Thiên Mệnh AI',
    descriptionVi:
      'Kiểm soát ngôn ngữ, quyền riêng tư theo Nghị định 13/2023, xuất hoặc xóa toàn bộ dữ liệu cá nhân minh bạch.',
    descriptionEn:
      'Control language preferences, data processing consent, and full account privacy options transparently.',
    canonicalPath: '/?screen=settings',
  },
  admin: {
    titleVi: 'Bảng Điều Khiển Quản Trị | Thiên Mệnh AI',
    titleEn: 'System Admin Console | Thiên Mệnh AI',
    descriptionVi:
      'Khu vực quản trị hệ thống, giám sát vận hành và trạng thái dịch vụ dành riêng cho quản trị viên Thiên Mệnh AI.',
    descriptionEn:
      'Protected system administration console for monitoring operations and service health on Thiên Mệnh AI.',
    canonicalPath: '/?screen=admin',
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
