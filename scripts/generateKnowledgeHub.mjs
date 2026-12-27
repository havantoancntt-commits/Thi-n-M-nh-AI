/**
 * Generates static, crawl-ready, museum-grade SEO Knowledge Hub pages under /public/cam-nang/.
 * Run: node scripts/generateKnowledgeHub.mjs
 *
 * Each page is 100% pre-rendered semantic HTML with Schema.org Article + BreadcrumbList + FAQPage,
 * OpenGraph 1200x630 cards, canonical URLs, internal cross-links, and direct CTAs into the live app.
 */

import fs from 'fs';
import path from 'path';

const ORIGIN = 'https://thienmenhai.vercel.app';
const UPDATED = '2026-12-27';
const OG_IMAGE = `${ORIGIN}/og-share-card.jpg`;
const VERIFY_TOKEN = 'lgqsd2fEX-HP1zisTVHuQPJ6W-i9Lm8ZXJVuhRygQ2c';
const OUT_ROOT = path.resolve('public/cam-nang');

const GUIDES = [
  {
    slug: 'tu-vi-dau-so',
    title: 'Tử Vi Đẩu Số: 12 Cung & 14 Chính Tinh | Thiên Mệnh AI',
    h1: 'Tử Vi Đẩu Số: Hiểu Đúng 12 Cung & 14 Chính Tinh',
    description:
      'Hướng dẫn đọc lá số Tử Vi Đẩu Số chuẩn xác: ý nghĩa 12 cung, 14 chính tinh, chuyển đổi âm lịch tháng nhuận và cách ứng dụng tỉnh thức.',
    eyebrow: 'Hệ thống Phương Đông · SYMBOLIC',
    readingTime: '6 phút đọc',
    appUrl: '/?screen=tu-vi',
    appCta: 'Lập lá số Tử Vi miễn phí',
    keywords: 'Tử Vi Đẩu Số, 12 cung Tử Vi, 14 chính tinh, cách xem lá số Tử Vi, Thiên Mệnh AI',
    lead: 'Tử Vi Đẩu Số là hệ thống biểu tượng cổ điển dùng 12 cung chức năng và 14 chính tinh để soi chiếu xu hướng tính cách, động lực nội tại và nhịp chu kỳ đời người. Trên Thiên Mệnh AI, mọi phép quy đổi lịch âm – dương đều được kiểm thử tự động trước khi an sao.',
    sections: [
      {
        heading: '1. Vì sao độ chính xác Âm lịch quyết định lá số?',
        body: '<p>Chỉ cần sai lệch ngày mùng 1 Tết hoặc bỏ sót <strong>tháng nhuận</strong> (ví dụ tháng 2 nhuận năm 2023 hay tháng 6 nhuận năm 2025), vị trí cung Mệnh và toàn bộ 14 chính tinh sẽ đổi khác. Công cụ của Thiên Mệnh AI dùng thuật toán thiên văn Julian Day đã kiểm thử hai chiều dương – âm lịch và ranh giới giờ sinh rõ ràng.</p>',
      },
      {
        heading: '2. Bảng tóm tắt 12 cung trong lá số Tử Vi',
        body: `<div class="table-wrap"><table><thead><tr><th>Nhóm cung</th><th>Các cung chính</th><th>Góc nhìn chiêm nghiệm</th></tr></thead><tbody>
          <tr><td><strong>Bản thân & Tư duy</strong></td><td>Mệnh, Thân, Phúc Đức</td><td>Khí chất nền tảng, hệ giá trị và nguồn lực tinh thần.</td></tr>
          <tr><td><strong>Sự nghiệp & Tài chính</strong></td><td>Quan Lộc, Tài Bạch, Thiên Di</td><td>Phong cách làm việc, cách tạo giá trị và khả năng thích ứng bên ngoài.</td></tr>
          <tr><td><strong>Quan hệ & Gia đạo</strong></td><td>Phu Thê, Huynh Đệ, Tử Tức, Phụ Mẫu, Nô Bộc</td><td>Cơ chế tương tác, ranh giới cảm xúc và cộng tác đội nhóm.</td></tr>
          <tr><td><strong>Nền tảng đời sống</strong></td><td>Điền Trạch, Tật Ách</td><td>Thói quen ổn định dài hạn và kỷ luật chăm sóc sức khỏe.</td></tr>
        </tbody></table></div>`,
      },
      {
        heading: '3. Phân nhóm 14 chính tinh để dễ nhớ',
        body: '<ul><li><strong>Nhóm Tử Vi (6 sao):</strong> Tử Vi, Thiên Cơ, Thái Dương, Vũ Khúc, Thiên Đồng, Liêm Trinh — nhấn mạnh cấu trúc, định hướng, năng lực tổ chức và đổi mới.</li><li><strong>Nhóm Thiên Phủ (8 sao):</strong> Thiên Phủ, Thái Âm, Tham Lang, Cự Môn, Thiên Tướng, Thiên Lương, Thất Sát, Phá Quân — phản ánh cách quản trị tài nguyên, cảm xúc, giao tiếp và hành động bứt phá.</li></ul>',
      },
      {
        heading: '4. Đọc Tử Vi tỉnh thức theo chuẩn ODF',
        body: '<p>Trong kiến trúc <strong>Omni Destiny Fusion (ODF)</strong> của Giáo Sư – Prof.TOAN, Tử Vi luôn được gắn nhãn <strong>SYMBOLIC</strong> (lớp biểu tượng văn hóa). Thay vì xem lá số là “định mệnh bất biến”, hãy đối chiếu nó cùng bài trắc nghiệm <strong>Big Five (OCEAN)</strong> và ghi nhận các giả thuyết thực tế vào <strong>Sổ cái SHA-256</strong> để rèn năng lực ra quyết định.</p>',
      },
    ],
    faqs: [
      {
        q: 'Không nhớ chính xác giờ sinh có lập lá số Tử Vi được không?',
        a: 'Bạn vẫn có thể xem nhanh xu hướng chung theo ngày sinh, nhưng để an đủ 12 cung chính xác nhất cần biết khung giờ sinh (mỗi canh giờ kéo dài 2 tiếng). Hệ thống luôn ghi rõ mức độ chắc chắn của giờ sinh.',
      },
      {
        q: 'Tử Vi Đẩu Số có khẳng định tương lai chắc chắn không?',
        a: 'Không. Thiên Mệnh AI xếp Tử Vi vào lớp SYMBOLIC phục vụ tự chiêm nghiệm văn hóa và tâm lý, tuyệt đối không phán đoán định mệnh hay gây lo âu.',
      },
    ],
  },
  {
    slug: 'bat-tu-tu-tru',
    title: 'Bát Tự Tứ Trụ: Nhật Chủ & Ngũ Hành | Thiên Mệnh AI',
    h1: 'Bát Tự Tứ Trụ: Cách Xem Nhật Chủ, Ngũ Hành & Tiết Khí',
    description:
      'Giải mã Bát Tự Tứ Trụ theo đúng ranh giới 24 tiết khí: trụ Năm – Tháng – Ngày – Giờ, độ vượng Nhật Chủ, Ngũ Hành và chu kỳ Đại Vận.',
    eyebrow: 'Hệ thống Phương Đông · SYMBOLIC',
    readingTime: '6 phút đọc',
    appUrl: '/?screen=bat-tu',
    appCta: 'Phân tích Bát Tự Tứ Trụ ngay',
    keywords: 'Bát Tự, Tứ Trụ, Nhật Chủ, Ngũ Hành, Tiết Khí, Đại Vận, Thiên Mệnh AI',
    lead: 'Bát Tự (Tứ Trụ) biểu diễn thời điểm sinh thành 4 trụ Thiên Can – Địa Chi: Năm, Tháng, Ngày và Giờ. Khác với nhiều công cụ tính tháng theo lịch Dương hoặc Âm thuần túy, Bát Tự chuẩn xác phải căn cứ đúng ranh giới 24 tiết khí thiên văn.',
    sections: [
      {
        heading: '1. Vì sao trụ Tháng phải tính theo Tiết Khí?',
        body: '<p>Trong Bát Tự cổ điển, năm mới bắt đầu từ <strong>Lập Xuân</strong> (kinh độ Mặt Trời 315°) và mỗi tháng đổi trụ khi sang tiết khí mới (Kinh Trập, Thanh Minh, Lập Hạ, Mang Chủng…). Việc bám sát kinh độ Mặt Trời giúp đánh giá chính xác môi trường khí hậu nâng đỡ hay tiết chế <strong>Nhật Chủ</strong>.</p>',
      },
      {
        heading: '2. Bảng ý nghĩa 4 trụ trong lá số Bát Tự',
        body: `<div class="table-wrap"><table><thead><tr><th>Trụ</th><th>Biểu tượng thời gian</th><th>Chủ đề phản chiếu</th></tr></thead><tbody>
          <tr><td><strong>Trụ Năm</strong></td><td>Lập Xuân của năm sinh</td><td>Bối cảnh xuất thân, nền tảng thế hệ và ấn tượng ban đầu.</td></tr>
          <tr><td><strong>Trụ Tháng</strong></td><td>Tiết khí tháng sinh</td><td>Môi trường trưởng thành, sự nghiệp và thế lực ngũ hành chủ đạo.</td></tr>
          <tr><td><strong>Trụ Ngày</strong></td><td>Thiên Can (Nhật Chủ) / Địa Chi</td><td>Cốt lõi bản thân (Nhật Chủ) và nhịp đồng hành thân cận.</td></tr>
          <tr><td><strong>Trụ Giờ</strong></td><td>Canh giờ sinh</td><td>Khát vọng dài hạn, sản phẩm tâm huyết và định hướng hậu vận.</td></tr>
        </tbody></table></div>`,
      },
      {
        heading: '3. Cân bằng Ngũ Hành thay vì “thiếu là xấu”',
        body: '<p>Năm hành <strong>Mộc – Hỏa – Thổ – Kim – Thủy</strong> đại diện cho 5 trạng thái năng lượng vận hành (sinh trưởng, lan tỏa, ổn định, kết tinh, lưu chuyển). Mục tiêu không phải sợ hành thiếu, mà nhận ra thói quen cân bằng phù hợp trong giao tiếp, nhịp làm việc và nghỉ ngơi.</p>',
      },
      {
        heading: '4. Từ lý thuyết đến nhịp hành động hàng ngày',
        body: '<p>Thiên Mệnh AI kết nối Nhật Chủ Bát Tự của bạn trực tiếp với <strong>Bản tin & Nhịp ngày 24h</strong> để xác định Thập Thần từng ngày, 2 khung <strong>Giờ Hoàng Đạo</strong> và Radar nhịp thời gian 12 tháng tới kèm xuất lịch Google/Apple Calendar (<code>.ics</code>).</p>',
      },
    ],
    faqs: [
      {
        q: 'Bát Tự có khác Tử Vi Đẩu Số không?',
        a: 'Có. Tử Vi dùng 12 cung và hệ thống sao trên nền Âm lịch; Bát Tự dùng 8 chữ Can–Chi của 4 trụ theo tiết khí Mặt Trời và phân tích tương sinh tương khắc Ngũ Hành. Kết hợp cả hai giúp góc nhìn phong phú và khách quan hơn.',
      },
      {
        q: 'Nhật Chủ Vượng hay Nhược nói lên điều gì?',
        a: 'Đây chỉ là chỉ số tượng trưng ước lượng mức độ hỗ trợ từ tiết khí và các hành đồng sinh/khắc — không phải thước đo “tốt” hay “xấu” hay thành công tài chính.',
      },
    ],
  },
  {
    slug: 'kinh-dich-64-que',
    title: 'Kinh Dịch 64 Quẻ Văn Vương & Hào Động | Thiên Mệnh AI',
    h1: 'Kinh Dịch 64 Quẻ Văn Vương: Hào Động & Quẻ Biến',
    description:
      'Tìm hiểu cấu trúc Bát Quái, 64 quẻ Kinh Dịch Văn Vương, cách đọc hào động – quẻ biến và ứng dụng chiêm nghiệm quyết định hiện đại.',
    eyebrow: 'Triết học Biến dịch · SYMBOLIC',
    readingTime: '5 phút đọc',
    appUrl: '/?screen=kinh-dich',
    appCta: 'Gieo & tra cứu 64 quẻ Kinh Dịch',
    keywords: 'Kinh Dịch 64 quẻ, quẻ Văn Vương, hào động, quẻ biến, Bát Quái, Thiên Mệnh AI',
    lead: 'Kinh Dịch là tác phẩm triết học phương Đông cổ xưa nghiên cứu quy luật vận động và chuyển hóa của mọi tình huống thông qua 8 quẻ đơn (Bát Quái) tổ hợp thành 64 quẻ kép (Văn Vương).',
    sections: [
      {
        heading: '1. Cấu trúc 64 quẻ: Nội quái, Ngoại quái & 6 hào',
        body: '<p>Mỗi quẻ kép gồm <strong>6 hào</strong> xếp từ dưới lên trên: 3 hào dưới là <strong>Nội quái</strong> (trạng thái bên trong, nội lực hiện tại) và 3 hào trên là <strong>Ngoại quái</strong> (bối cảnh bên ngoài, môi trường tác động). Việc ghép 8 × 8 quẻ đơn tạo thành đúng <strong>64 hình thái biến đổi</strong> độc nhất.</p>',
      },
      {
        heading: '2. Ý nghĩa của Hào Động & Quẻ Biến',
        body: '<ul><li><strong>Quẻ Chủ (Bản quái):</strong> Phản ánh cấu trúc tình huống tại thời điểm bạn đặt câu hỏi chiêm nghiệm.</li><li><strong>Hào Động:</strong> Chỉ ra điểm then chốt đang chuyển dịch hoặc đòi hỏi bạn chú tâm xử lý trước.</li><li><strong>Quẻ Biến (Chi quái):</strong> Gợi mở chiều hướng biến đổi tiếp theo khi các điều kiện hiện tại tiếp tục vận động.</li></ul>',
      },
      {
        heading: '3. Cách đặt câu hỏi hiệu quả trước khi tra quẻ',
        body: '<p>Thay vì hỏi những câu thụ động kiểu “Có thành công chắc chắn không?”, hãy đặt câu hỏi mở hướng về hành động: <em>“Tôi cần ưu tiên yếu tố nào trong 30 ngày tới khi cân nhắc quyết định X?”</em>. Sau đó đối chiếu góc nhìn ấy cùng phân tích logic từ <strong>Hội đồng 7 AI</strong>.</p>',
      },
    ],
    faqs: [
      {
        q: 'Có phải Thiên Mệnh AI có đủ cả 64 quẻ Kinh Dịch không?',
        a: 'Đúng. Toàn bộ 64 quẻ thứ tự Văn Vương đều được mã hóa xác định, có kiểm thử đơn vị và tự động tính hào động, quẻ biến tức thì.',
      },
      {
        q: 'Nên gieo quẻ Kinh Dịch bao nhiêu lần cho cùng một việc?',
        a: 'Theo tinh thần truyền thống (“Sơ phệ cáo, tái tam độc”), bạn chỉ nên chiêm nghiệm một lần nghiêm túc cho cùng một câu hỏi trong cùng một bối cảnh, rồi quay về hành động thực tế.',
      },
    ],
  },
  {
    slug: 'than-so-hoc-pythagoras',
    title: 'Thần Số Học Pythagoras: 9 Con Số Đường Đời | Thiên Mệnh AI',
    h1: 'Thần Số Học Pythagoras: Đường Đời & Chu Kỳ Năm Cá Nhân',
    description:
      'Cách tính chính xác số Đường Đời, Sứ Mệnh, Linh Hồn, Nhân Cách và Năm Cá Nhân theo hệ thống Pythagoras chuẩn trên Thiên Mệnh AI.',
    eyebrow: 'Biểu tượng số học · SYMBOLIC',
    readingTime: '5 phút đọc',
    appUrl: '/?screen=numerology',
    appCta: 'Tính chỉ số Thần số học ngay',
    keywords: 'Thần số học Pythagoras, số Đường Đời, Năm Cá Nhân, Ngày Cá Nhân, Thiên Mệnh AI',
    lead: 'Thần số học Pythagoras chuyển hóa ngày sinh dương lịch và họ tên thành các chỉ số biểu tượng từ 1 đến 9 (cùng các số đặc biệt 11, 22, 33) nhằm gợi mở phong cách sống, điểm mạnh và chủ đề của từng chu kỳ năm.',
    sections: [
      {
        heading: '1. Các chỉ số cốt lõi & công thức minh bạch',
        body: `<div class="table-wrap"><table><thead><tr><th>Chỉ số</th><th>Nguồn tính</th><th>Vai trò chiêm nghiệm</th></tr></thead><tbody>
          <tr><td><strong>Đường Đời (Life Path)</strong></td><td>Rút gọn Ngày + Tháng + Năm sinh dương lịch</td><td>Chủ đề trung tâm và phong cách ra quyết định dài hạn.</td></tr>
          <tr><td><strong>Sứ Mệnh (Expression)</strong></td><td>Tổng toàn bộ chữ cái họ tên</td><td>Cách bạn biến ý tưởng thành giá trị cụ thể.</td></tr>
          <tr><td><strong>Linh Hồn (Soul Urge)</strong></td><td>Tổng nguyên âm trong họ tên</td><td>Động lực tinh thần và điều khiến bạn thực sự thấy ý nghĩa.</td></tr>
          <tr><td><strong>Năm Cá Nhân (1–9)</strong></td><td>Ngày + Tháng sinh + Năm hiện tại</td><td>Nhịp 9 năm luân phiên từ khởi tạo (1) đến thu hoạch & khép lại (9).</td></tr>
        </tbody></table></div>`,
      },
      {
        heading: '2. Minh bạch khi không nhập họ tên',
        body: '<p>Nhiều ứng dụng tự bịa ra chỉ số Sứ Mệnh/Linh Hồn khi người dùng bỏ trống ô họ tên. Thiên Mệnh AI tuyệt đối <strong>không bịa dữ liệu</strong> — chỉ tính toán xác định từ những thông tin bạn thực sự cung cấp.</p>',
      },
      {
        heading: '3. Phối hợp Thần số học với Đông – Tây',
        body: '<p>Trong <strong>Bản tin & Nhịp ngày 24h</strong>, Thần số học đóng góp minh bạch <strong>25%</strong> trọng số tổng hợp cùng Năng lượng Đông phương (<strong>40%</strong>) và Chiêm tinh Tây phương (<strong>35%</strong>) — mọi thành phần đều bóc tách công khai để bạn tự đánh giá.</p>',
      },
    ],
    faqs: [
      {
        q: 'Nên dùng ngày sinh dương lịch hay âm lịch để tính Pythagoras?',
        a: 'Hệ thống Pythagoras chuẩn luôn dùng ngày sinh trên giấy khai sinh (dương lịch). Nếu bạn nhập ngày âm lịch, Thiên Mệnh AI sẽ tự quy đổi chính xác sang dương lịch trước khi tính.',
      },
      {
        q: 'Thần số học có phải khoa học thực nghiệm không?',
        a: 'Không. Dù phép cộng rút gọn là xác định (VERIFIED), diễn giải ý nghĩa con số luôn được gắn nhãn SYMBOLIC để tự phản chiếu văn hóa và tư duy.',
      },
    ],
  },
  {
    slug: 'chiem-tinh-va-big-five',
    title: 'Chiêm Tinh Học & Tâm Lý Big Five (OCEAN) | Thiên Mệnh AI',
    h1: 'Chiêm Tinh Học & Tâm Lý Học Big Five (OCEAN): Đối Chiếu Đa Tầng',
    description:
      'Kết hợp Bản đồ sao Chiêm tinh Nhiệt đới (SYMBOLIC) với trắc nghiệm tính cách Big Five OCEAN khoa học có đảo chiều điểm và bảo mật Nghị định 13.',
    eyebrow: 'Khoa học hành vi & Biểu tượng · PROBABILISTIC',
    readingTime: '6 phút đọc',
    appUrl: '/?screen=psychology',
    appCta: 'Làm trắc nghiệm Big Five & Bản đồ sao',
    keywords: 'Big Five OCEAN, trắc nghiệm tính cách, Chiêm tinh học, bản đồ sao cá nhân, Nghị định 13, Thiên Mệnh AI',
    lead: 'Điểm khác biệt cốt lõi của Thiên Mệnh AI là đặt truyền thống biểu tượng (Bản đồ sao Chiêm tinh) cạnh thước đo tâm lý học hiện đại (Big Five / OCEAN) — nhưng luôn giữ ranh giới tri thức minh bạch giữa hai lớp.',
    sections: [
      {
        heading: '1. 5 yếu tố tính cách Big Five (OCEAN)',
        body: `<div class="table-wrap"><table><thead><tr><th>Yếu tố</th><th>Tên tiếng Việt</th><th>Hành vi đặc trưng</th></tr></thead><tbody>
          <tr><td><strong>O</strong> · Openness</td><td>Sẵn sàng trải nghiệm</td><td>Mức độ tò mò, sáng tạo và cởi mở với ý tưởng mới.</td></tr>
          <tr><td><strong>C</strong> · Conscientiousness</td><td>Tận tâm & Kỷ luật</td><td>Khả năng lập kế hoạch, kiên trì và hoàn thành mục tiêu.</td></tr>
          <tr><td><strong>E</strong> · Extraversion</td><td>Hướng ngoại</td><td>Nguồn năng lượng từ tương tác xã hội và môi trường năng động.</td></tr>
          <tr><td><strong>A</strong> · Agreeableness</td><td>Dễ hòa hợp</td><td>Tinh thần hợp tác, thấu cảm và xây dựng niềm tin.</td></tr>
          <tr><td><strong>N</strong> · Neuroticism</td><td>Nhạy cảm cảm xúc</td><td>Mức phản ứng với căng thẳng và bất định (nền tảng quản trị cảm xúc).</td></tr>
        </tbody></table></div>`,
      },
      {
        heading: '2. Đảo chiều điểm & cảnh báo trả lời đồng loạt',
        body: '<p>Bài khảo sát của Thiên Mệnh AI áp dụng tính điểm đảo chiều chuẩn tâm lý học và tự động phát hiện khi người dùng chọn cùng một mức điểm cho mọi câu (straight-lining) để giữ tính trung thực dữ liệu.</p>',
      },
      {
        heading: '3. Bảo vệ dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP',
        body: '<p>Kết quả khảo sát Big Five và thông tin sinh chỉ được lưu lên máy chủ khi bạn <strong>chủ động bật đồng ý</strong>. Bạn có thể xuất toàn bộ dữ liệu dạng JSON hoặc xóa vĩnh viễn bất kỳ lúc nào trong phần <strong>Cài đặt & Riêng tư</strong>.</p>',
      },
    ],
    faqs: [
      {
        q: 'Vì sao không gộp điểm Chiêm tinh và điểm Big Five thành một?',
        a: 'Vì Chiêm tinh thuộc lớp biểu tượng văn hóa (SYMBOLIC), còn Big Five là mô hình tâm lý học dựa trên dữ liệu tự báo cáo (PROBABILISTIC). Tách bạch rõ giúp bạn không nhầm lẫn giữa suy ngẫm biểu tượng và bằng chứng hành vi.',
      },
      {
        q: 'Làm bài Big Five xong có xem ngay kết quả được không?',
        a: 'Có. Kết quả tính tức thì ngay trên thiết bị, tự động lưu nháp khi chưa trả lời xong và đánh dấu rõ câu còn thiếu.',
      },
    ],
  },
  {
    slug: 'du-bao-xac-suat-sha-256',
    title: 'Sổ Cái Dự Báo SHA-256 & Hội Đồng 7 AI | Thiên Mệnh AI',
    h1: 'Sổ Cái Dự Báo SHA-256, Brier Score & Hội Đồng 7 AI Agent',
    description:
      'Cách Thiên Mệnh AI khóa dự báo xác suất bằng mã băm SHA-256 bất biến, chấm điểm trung thực bằng Brier Score / ECE và phản biện đa góc nhìn.',
    eyebrow: 'Kiểm chứng thực nghiệm · VERIFIED',
    readingTime: '6 phút đọc',
    appUrl: '/?screen=ledger',
    appCta: 'Mở Sổ cái kiểm chứng SHA-256',
    keywords: 'Sổ cái SHA-256, Brier Score, hiệu chuẩn dự báo, Hội đồng 7 AI, dự báo xác suất, Thiên Mệnh AI',
    lead: 'Đa số nền tảng huyền học trên thế giới tự nhận “chính xác 99%” mà không đưa ra bằng chứng. Thiên Mệnh AI chọn hướng ngược lại: mọi dự báo đều diễn đạt bằng xác suất, khóa dấu thời gian bằng mã băm SHA-256 và đo độ chính xác thực tế khi kết quả xảy ra.',
    sections: [
      {
        heading: '1. Hội đồng 7 AI Agent phản biện để chống thiên lệch',
        body: '<p>Thay vì một câu trả lời xuôi chiều dễ gây ảo tưởng (confirmation bias), <strong>Hội đồng 7 chuyên gia</strong> tách vai trò phân tích Đông phương, Tây phương, tâm lý học, xác suất, phản biện rủi ro và tổng hợp thực thi — giúp bạn nhìn thấy cả cơ hội lẫn giả định có thể sai.</p>',
      },
      {
        heading: '2. Cơ chế bất biến SHA-256 hoạt động thế nào?',
        body: '<ol><li>Bạn ghi nhận một dự báo kèm xác suất cụ thể (ví dụ <em>“Xác suất 70% dự án hoàn tất đúng hạn trước ngày 30/06”</em>).</li><li>Hệ thống tạo chuỗi băm <strong>SHA-256</strong> từ nội dung, xác suất và mốc thời gian — không thể sửa hay xóa hồi tố.</li><li>Khi đến hạn, bạn xác nhận kết quả thực tế (Đúng / Sai) để tính <strong>Brier Score</strong>, <strong>Log Loss</strong>, <strong>ECE</strong> và khoảng tin cậy Wilson.</li></ol>',
      },
      {
        heading: '3. Cách đọc Brier Score dễ hiểu',
        body: '<p><strong>Brier Score</strong> càng gần <strong>0.00</strong> nghĩa là xác suất bạn dự báo càng sát thực tế (mức đoán ngẫu nhiên 50/50 cho kết quả <strong>0.25</strong>). Qua thời gian, Hộ chiếu Hiệu chuẩn giúp bạn rèn tư duy chiến lược vượt trội hơn mọi lời tiên tri cảm tính.</p>',
      },
    ],
    faqs: [
      {
        q: 'Nếu không có khóa API AI riêng thì Hội đồng 7 AI có chạy được không?',
        a: 'Có. Hệ thống tích hợp sẵn động cơ ODF Expert Engine chạy tức thì trên thiết bị, hoàn toàn bám sát lá số thật đã tính toán mà không cần khóa API bên ngoài.',
      },
      {
        q: 'AI Agent bên ngoài có thể kết nối Thiên Mệnh AI qua MCP không?',
        a: 'Có. Thiên Mệnh AI cung cấp MCP Server chỉ-đọc công khai tại /api/mcp (manifest /.well-known/mcp.json) để các công cụ AI tra cứu nhịp ngày, Bát Tự, Thần số học và danh mục module mà không chạm vào dữ liệu riêng tư.',
      },
    ],
  },
];

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SHARED_STYLES = `
  :root {
    --bg: #060913;
    --surface: #0A1020;
    --surface-soft: rgba(255, 255, 255, 0.03);
    --border: rgba(212, 175, 55, 0.22);
    --gold: #D4AF37;
    --gold-light: #E5C76B;
    --gold-pale: #F8E8B0;
    --ink: #F5F2EA;
    --muted: #CBD5E1;
    --dim: #94A3B8;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { scroll-behavior: smooth; background: var(--bg); color: var(--ink); }
  body {
    background: radial-gradient(ellipse 80% 45% at 50% -10%, rgba(212, 175, 55, 0.11), transparent 65%), var(--bg);
    color: var(--ink);
    font-family: "Be Vietnam Pro", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    line-height: 1.72;
    min-height: 100vh;
    -webkit-font-smoothing: antialiased;
  }
  a { color: inherit; text-decoration: none; }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    background: rgba(6, 9, 19, 0.88);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid rgba(212, 175, 55, 0.16);
  }
  .topbar-inner {
    max-width: 1040px;
    margin: 0 auto;
    padding: 0 18px;
    height: 62px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }
  .brand {
    font-family: "Cormorant Garamond", Georgia, serif;
    font-size: 24px;
    font-weight: 600;
    color: var(--ink);
    white-space: nowrap;
  }
  .brand span {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10px;
    letter-spacing: 0.18em;
    color: var(--gold-light);
    margin-left: 8px;
  }
  .nav-cta {
    display: inline-flex;
    align-items: center;
    min-height: 38px;
    padding: 0 15px;
    border-radius: 10px;
    background: linear-gradient(90deg, var(--gold), var(--gold-light));
    color: #060913;
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
    transition: filter 0.2s;
  }
  .nav-cta:hover { filter: brightness(1.06); }
  .wrap { max-width: 860px; margin: 0 auto; padding: 36px 18px 64px; }
  .wrap-wide { max-width: 1040px; margin: 0 auto; padding: 40px 18px 72px; }
  .crumb {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    font-size: 12px;
    color: var(--dim);
    margin-bottom: 22px;
  }
  .crumb a:hover { color: var(--gold-pale); text-decoration: underline; }
  .eyebrow {
    font-family: "IBM Plex Mono", monospace;
    font-size: 11px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--gold-light);
    margin-bottom: 12px;
  }
  h1 {
    font-family: "Cormorant Garamond", Georgia, serif;
    font-size: clamp(34px, 6vw, 52px);
    font-weight: 600;
    line-height: 1.08;
    color: var(--ink);
    margin-bottom: 16px;
    text-wrap: balance;
  }
  .meta-line {
    font-size: 12.5px;
    color: var(--dim);
    margin-bottom: 24px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
  }
  .meta-line .meta-sep { color: rgba(212, 175, 55, 0.45); }
  @media (max-width: 520px) {
    .meta-line .meta-sep { display: none; }
  }
  .lead {
    font-size: 17px;
    color: #E2E8F0;
    padding: 20px 22px;
    border-left: 3px solid var(--gold);
    background: rgba(212, 175, 55, 0.06);
    border-radius: 0 12px 12px 0;
    margin-bottom: 34px;
  }
  article section { margin-bottom: 34px; }
  h2 {
    font-family: "Cormorant Garamond", Georgia, serif;
    font-size: clamp(24px, 4vw, 31px);
    font-weight: 600;
    color: var(--gold-pale);
    margin-bottom: 12px;
    line-height: 1.2;
  }
  p { color: var(--muted); font-size: 15.5px; margin-bottom: 12px; }
  ul, ol { padding-left: 22px; color: var(--muted); font-size: 15.5px; }
  li { margin-bottom: 10px; }
  strong { color: var(--ink); font-weight: 600; }
  .table-wrap {
    overflow-x: auto;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    margin: 14px 0 8px;
  }
  table { width: 100%; border-collapse: collapse; min-width: 500px; }
  th {
    text-align: left;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--gold-light);
    background: rgba(212, 175, 55, 0.08);
    padding: 12px 15px;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 12px 15px;
    font-size: 14px;
    color: var(--muted);
    border-bottom: 1px solid rgba(245, 242, 234, 0.06);
    vertical-align: top;
  }
  tr:last-child td { border-bottom: none; }
  .faq details {
    border: 1px solid rgba(245, 242, 234, 0.1);
    border-radius: 12px;
    background: var(--surface-soft);
    padding: 14px 18px;
    margin-bottom: 10px;
  }
  .faq summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--ink);
    font-size: 15px;
  }
  .faq details p { margin: 10px 0 0; font-size: 14.5px; }
  .cta-box {
    margin: 40px 0;
    padding: 28px 24px;
    border-radius: 18px;
    border: 1px solid rgba(212, 175, 55, 0.35);
    background: linear-gradient(135deg, rgba(212, 175, 55, 0.12), rgba(10, 16, 32, 0.95));
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
  }
  .cta-box h3 {
    font-family: "Cormorant Garamond", Georgia, serif;
    font-size: 26px;
    color: var(--ink);
    margin-bottom: 4px;
  }
  .cta-box p { margin: 0; font-size: 14px; color: var(--muted); }
  .cta-btn {
    display: inline-flex;
    align-items: center;
    min-height: 46px;
    padding: 0 22px;
    border-radius: 12px;
    background: linear-gradient(90deg, var(--gold), var(--gold-light));
    color: #060913;
    font-size: 13.5px;
    font-weight: 700;
    white-space: nowrap;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 16px;
    margin-top: 22px;
  }
  .card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 22px;
    border-radius: 16px;
    border: 1px solid rgba(245, 242, 234, 0.1);
    background: var(--surface);
    transition: border-color 0.2s, transform 0.2s;
  }
  .card:hover { border-color: rgba(212, 175, 55, 0.45); transform: translateY(-2px); }
  .card-eye {
    font-family: "IBM Plex Mono", monospace;
    font-size: 10.5px;
    letter-spacing: 0.12em;
    color: var(--gold-light);
    text-transform: uppercase;
    margin-bottom: 8px;
  }
  .card h3 {
    font-family: "Cormorant Garamond", Georgia, serif;
    font-size: 24px;
    line-height: 1.18;
    color: var(--ink);
    margin-bottom: 8px;
  }
  .card p { font-size: 13.5px; color: var(--dim); margin-bottom: 14px; }
  .card-link { font-size: 12.5px; font-weight: 600; color: var(--gold-pale); }
  footer {
    border-top: 1px solid rgba(212, 175, 55, 0.14);
    background: #050810;
    padding: 32px 18px;
    text-align: center;
    font-size: 12.5px;
    color: var(--dim);
  }
  .footer-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px 18px;
    margin: 12px auto 0;
    max-width: 640px;
  }
  footer a {
    color: var(--gold-light);
    white-space: nowrap;
    transition: color 0.15s;
  }
  footer a:hover { color: var(--gold-pale); text-decoration: underline; text-underline-offset: 4px; }
  code {
    font-family: "IBM Plex Mono", monospace;
    font-size: 0.9em;
    color: var(--gold-pale);
    background: rgba(212, 175, 55, 0.1);
    padding: 1px 6px;
    border-radius: 5px;
  }
  @media (max-width: 520px) {
    .brand span { display: none; }
    .lead { font-size: 15.5px; padding: 16px; }
  }
`;

