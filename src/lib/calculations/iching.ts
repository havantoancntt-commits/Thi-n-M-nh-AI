/**
 * Deterministic Kinh Dịch (I Ching) 64-Hexagram Engine.
 * Complete canonical King Wen sequence mapping binary (bottom-to-top, 1=Yang, 0=Yin)
 * to Upper/Lower trigrams, Quẻ Chủ (Primary), Quẻ Biến (Transformed), Quẻ Hỗ (Nuclear),
 * and moving lines (Hào Động).
 */

import { convertSolarToLunar, getHourBranchIndex, getYearStemBranchByLunar } from './calendar';

export interface Trigram {
  id: number;
  binary: string; // bottom -> top
  nameVi: string;
  nameEn: string;
  nature: string;
  element: string;
  symbol: string;
}

export const TRIGRAMS: Record<string, Trigram> = {
  '111': { id: 1, binary: '111', nameVi: 'Càn', nameEn: 'Heaven', nature: 'Thiên (Trời)', element: 'Kim', symbol: '☰' },
  '000': { id: 2, binary: '000', nameVi: 'Khôn', nameEn: 'Earth', nature: 'Địa (Đất)', element: 'Thổ', symbol: '☷' },
  '100': { id: 3, binary: '100', nameVi: 'Chấn', nameEn: 'Thunder', nature: 'Lôi (Sấm)', element: 'Mộc', symbol: '☳' },
  '010': { id: 4, binary: '010', nameVi: 'Khảm', nameEn: 'Water', nature: 'Thủy (Nước)', element: 'Thủy', symbol: '☵' },
  '001': { id: 5, binary: '001', nameVi: 'Cấn', nameEn: 'Mountain', nature: 'Sơn (Núi)', element: 'Thổ', symbol: '☶' },
  '011': { id: 6, binary: '011', nameVi: 'Tốn', nameEn: 'Wind', nature: 'Phong (Gió)', element: 'Mộc', symbol: '☴' },
  '101': { id: 7, binary: '101', nameVi: 'Ly', nameEn: 'Fire', nature: 'Hỏa (Lửa)', element: 'Hỏa', symbol: '☲' },
  '110': { id: 8, binary: '110', nameVi: 'Đoài', nameEn: 'Lake', nature: 'Trạch (Đầm)', element: 'Kim', symbol: '☱' },
};

export interface HexagramEntry {
  number: number; // King Wen 1..64
  nameVi: string;
  nameEn: string;
  lower: string; // 3-bit bottom-to-top
  upper: string; // 3-bit bottom-to-top
  theme: string;
  advice: string;
}

// Canonical King Wen 64 Hexagrams (verified lower/upper trigrams bottom->top)
export const HEXAGRAMS_64: HexagramEntry[] = [
  { number: 1, nameVi: 'Thuần Càn', nameEn: 'The Creative', lower: '111', upper: '111', theme: 'Sáng tạo, chủ động và sức mạnh khởi nguyên.', advice: 'Hành động chính trực, kiên trì tích lũy nội lực và tránh kiêu ngạo khi ở đỉnh cao.' },
  { number: 2, nameVi: 'Thuần Khôn', nameEn: 'The Receptive', lower: '000', upper: '000', theme: 'Bao dung, tiếp nhận và nâng đỡ bền bỉ.', advice: 'Lắng nghe bối cảnh, thuận theo quy luật tự nhiên và kiên nhẫn chuẩn bị nền móng.' },
  { number: 3, nameVi: 'Thủy Lôi Truân', nameEn: 'Difficulty at the Beginning', lower: '100', upper: '010', theme: 'Gian nan ban đầu khi sự việc vừa nảy mầm.', advice: 'Giữ trật tự, tìm người đồng hành tin cậy và tháo gỡ từng bước nhỏ.' },
  { number: 4, nameVi: 'Sơn Thủy Mông', nameEn: 'Youthful Folly', lower: '010', upper: '001', theme: 'Giai đoạn học hỏi và cần được soi sáng.', advice: 'Giữ tinh thần khiêm cung, đặt câu hỏi rõ ràng và kiểm chứng thông tin trước khi quyết định.' },
  { number: 5, nameVi: 'Thủy Thiên Nhu', nameEn: 'Waiting', lower: '111', upper: '010', theme: 'Chờ đợi đúng thời điểm với sự chuẩn bị vững vàng.', advice: 'Duy trì nhịp sống ổn định, củng cố năng lực trong lúc điều kiện chưa chín muồi.' },
  { number: 6, nameVi: 'Thiên Thủy Tụng', nameEn: 'Conflict', lower: '010', upper: '111', theme: 'Bất đồng quan điểm và nguy cơ đối đầu.', advice: 'Ưu tiên đối thoại minh bạch, tránh cố chấp thắng thua và tìm trung gian khách quan.' },
  { number: 7, nameVi: 'Địa Thủy Sư', nameEn: 'The Army', lower: '010', upper: '000', theme: 'Kỷ luật tập thể và tổ chức lực lượng.', advice: 'Thiết lập nguyên tắc rõ ràng, phân vai hợp lý và dẫn dắt bằng trách nhiệm.' },
  { number: 8, nameVi: 'Thủy Địa Tỷ', nameEn: 'Holding Together', lower: '000', upper: '010', theme: 'Gắn kết, hợp tác dựa trên sự tin cậy.', advice: 'Chủ động kết nối với những người cùng giá trị và giữ sự công bằng.' },
  { number: 9, nameVi: 'Phong Thiên Tiểu Súc', nameEn: 'Small Taming', lower: '111', upper: '011', theme: 'Tích lũy nhỏ và kiềm chế tạm thời.', advice: 'Tinh chỉnh từng thói quen và kế hoạch nhỏ thay vì thúc ép kết quả lớn ngay lập tức.' },
  { number: 10, nameVi: 'Thiên Trạch Lý', nameEn: 'Treading', lower: '110', upper: '111', theme: 'Hành xử thận trọng giữa môi trường nhạy cảm.', advice: 'Giữ lễ độ, tuân thủ chuẩn mực đạo đức và bước từng bước tỉnh táo.' },
  { number: 11, nameVi: 'Địa Thiên Thái', nameEn: 'Peace', lower: '111', upper: '000', theme: 'Giao hòa, thông suốt và phát triển thuận lợi.', advice: 'Tận dụng giai đoạn ổn định để xây dựng dự phòng dài hạn cho chu kỳ sau.' },
  { number: 12, nameVi: 'Thiên Địa Bĩ', nameEn: 'Standstill', lower: '000', upper: '111', theme: 'Bế tắc tạm thời, thông tin khó lưu thông.', advice: 'Giữ vững nguyên tắc nội tại, hạn chế mở rộng rủi ro và kiên nhẫn chờ chuyển biến.' },
  { number: 13, nameVi: 'Thiên Hỏa Đồng Nhân', nameEn: 'Fellowship', lower: '101', upper: '111', theme: 'Đồng tâm hiệp lực vì mục tiêu chung.', advice: 'Mở rộng đối thoại công khai, tôn trọng khác biệt và hướng tới lợi ích tập thể.' },
  { number: 14, nameVi: 'Hỏa Thiên Đại Hữu', nameEn: 'Great Possession', lower: '111', upper: '101', theme: 'Nguồn lực dồi dào và tầm nhìn rộng mở.', advice: 'Quản trị nguồn lực khiêm tốn, minh bạch và chia sẻ giá trị bền vững.' },
  { number: 15, nameVi: 'Địa Sơn Khiêm', nameEn: 'Modesty', lower: '001', upper: '000', theme: 'Khiêm nhường giúp cân bằng và bền lâu.', advice: 'Để hành động chứng minh năng lực, tránh phô trương và duy trì tâm thế học hỏi.' },
  { number: 16, nameVi: 'Lôi Địa Dự', nameEn: 'Enthusiasm', lower: '000', upper: '100', theme: 'Hứng khởi, truyền cảm hứng và chuẩn bị trước.', advice: 'Chuyển hóa năng lượng lạc quan thành kế hoạch thực tế có mốc kiểm tra.' },
  { number: 17, nameVi: 'Trạch Lôi Tùy', nameEn: 'Following', lower: '100', upper: '110', theme: 'Linh hoạt thích ứng theo dòng chảy đúng đắn.', advice: 'Lắng nghe phản hồi thực tế và biết nghỉ ngơi đúng lúc.' },
  { number: 18, nameVi: 'Sơn Phong Cổ', nameEn: 'Work on What Has Been Spoiled', lower: '011', upper: '001', theme: 'Chỉnh đốn lại những tồn đọng cũ.', advice: 'Nhìn thẳng nguyên nhân gốc rễ, sửa sai hệ thống và phòng ngừa tái diễn.' },
  { number: 19, nameVi: 'Địa Trạch Lâm', nameEn: 'Approach', lower: '110', upper: '000', theme: 'Tiến gần cơ hội mới với sự nâng đỡ.', advice: 'Chủ động hành động nhưng luôn tính trước phương án cho giai đoạn suy giảm tự nhiên.' },
  { number: 20, nameVi: 'Phong Địa Quan', nameEn: 'Contemplation', lower: '000', upper: '011', theme: 'Quan sát toàn cảnh và tự chiêm nghiệm.', advice: 'Lùi lại một bước để thu thập đủ dữ liệu trước khi đưa ra cam kết lớn.' },
  { number: 21, nameVi: 'Hỏa Lôi Phệ Hạp', nameEn: 'Biting Through', lower: '100', upper: '101', theme: 'Tháo gỡ vật cản bằng quyết đoán công bằng.', advice: 'Xác lập ranh giới rõ ràng, giải quyết triệt để mâu thuẫn trên tinh thần minh bạch.' },
  { number: 22, nameVi: 'Sơn Hỏa Bí', nameEn: 'Grace', lower: '101', upper: '001', theme: 'Vẻ đẹp hình thức và nghệ thuật trình bày.', advice: 'Chú trọng sự chỉn chu nhưng không để hình thức che mờ bản chất cốt lõi.' },
  { number: 23, nameVi: 'Sơn Địa Bác', nameEn: 'Splitting Apart', lower: '000', upper: '001', theme: 'Bào mòn nền móng cũ, cần bảo toàn.', advice: 'Giảm thiểu rủi ro, củng cố nền tảng sức khỏe tinh thần và giữ sự bình tĩnh.' },
  { number: 24, nameVi: 'Địa Lôi Phục', nameEn: 'Return', lower: '100', upper: '000', theme: 'Khởi sắc trở lại sau giai đoạn trầm lắng.', advice: 'Nuôi dưỡng những bước tiến nhỏ mới hình thành, tránh nóng vội tăng tốc quá sớm.' },
  { number: 25, nameVi: 'Thiên Lôi Vô Vọng', nameEn: 'Innocence', lower: '100', upper: '111', theme: 'Chân thành, không tính toán vụ lợi.', advice: 'Hành động thuận lẽ phải, không đặt kỳ vọng phi thực tế vào may rủi.' },
  { number: 26, nameVi: 'Sơn Thiên Đại Súc', nameEn: 'Great Taming', lower: '111', upper: '001', theme: 'Tích lũy tri thức và nội lực lớn.', advice: 'Rèn luyện chuyên sâu và học hỏi kinh nghiệm từ lịch sử trước khi dấn thân.' },
  { number: 27, nameVi: 'Sơn Lôi Di', nameEn: 'Nourishment', lower: '100', upper: '001', theme: 'Nuôi dưỡng thân tâm và cẩn trọng lời nói.', advice: 'Lựa chọn cẩn thận thông tin tiếp nạp, chế độ sinh hoạt và cách giao tiếp.' },
  { number: 28, nameVi: 'Trạch Phong Đại Quá', nameEn: 'Preponderance of the Great', lower: '011', upper: '110', theme: 'Áp lực vượt ngưỡng chịu đựng thông thường.', advice: 'Tái phân bổ tải trọng, chia sẻ trách nhiệm và tránh gồng gánh đơn độc.' },
  { number: 29, nameVi: 'Thuần Khảm', nameEn: 'The Abysmal Water', lower: '010', upper: '010', theme: 'Thử thách liên tiếp như dòng nước xiết.', advice: 'Giữ tâm vững, hành xử nhất quán và đi qua từng khúc quanh bằng sự tỉnh táo.' },
  { number: 30, nameVi: 'Thuần Ly', nameEn: 'The Clinging Fire', lower: '101', upper: '101', theme: 'Ánh sáng, sự sáng tỏ và kết nối tri thức.', advice: 'Dựa vào nền tảng đúng đắn để tỏa sáng bền vững thay vì bùng cháy nhất thời.' },
  { number: 31, nameVi: 'Trạch Sơn Hàm', nameEn: 'Influence', lower: '001', upper: '110', theme: 'Cảm ứng tự nhiên và sự thấu hiểu.', advice: 'Giữ tâm cởi mở để lắng nghe trước khi thuyết phục người khác.' },
  { number: 32, nameVi: 'Lôi Phong Hằng', nameEn: 'Duration', lower: '011', upper: '100', theme: 'Bền bỉ, nhất quán theo thời gian.', advice: 'Duy trì kỷ luật cốt lõi nhưng linh hoạt điều chỉnh phương pháp theo hoàn cảnh.' },
  { number: 33, nameVi: 'Thiên Sơn Độn', nameEn: 'Retreat', lower: '001', upper: '111', theme: 'Rút lui chiến lược để bảo toàn năng lượng.', advice: 'Biết dừng đúng lúc là bản lĩnh, tạo khoảng trống để đánh giá lại hướng đi.' },
  { number: 34, nameVi: 'Lôi Thiên Đại Tráng', nameEn: 'Great Power', lower: '111', upper: '100', theme: 'Nội lực mạnh mẽ cần đi kèm kỷ luật.', advice: 'Kiểm soát cảm xúc mạnh, sử dụng sức ảnh hưởng đúng chuẩn mực.' },
  { number: 35, nameVi: 'Hỏa Địa Tấn', nameEn: 'Progress', lower: '000', upper: '101', theme: 'Tiến bộ rõ ràng như mặt trời mọc.', advice: 'Phát huy thế mạnh minh bạch và trân trọng sự phối hợp của tập thể.' },
  { number: 36, nameVi: 'Địa Hỏa Minh Di', nameEn: 'Darkening of the Light', lower: '101', upper: '000', theme: 'Ánh sáng tạm ẩn khi hoàn cảnh chưa thuận.', advice: 'Khiêm cung giữ gìn nội lực, tránh bộc lộ quá mức trong môi trường thiếu an toàn.' },
  { number: 37, nameVi: 'Phong Hỏa Gia Nhân', nameEn: 'The Family', lower: '101', upper: '011', theme: 'Nền tảng gia đình và trật tự bên trong.', advice: 'Chăm chút sự chân thành và vai trò rõ ràng trong gia đình hoặc đội nhóm.' },
  { number: 38, nameVi: 'Hỏa Trạch Khuê', nameEn: 'Opposition', lower: '110', upper: '101', theme: 'Khác biệt góc nhìn và hướng đi.', advice: 'Tìm điểm chung nhỏ để hợp tác trước khi bàn tới những khác biệt lớn.' },
  { number: 39, nameVi: 'Thủy Sơn Kiển', nameEn: 'Obstruction', lower: '001', upper: '010', theme: 'Gặp trở ngại phía trước cần xoay xở.', advice: 'Dừng lại rà soát phương pháp, tự soi chiếu và nhờ góc nhìn cố vấn đáng tin.' },
  { number: 40, nameVi: 'Lôi Thủy Giải', nameEn: 'Deliverance', lower: '010', upper: '100', theme: 'Cởi bỏ căng thẳng và giải tỏa vướng mắc.', advice: 'Đơn giản hóa vấn đề, tha thứ những lỗi nhỏ và quay lại nhịp làm việc bình thường.' },
  { number: 41, nameVi: 'Sơn Trạch Tổn', nameEn: 'Decrease', lower: '110', upper: '001', theme: 'Cắt giảm phần thừa để bồi đắp cốt lõi.', advice: 'Ưu tiên tinh gọn chi tiêu, năng lượng và cam kết để tập trung vào điều thiết yếu.' },
  { number: 42, nameVi: 'Phong Lôi Ích', nameEn: 'Increase', lower: '100', upper: '011', theme: 'Gia tăng giá trị và mở rộng tích cực.', advice: 'Học hỏi nhanh điều tốt, sửa ngay sai sót và tạo giá trị song phương.' },
  { number: 43, nameVi: 'Trạch Thiên Quải', nameEn: 'Break-through', lower: '111', upper: '110', theme: 'Quyết đoán làm rõ điều cần thay đổi.', advice: 'Nói sự thật bình tĩnh, minh bạch và tránh dùng bạo lực ngôn từ.' },
  { number: 44, nameVi: 'Thiên Phong Cấu', nameEn: 'Coming to Meet', lower: '011', upper: '111', theme: 'Cuộc gặp gỡ bất ngờ hoặc xu hướng mới nổi.', advice: 'Đánh giá cẩn thận động cơ và tác động dài hạn của nhân tố mới.' },
  { number: 45, nameVi: 'Trạch Địa Tụy', nameEn: 'Gathering Together', lower: '000', upper: '110', theme: 'Hội tụ nguồn lực và cộng đồng.', advice: 'Đặt mục tiêu chung rõ ràng và chuẩn bị sẵn phương án quản trị rủi ro tập trung.' },
  { number: 46, nameVi: 'Địa Phong Thăng', nameEn: 'Pushing Upward', lower: '011', upper: '000', theme: 'Thăng tiến từng bước bền vững như cây lớn.', advice: 'Kiên nhẫn tích lũy kinh nghiệm thực chất, tránh nhảy cóc.' },
  { number: 47, nameVi: 'Trạch Thủy Khốn', nameEn: 'Oppression', lower: '010', upper: '110', theme: 'Giai đoạn cạn nguồn lực hoặc cảm thấy bị bó buộc.', advice: 'Giữ phẩm giá và sự tỉnh táo; tập trung vào những gì bản thân kiểm soát được.' },
  { number: 48, nameVi: 'Thủy Phong Tỉnh', nameEn: 'The Well', lower: '011', upper: '010', theme: 'Nguồn tri thức và nội lực bất biến.', advice: 'Bảo dưỡng nền tảng chuyên môn thường xuyên để giá trị không bị gián đoạn.' },
  { number: 49, nameVi: 'Trạch Hỏa Cách', nameEn: 'Revolution', lower: '101', upper: '110', theme: 'Cải cách sâu rộng khi mô hình cũ hết hiệu lực.', advice: 'Chỉ thay đổi khi đủ sự chuẩn bị và đồng thuận, truyền thông rõ lợi ích.' },
  { number: 50, nameVi: 'Hỏa Phong Đỉnh', nameEn: 'The Cauldron', lower: '011', upper: '101', theme: 'Rèn luyện, nâng tầm và chuyển hóa giá trị.', advice: 'Giữ vị thế ổn định, chắt lọc nhân tài và nâng chuẩn chất lượng.' },
  { number: 51, nameVi: 'Thuần Chấn', nameEn: 'The Arousing Thunder', lower: '100', upper: '100', theme: 'Biến động đột ngột giúp thức tỉnh nhận thức.', advice: 'Giữ nhịp thở bình tĩnh, rà soát lại nền tảng thay vì phản ứng hoảng loạn.' },
  { number: 52, nameVi: 'Thuần Cấn', nameEn: 'Keeping Still', lower: '001', upper: '001', theme: 'Tĩnh lặng, dừng lại đúng chỗ.', advice: 'Tập trung trọn vẹn vào hiện tại và ranh giới rõ ràng giữa hành động và nghỉ ngơi.' },
  { number: 53, nameVi: 'Phong Sơn Tiệm', nameEn: 'Development', lower: '001', upper: '011', theme: 'Phát triển tuần tự, vững chắc.', advice: 'Tuân thủ từng giai đoạn chuẩn mực, bền bỉ trong các mối quan hệ và dự án dài hạn.' },
  { number: 54, nameVi: 'Lôi Trạch Quy Muội', nameEn: 'The Marrying Maiden', lower: '110', upper: '100', theme: 'Vị thế phụ thuộc hoặc ràng buộc chưa cân xứng.', advice: 'Cân nhắc kỹ kỳ vọng dài hạn và giữ sự độc lập trong quyết định.' },
  { number: 55, nameVi: 'Lôi Hỏa Phong', nameEn: 'Abundance', lower: '101', upper: '100', theme: 'Đỉnh cao rực rỡ nhưng luôn biến đổi.', advice: 'Hành động quyết đoán khi thời cơ rõ ràng và giữ sự tỉnh táo cho chu kỳ kế tiếp.' },
  { number: 56, nameVi: 'Hỏa Sơn Lữ', nameEn: 'The Wanderer', lower: '001', upper: '101', theme: 'Hành trình di chuyển, thích ứng nơi mới.', advice: 'Giữ sự khiêm tốn, rõ ràng giấy tờ/cam kết và tránh vướng vào tranh chấp nhỏ.' },
  { number: 57, nameVi: 'Thuần Tốn', nameEn: 'The Gentle Wind', lower: '011', upper: '011', theme: 'Thẩm thấu nhẹ nhàng, kiên trì và linh hoạt.', advice: 'Lựa chọn phương thức thuyết phục tinh tế và lặp lại thông điệp rõ ràng.' },
  { number: 58, nameVi: 'Thuần Đoài', nameEn: 'The Joyous Lake', lower: '110', upper: '110', theme: 'Niềm vui cởi mở và trao đổi học hỏi.', advice: 'Chia sẻ kiến thức chân thành và giữ nguyên tắc lành mạnh trong giao tiếp.' },
  { number: 59, nameVi: 'Phong Thủy Hoán', nameEn: 'Dispersion', lower: '010', upper: '011', theme: 'Hóa giải ngăn cách, làm tan băng rào cản.', advice: 'Mở lòng đối thoại để giải phóng sự căng thẳng tích tụ.' },
  { number: 60, nameVi: 'Thủy Trạch Tiết', nameEn: 'Limitation', lower: '110', upper: '010', theme: 'Giới hạn hợp lý giúp bảo toàn hệ thống.', advice: 'Thiết lập ngân sách, lịch trình và ranh giới vừa sức để thực hiện lâu dài.' },
  { number: 61, nameVi: 'Phong Trạch Trung Phu', nameEn: 'Inner Truth', lower: '110', upper: '011', theme: 'Sự chân thành nội tại tạo nên niềm tin.', advice: 'Nhất quán giữa lời nói và hành động, tránh phán đoán vội vàng.' },
  { number: 62, nameVi: 'Lôi Sơn Tiểu Quá', nameEn: 'Small Exceeding', lower: '001', upper: '100', theme: 'Chú trọng tiểu tiết, thích hợp việc nhỏ.', advice: 'Khiêm tốn, cẩn trọng từng chi tiết và hoãn lại các tham vọng quá sức.' },
  { number: 63, nameVi: 'Thủy Hỏa Ký Tế', nameEn: 'After Completion', lower: '101', upper: '010', theme: 'Đã hoàn thành một chu kỳ cân bằng.', advice: 'Đừng chủ quan sau thành công; duy trì bảo dưỡng và phòng ngừa xáo trộn nhỏ.' },
  { number: 64, nameVi: 'Hỏa Thủy Vị Tế', nameEn: 'Before Completion', lower: '010', upper: '101', theme: 'Chưa hoàn tất, cơ hội chuyển giao mở ra.', advice: 'Đánh giá cẩn trọng từng bước cuối cùng trước khi sang chặng mới.' },
];