const FONTS_HEAD = `
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Cormorant+Garamond:wght@600;700&family=IBM+Plex+Mono:wght@500&display=swap" rel="stylesheet" />
`;

function renderHeader() {
  return `<header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/">Thiên Mệnh AI<span>PROF.TOAN</span></a>
      <a class="nav-cta" href="/?screen=dashboard">Mở ứng dụng →</a>
    </div>
  </header>`;
}

function renderFooter() {
  return `<footer>
    <p><strong>Thiên Mệnh AI · Omni Destiny Intelligence</strong> — Sáng lập & Kiến trúc bởi Giáo Sư – Prof.TOAN</p>
    <nav class="footer-links" aria-label="Điều hướng chân trang">
      <a href="/">Trang chủ</a>
      <a href="/cam-nang/">Cẩm nang Tri thức</a>
      <a href="/?screen=tu-vi">Lập lá số</a>
      <a href="/?screen=council">Hội đồng 7 AI</a>
      <a href="/?screen=ledger">Sổ cái SHA-256</a>
    </nav>
    <p style="margin-top:12px;color:#64748B;font-size:11.5px;">© 2026 Thiên Mệnh AI · Nội dung văn hóa & tự chiêm nghiệm, không mê tín dị đoan.</p>
  </footer>`;
}