export function findHexagramByBits(bitsBottomToTop: string): HexagramEntry {
  const lower = bitsBottomToTop.slice(0, 3);
  const upper = bitsBottomToTop.slice(3, 6);
  return (
    HEXAGRAMS_64.find((h) => h.lower === lower && h.upper === upper) ??
    HEXAGRAMS_64[0]
  );
}

export type LineValue = 6 | 7 | 8 | 9; // 6=Old Yin(moving), 7=Young Yang, 8=Young Yin, 9=Old Yang(moving)
export type LucThan = 'Phụ Mẫu' | 'Huynh Đệ' | 'Tử Tôn' | 'Thê Tài' | 'Quan Quỷ';

export interface EightPalaceInfo {
  palaceBinary: string;
  palaceName: string;
  palaceElement: string;
  generationIndex: number; // 0..7
  generationLabel: string; // Bát Thuần, Nhất Thế..Quy Hồn
  theLine: number; // 1..6
  ungLine: number; // 1..6
}

export interface HexagramLineDetail {
  position: 1 | 2 | 3 | 4 | 5 | 6;
  labelVi: string;
  positionSymbol: string; // e.g. 'Sơ Cửu', 'Lục Nhị'
  value: LineValue;
  isYang: boolean;
  isMoving: boolean;
  canChi: string; // Canonical Kinh Phòng Nạp Giáp
  element: string;
  lucThan: LucThan;
  roleBadge: 'Thế' | 'Ứng' | null;
}

export interface EnrichedHexagram extends HexagramEntry {
  lowerTrigram: Trigram;
  upperTrigram: Trigram;
  bits: string;
}

export interface IChingCastingResult {
  epistemicClass: 'SYMBOLIC';
  question: string;
  method: string;
  lines: LineValue[]; // index 0 = Hào 1 (bottom) .. index 5 = Hào 6 (top)
  movingLineIndices: number[]; // 1-based [1..6]
  primaryHexagram: EnrichedHexagram;
  transformedHexagram: EnrichedHexagram;
  nuclearHexagram: EnrichedHexagram;
  oppositeHexagram: EnrichedHexagram; // Quẻ Thác (invert all 6 lines)
  reverseHexagram: EnrichedHexagram; // Quẻ Tống (turn upside down)
  eightPalace: EightPalaceInfo;
  lineDetails: HexagramLineDetail[];
  elementDynamic: { relation: string; note: string };
  yangCount: number;
  yinCount: number;
  reflectionNote: string;
  castedAt: string;
}

const ELEMENT_ORDER_IC = ['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy'] as const;

const LINE_NAMES_VI = ['Sơ hào', 'Nhị hào', 'Tam hào', 'Tứ hào', 'Ngũ hào', 'Thượng hào'] as const;
const LINE_CLASSICAL_POS = ['Sơ', 'Nhị', 'Tam', 'Tứ', 'Ngũ', 'Thượng'] as const;