function renderGuidePage(guide) {
  const canonical = `${ORIGIN}/cam-nang/${guide.slug}/`;
  const related = GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 3);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: guide.h1,
        description: guide.description,
        image: OG_IMAGE,
        datePublished: '2026-12-26',
        dateModified: UPDATED,
        inLanguage: 'vi',
        mainEntityOfPage: canonical,
        author: { '@type': 'Person', name: 'Giáo Sư – Prof.TOAN' },
        publisher: {
          '@type': 'Organization',
          name: 'Thiên Mệnh AI',
          logo: { '@type': 'ImageObject', url: `${ORIGIN}/pwa-512x512.png` },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Cẩm nang', item: `${ORIGIN}/cam-nang/` },
          { '@type': 'ListItem', position: 3, name: guide.h1, item: canonical },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: guide.faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="google-site-verification" content="${VERIFY_TOKEN}" />
  <title>${escapeHtml(guide.title)}</title>
  <meta name="description" content="${escapeHtml(guide.description)}" />
  <meta name="keywords" content="${escapeHtml(guide.keywords)}" />
  <meta name="author" content="Giáo Sư – Prof.TOAN" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <link rel="canonical" href="${canonical}" />
  <link rel="sitemap" type="application/xml" title="Sitemap" href="${ORIGIN}/sitemap.xml" />
  <link rel="alternate" type="text/plain" title="LLMs.txt" href="${ORIGIN}/llms.txt" />
  <link rel="icon" type="image/svg+xml" href="/icon.svg" />
  <meta name="theme-color" content="#060913" />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:site_name" content="Thiên Mệnh AI" />
  <meta property="og:title" content="${escapeHtml(guide.title)}" />
  <meta property="og:description" content="${escapeHtml(guide.description)}" />
  <meta property="og:image" content="${OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="vi_VN" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(guide.title)}" />
  <meta name="twitter:description" content="${escapeHtml(guide.description)}" />
  <meta name="twitter:image" content="${OG_IMAGE}" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  ${FONTS_HEAD}
  <style>${SHARED_STYLES}</style>
</head>
<body>
  ${renderHeader()}
  <main class="wrap">
    <nav class="crumb" aria-label="Breadcrumb">
      <a href="/">Trang chủ</a><span aria-hidden="true">›</span>
      <a href="/cam-nang/">Cẩm nang</a><span aria-hidden="true">›</span>
      <span>${escapeHtml(guide.h1)}</span>
    </nav>
    <article>
      <div class="eyebrow">${escapeHtml(guide.eyebrow)}</div>
      <h1>${escapeHtml(guide.h1)}</h1>
      <div class="meta-line">
        <span>Biên soạn: <strong>Giáo Sư – Prof.TOAN</strong></span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>${escapeHtml(guide.readingTime)}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>Cập nhật: ${UPDATED}</span>
      </div>
      <p class="lead">${escapeHtml(guide.lead)}</p>
      ${guide.sections.map((s) => `<section><h2>${escapeHtml(s.heading)}</h2>${s.body}</section>`).join('\n      ')}
      <section class="faq">
        <h2>Câu hỏi thường gặp</h2>
        ${guide.faqs.map((f) => `<details><summary>${escapeHtml(f.q)}</summary><p>${escapeHtml(f.a)}</p></details>`).join('\n        ')}
      </section>
      <div class="cta-box">
        <div>
          <h3>Thực hành trực tiếp trên Thiên Mệnh AI</h3>
          <p>Tính toán xác định, miễn phí, không quảng cáo và tôn trọng quyền riêng tư.</p>
        </div>
        <a class="cta-btn" href="${guide.appUrl}">${escapeHtml(guide.appCta)} →</a>
      </div>
    </article>
    <section>
      <h2>Đọc tiếp trong Cẩm nang</h2>
      <div class="grid">
        ${related
          .map(
            (r) => `<a class="card" href="/cam-nang/${r.slug}/">
          <div>
            <div class="card-eye">${escapeHtml(r.eyebrow)}</div>
            <h3>${escapeHtml(r.h1)}</h3>
            <p>${escapeHtml(r.description)}</p>
          </div>
          <span class="card-link">Đọc bài viết →</span>
        </a>`
          )
          .join('\n        ')}
      </div>
    </section>
  </main>
  ${renderFooter()}
</body>
</html>`;
}

function renderIndexPage() {
  const canonical = `${ORIGIN}/cam-nang/`;
  const title = 'Cẩm Nang Tử Vi, Bát Tự, Kinh Dịch & AI | Thiên Mệnh AI';
  const description =
    'Thư viện kiến thức chuẩn mực về Tử Vi Đẩu Số, Bát Tự Tứ Trụ, 64 quẻ Kinh Dịch, Thần số học, Big Five và Sổ cái dự báo xác suất SHA-256.';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonical,
        inLanguage: 'vi',
        hasPart: GUIDES.map((g) => ({
          '@type': 'Article',
          headline: g.h1,
          url: `${ORIGIN}/cam-nang/${g.slug}/`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Cẩm nang Tri thức', item: canonical },
        ],
      },
    ],
  };

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="google-site-verification" content="${VERIFY_TOKEN}" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <link rel="canonical" href="${canonical}" />
  <link rel="sitemap" type="application/xml" title="Sitemap" href="${ORIGIN}/sitemap.xml" />
  <link rel="alternate" type="text/plain" title="LLMs.txt" href="${ORIGIN}/llms.txt" />
  <link rel="icon" type="image/svg+xml" href="/icon.svg" />
  <meta name="theme-color" content="#060913" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:site_name" content="Thiên Mệnh AI" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${OG_IMAGE}" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  ${FONTS_HEAD}
  <style>${SHARED_STYLES}</style>
</head>
<body>
  ${renderHeader()}
  <main class="wrap-wide">
    <nav class="crumb" aria-label="Breadcrumb">
      <a href="/">Trang chủ</a><span aria-hidden="true">›</span><span>Cẩm nang Tri thức Đông – Tây</span>
    </nav>
    <div class="eyebrow">Thư viện Nghiên cứu · Kiến trúc ODF bởi Prof.TOAN</div>
    <h1>Cẩm nang Tri thức Đông – Tây</h1>
    <p class="lead">${escapeHtml(description)} Mọi bài viết tuân thủ nguyên tắc minh bạch tri thức: tách bạch rõ <strong>SYMBOLIC</strong> (biểu tượng), <strong>PROBABILISTIC</strong> (xác suất) và <strong>VERIFIED</strong> (kiểm chứng).</p>
    <div class="grid">
      ${GUIDES.map(
        (g) => `<a class="card" href="/cam-nang/${g.slug}/">
        <div>
          <div class="card-eye">${escapeHtml(g.eyebrow)} · ${escapeHtml(g.readingTime)}</div>
          <h3>${escapeHtml(g.h1)}</h3>
          <p>${escapeHtml(g.description)}</p>
        </div>
        <span class="card-link">Đọc chi tiết →</span>
      </a>`
      ).join('\n      ')}
    </div>
    <div class="cta-box">
      <div>
        <h3>Sẵn sàng khám phá hồ sơ cá nhân của riêng bạn?</h3>
        <p>Trải nghiệm lập lá số, Nhịp ngày 24h, Hội đồng 7 AI và Sổ cái SHA-256 chỉ trong vài giây.</p>
      </div>
      <a class="cta-btn" href="/?screen=dashboard">Vào Thiên Mệnh AI →</a>
    </div>
  </main>
  ${renderFooter()}
</body>
</html>`;
}

fs.mkdirSync(OUT_ROOT, { recursive: true });
fs.writeFileSync(path.join(OUT_ROOT, 'index.html'), renderIndexPage(), 'utf8');
for (const guide of GUIDES) {
  const dir = path.join(OUT_ROOT, guide.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), renderGuidePage(guide), 'utf8');
}
console.log(`Generated ${GUIDES.length + 1} static SEO pages in ${OUT_ROOT}`);