const GENERATION_LABELS = [
  'Bát Thuần', 'Nhất Thế', 'Nhị Thế', 'Tam Thế',
  'Tứ Thế', 'Ngũ Thế', 'Du Hồn', 'Quy Hồn',
] as const;

const THE_UNG_BY_GEN: ReadonlyArray<[number, number]> = [
  [6, 3], [1, 4], [2, 5], [3, 6], [4, 1], [5, 2], [4, 1], [3, 6],
];

// Canonical Kinh Phòng Nạp Giáp (bottom -> top for lower [0..2] and upper [3..5])
const NAP_GIAP_LOWER: Record<string, [string, string, string]> = {
  '111': ['Giáp Tý', 'Giáp Dần', 'Giáp Thìn'],
  '010': ['Mậu Dần', 'Mậu Thìn', 'Mậu Ngọ'],
  '001': ['Bính Thìn', 'Bính Ngọ', 'Bính Thân'],
  '100': ['Canh Tý', 'Canh Dần', 'Canh Thìn'],
  '011': ['Tân Sửu', 'Tân Hợi', 'Tân Dậu'],
  '101': ['Kỷ Mão', 'Kỷ Sửu', 'Kỷ Hợi'],
  '000': ['Ất Mùi', 'Ất Tỵ', 'Ất Mão'],
  '110': ['Đinh Tỵ', 'Đinh Mão', 'Đinh Sửu'],
};

const NAP_GIAP_UPPER: Record<string, [string, string, string]> = {
  '111': ['Nhâm Ngọ', 'Nhâm Thân', 'Nhâm Tuất'],
  '010': ['Mậu Thân', 'Mậu Tuất', 'Mậu Tý'],
  '001': ['Bính Tuất', 'Bính Tý', 'Bính Dần'],
  '100': ['Canh Ngọ', 'Canh Thân', 'Canh Tuất'],
  '011': ['Tân Mùi', 'Tân Tỵ', 'Tân Mão'],
  '101': ['Kỷ Dậu', 'Kỷ Mùi', 'Kỷ Tỵ'],
  '000': ['Quý Sửu', 'Quý Hợi', 'Quý Dậu'],
  '110': ['Đinh Hợi', 'Đinh Dậu', 'Đinh Mùi'],
};

const BRANCH_EL_MAP: Record<string, string> = {
  Tý: 'Thủy', Sửu: 'Thổ', Dần: 'Mộc', Mão: 'Mộc',
  Thìn: 'Thổ', Tỵ: 'Hỏa', Ngọ: 'Hỏa', Mùi: 'Thổ',
  Thân: 'Kim', Dậu: 'Kim', Tuất: 'Thổ', Hợi: 'Thủy',
};

function flipBitAt(bits: string, idx: number): string {
  return bits.slice(0, idx) + (bits[idx] === '1' ? '0' : '1') + bits.slice(idx + 1);
}

// Build complete canonical 64-entry Bát Cung table mathematically (8 palaces x 8 generations = 64 unique)
const EIGHT_PALACE_LOOKUP: Map<string, EightPalaceInfo> = (() => {
  const map = new Map<string, EightPalaceInfo>();
  for (const trig of Object.values(TRIGRAMS)) {
    const root = `${trig.binary}${trig.binary}`;
    const seq: string[] = [root];
    seq.push(flipBitAt(seq[0], 0)); // Nhất Thế
    seq.push(flipBitAt(seq[1], 1)); // Nhị Thế
    seq.push(flipBitAt(seq[2], 2)); // Tam Thế
    seq.push(flipBitAt(seq[3], 3)); // Tứ Thế
    seq.push(flipBitAt(seq[4], 4)); // Ngũ Thế
    seq.push(flipBitAt(seq[5], 3)); // Du Hồn (flip line 4 back)
    // Quy Hồn (lower trigram returns to palace root)
    seq.push(`${trig.binary}${seq[6].slice(3, 6)}`);

    seq.forEach((bits, genIdx) => {
      const [theLine, ungLine] = THE_UNG_BY_GEN[genIdx];
      map.set(bits, {
        palaceBinary: trig.binary,
        palaceName: trig.nameVi,
        palaceElement: trig.element,
        generationIndex: genIdx,
        generationLabel: GENERATION_LABELS[genIdx],
        theLine,
        ungLine,
      });
    });
  }
  return map;
})();

export function getHexagramPalaceInfo(bitsBottomToTop: string): EightPalaceInfo {
  return (
    EIGHT_PALACE_LOOKUP.get(bitsBottomToTop) ?? {
      palaceBinary: '111',
      palaceName: 'Càn',
      palaceElement: 'Kim',
      generationIndex: 0,
      generationLabel: 'Bát Thuần',
      theLine: 6,
      ungLine: 3,
    }
  );
}

function resolveLucThan(palaceEl: string, lineEl: string): LucThan {
  const pi = ELEMENT_ORDER_IC.indexOf(palaceEl as (typeof ELEMENT_ORDER_IC)[number]);
  const li = ELEMENT_ORDER_IC.indexOf(lineEl as (typeof ELEMENT_ORDER_IC)[number]);
  if (pi === -1 || li === -1 || pi === li) return 'Huynh Đệ';
  const diff = (li - pi + 5) % 5; // Mộc(0)->Hỏa(1)->Thổ(2)->Kim(3)->Thủy(4)
  if (diff === 1) return 'Tử Tôn';    // Ta sinh
  if (diff === 4) return 'Phụ Mẫu';   // Sinh ta
  if (diff === 2) return 'Thê Tài';   // Ta khắc
  return 'Quan Quỷ';                  // Khắc ta
}

function computeTrigramElementDynamic(upperEl: string, lowerEl: string): { relation: string; note: string } {
  const ui = ELEMENT_ORDER_IC.indexOf(upperEl as (typeof ELEMENT_ORDER_IC)[number]);
  const li = ELEMENT_ORDER_IC.indexOf(lowerEl as (typeof ELEMENT_ORDER_IC)[number]);
  if (ui === -1 || li === -1 || ui === li) {
    return {
      relation: 'Tỷ hòa (Đồng hành)',
      note: `Ngoại quái (${upperEl}) và Nội quái (${lowerEl}) cùng hành — khí lực đồng nhất, nhấn mạnh sự nhất quán.`,
    };
  }
  const diff = (li - ui + 5) % 5;
  if (diff === 1) {
    return {
      relation: 'Ngoại sinh Nội (Tương sinh)',
      note: `Hoàn cảnh (${upperEl}) nuôi dưỡng nền tảng bên trong (${lowerEl}) — thuận lợi tích lũy và tiếp nhận.`,
    };
  }
  if (diff === 4) {
    return {
      relation: 'Nội sinh Ngoại (Tiết khí)',
      note: `Nội lực (${lowerEl}) thúc đẩy biểu hiện ra ngoài (${upperEl}) — cần cân đối năng lượng, tránh dốc sức quá nhanh.`,
    };
  }
  if (diff === 2) {
    return {
      relation: 'Ngoại khắc Nội (Áp lực)',
      note: `Bối cảnh bên ngoài (${upperEl}) thử thách nền tảng bên trong (${lowerEl}) — ưu tiên phòng thủ và củng cố nội tại.`,
    };
  }
  return {
    relation: 'Nội khắc Ngoại (Chủ động)',
    note: `Nội lực (${lowerEl}) kiểm soát hoàn cảnh (${upperEl}) — phù hợp hành động có kỷ luật và ranh giới rõ.`,
  };
}

function enrichHex(bits: string): EnrichedHexagram {
  const entry = findHexagramByBits(bits);
  return {
    ...entry,
    bits,
    lowerTrigram: TRIGRAMS[entry.lower],
    upperTrigram: TRIGRAMS[entry.upper],
  };
}

function buildLineDetails(
  lines: LineValue[],
  primaryBits: string,
  palaceInfo: EightPalaceInfo
): HexagramLineDetail[] {
  const lower = primaryBits.slice(0, 3);
  const upper = primaryBits.slice(3, 6);
  const napGiapAll = [
    ...(NAP_GIAP_LOWER[lower] ?? ['Giáp Tý', 'Giáp Dần', 'Giáp Thìn']),
    ...(NAP_GIAP_UPPER[upper] ?? ['Nhâm Ngọ', 'Nhâm Thân', 'Nhâm Tuất']),
  ];

  return lines.map((value, idx) => {
    const pos = (idx + 1) as 1 | 2 | 3 | 4 | 5 | 6;
    const isYang = value === 7 || value === 9;
    const isMoving = value === 6 || value === 9;
    const canChi = napGiapAll[idx];
    const branch = canChi.split(' ')[1] ?? 'Tý';
    const element = BRANCH_EL_MAP[branch] ?? 'Thủy';
    const roleBadge: 'Thế' | 'Ứng' | null =
      pos === palaceInfo.theLine ? 'Thế' : pos === palaceInfo.ungLine ? 'Ứng' : null;
    const haoNum = isYang ? 'Cửu' : 'Lục';
    const positionSymbol =
      pos === 1 || pos === 6
        ? `${LINE_CLASSICAL_POS[idx]} ${haoNum}`
        : `${haoNum} ${LINE_CLASSICAL_POS[idx]}`;

    return {
      position: pos,
      labelVi: LINE_NAMES_VI[idx],
      positionSymbol,
      value,
      isYang,
      isMoving,
      canChi,
      element,
      lucThan: resolveLucThan(palaceInfo.palaceElement, element),
      roleBadge,
    };
  });
}

export function interpretIChingLines(
  lines: LineValue[],
  question: string,
  method = 'Gieo 3 đồng xu (6 hào từ dưới lên)'
): IChingCastingResult {
  if (lines.length !== 6) {
    throw new Error('Kinh Dịch yêu cầu đúng 6 hào (từ Hào 1 đến Hào 6).');
  }
  const primaryBits = lines.map((v) => (v === 7 || v === 9 ? '1' : '0')).join('');
  const transformedBits = lines
    .map((v) => {
      if (v === 6) return '1'; // old yin -> yang
      if (v === 9) return '0'; // old yang -> yin
      return v === 7 ? '1' : '0';
    })
    .join('');
  const nuclearBits = `${primaryBits[1]}${primaryBits[2]}${primaryBits[3]}${primaryBits[2]}${primaryBits[3]}${primaryBits[4]}`;
  const oppositeBits = primaryBits
    .split('')
    .map((b) => (b === '1' ? '0' : '1'))
    .join('');
  const reverseBits = primaryBits.split('').reverse().join('');

  const movingLineIndices = lines
    .map((v, i) => (v === 6 || v === 9 ? i + 1 : null))
    .filter((v): v is number => v !== null);

  const primaryHexagram = enrichHex(primaryBits);
  const transformedHexagram = enrichHex(transformedBits);
  const nuclearHexagram = enrichHex(nuclearBits);
  const oppositeHexagram = enrichHex(oppositeBits);
  const reverseHexagram = enrichHex(reverseBits);
  const eightPalace = getHexagramPalaceInfo(primaryBits);
  const lineDetails = buildLineDetails(lines, primaryBits, eightPalace);

  const yangCount = primaryBits.split('').filter((b) => b === '1').length;
  const yinCount = 6 - yangCount;
  const elementDynamic = computeTrigramElementDynamic(
    primaryHexagram.upperTrigram.element,
    primaryHexagram.lowerTrigram.element
  );

  return {
    epistemicClass: 'SYMBOLIC',
    question: question.trim() || 'Chiêm nghiệm tình huống hiện tại',
    method,
    lines,
    movingLineIndices,
    primaryHexagram,
    transformedHexagram,
    nuclearHexagram,
    oppositeHexagram,
    reverseHexagram,
    eightPalace,
    lineDetails,
    elementDynamic,
    yangCount,
    yinCount,
    reflectionNote:
      movingLineIndices.length === 0
        ? 'Không có hào động: trọng tâm đặt vào tượng và lời khuyên tổng quát của Quẻ Chủ.'
        : `Có ${movingLineIndices.length} hào động (${movingLineIndices.map((i) => `Hào ${i}`).join(', ')}): tượng trưng cho điểm chuyển hóa từ ${primaryHexagram.nameVi} sang ${transformedHexagram.nameVi}.`,
    castedAt: new Date().toISOString(),
  };
}

/**
 * Deterministic Mai Hoa Dịch Số (Plum Blossom Numerology) cast by exact Lunar date/time.
 * Tiên Thiên Bát Quái: 1=Càn, 2=Đoài, 3=Ly, 4=Chấn, 5=Tốn, 6=Khảm, 7=Cấn, 8=Khôn.
 */
const TIEN_THIEN_BINARY: Record<number, string> = {
  1: '111', 2: '110', 3: '101', 4: '100',
  5: '011', 6: '010', 7: '001', 8: '000',
};

export function castMaiHoaByDateTime(
  date: Date,
  tzOffsetHours = 7,
  question = ''
): IChingCastingResult {
  const localMs = date.getTime() + tzOffsetHours * 3600_000;
  const local = new Date(localMs);
  const sDay = local.getUTCDate();
  const sMonth = local.getUTCMonth() + 1;
  const sYear = local.getUTCFullYear();
  const sHour = local.getUTCHours();

  const lunar = convertSolarToLunar(sDay, sMonth, sYear, tzOffsetHours);
  const yearSB = getYearStemBranchByLunar(lunar.year);
  const hourBranchIdx = getHourBranchIndex(sHour);

  const yNum = yearSB.branch + 1; // Tý=1..Hợi=12
  const mNum = lunar.month;
  const dNum = lunar.day;
  const hNum = hourBranchIdx + 1;

  const upperNum = ((yNum + mNum + dNum) % 8) || 8;
  const lowerNum = ((yNum + mNum + dNum + hNum) % 8) || 8;
  const movingLine = ((yNum + mNum + dNum + hNum) % 6) || 6;

  const bits = `${TIEN_THIEN_BINARY[lowerNum]}${TIEN_THIEN_BINARY[upperNum]}`;
  const lines: LineValue[] = bits.split('').map((b, idx) => {
    const isMoving = idx + 1 === movingLine;
    if (b === '1') return isMoving ? 9 : 7;
    return isMoving ? 6 : 8;
  });

  const hh = String(sHour).padStart(2, '0');
  const mm = String(local.getUTCMinutes()).padStart(2, '0');
  const label = `Mai Hoa Dịch Số (${String(lunar.day).padStart(2, '0')}/${String(lunar.month).padStart(2, '0')} ÂL · ${hh}:${mm})`;
  return interpretIChingLines(lines, question || 'Chiêm nghiệm thời khắc hiện tại', label);
}

/**
 * Deterministic seed-based 3-coin simulation (useful for unit tests and reproducible verification).
 */
export function castIChingDeterministic(seed: string, question: string): IChingCastingResult {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const lines: LineValue[] = [];
  for (let l = 0; l < 6; l++) {
    let sum = 0;
    for (let c = 0; c < 3; c++) {
      hash ^= hash << 13;
      hash ^= hash >>> 17;
      hash ^= hash << 5;
      const bit = (Math.abs(hash) % 2 === 0) ? 2 : 3;
      sum += bit;
    }
    lines.push(sum as LineValue);
  }
  return interpretIChingLines(lines, question, 'Phép gieo 3 đồng xu (xác định theo hạt giống)');
}

/** Toss 3 antique bronze coins once (CSPRNG), returning exact faces [2|3, 2|3, 2|3] & line sum 6..9. */
export function tossThreeCoinsOnce(): { faces: [2 | 3, 2 | 3, 2 | 3]; value: LineValue } {
  const faces: (2 | 3)[] = [];
  for (let c = 0; c < 3; c++) {
    const r =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
        : Math.random();
    faces.push(r < 0.5 ? 2 : 3);
  }
  const sum = (faces[0] + faces[1] + faces[2]) as LineValue;
  return { faces: [faces[0], faces[1], faces[2]], value: sum };
}

export function castIChingRandom(question: string): IChingCastingResult {
  const lines: LineValue[] = [];
  for (let l = 0; l < 6; l++) {
    lines.push(tossThreeCoinsOnce().value);
  }
  return interpretIChingLines(lines, question, 'Gieo 3 đồng xu ngẫu nhiên (CSPRNG)');
}

