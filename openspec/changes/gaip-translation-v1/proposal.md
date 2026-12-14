# Proposal

## Why

Đội ngũ Marcom và các đơn vị trong Sun Group thường xuyên phải dịch văn bản, đường dẫn web, tài liệu Google Docs và tệp `.docx` sang nhiều ngôn ngữ khác nhau, nhưng việc dịch thủ công trong chat thường không đồng nhất về thuật ngữ thương hiệu (Glossary), danh xưng, văn phong và làm mất toàn bộ định dạng khi dịch tệp `.docx`. Cần một plugin tích hợp trên GenAI Platform (`marcom-harness`) để bất kỳ phiên chat nào khi người dùng gõ yêu cầu dịch (như *"dịch cho tôi ..."*) đều tự động tuân thủ bộ quy tắc theo từng ngôn ngữ được quản trị tập trung, đồng thời xuất bản dịch văn bản tương ứng và tệp `.docx` giữ nguyên cấu trúc.

## What Changes

- Tạo plugin tích hợp ngoài repo **`@sungroup/gaip-translation`** cài đặt 1 lần qua Plugin Hub, chạy đồng nhất trên cả Cloud Run Web và Desktop mà không sửa mã nguồn lõi `marcom-harness`.
- Bổ sung lớp tự động kích hoạt trong mọi cuộc chat (`agent/pre-step`, skill động qua `ctx.skills.registerProvider`, và bộ tool toàn cục qua `ctx.tools.register`) để mọi yêu cầu dịch tự nhiên (hoặc `/dich`) đều buộc tra cứu Kho quy tắc dịch trước khi dịch, kèm thẻ kết quả tùy biến trong dòng chat (`tool.call.toolview`) có badge quy tắc, cảnh báo hậu kiểm và nút tải/xuất `.docx`.
- Xây dựng **Kho quy tắc dịch (Translation Rule Store)** dạng trang Dashboard độc lập trên Sidebar (`sidebar.panellist` + `main`) theo mô hình **2 tầng**: *Tầng 1 — Quy tắc mặc định theo ngôn ngữ đích* (Glossary cố định, giữ nguyên thương hiệu, từ cấm, văn phong, định dạng, ví dụ mẫu) và *Tầng 2 — Hồ sơ ngữ cảnh tùy chọn* (Báo chí/PR, Marketing/Brochure, Pháp lý, Phát biểu Lãnh đạo...), cho phép toàn bộ thành viên trong team cùng chỉnh sửa có ghi vết email và lịch sử thay đổi, hỗ trợ Import/Export CSV/JSON và thử dịch nhanh.
- Xây dựng **Động cơ xử lý `.docx` thuần Node.js** (không phụ thuộc Python hay LibreOffice vốn không có trên Cloud Run): dịch in-place trực tiếp trên OOXML giữ nguyên bố cục/font/bảng/header/footer/ảnh cho đầu vào `.docx` và Google Docs; dựng `.docx` sạch on-demand cho đầu vào văn bản copy-paste và đường dẫn web.
- Hỗ trợ đủ 4 nguồn đầu vào trong chat: văn bản copy-paste, tệp `.docx` đính kèm, đường dẫn web (HTTP fetch bóc cấu trúc + fallback Chromium trên Cloud Run cho trang SPA), và đường dẫn Google Docs chia sẻ công khai (*Anyone with the link*, xuất thẳng `.docx`).

## Capabilities

### New Capabilities
- `chat-auto-translation`: Cơ chế tự động phát hiện yêu cầu dịch trong bất kỳ cuộc chat nào, bắt buộc tra cứu quy tắc dịch theo ngôn ngữ/ngữ cảnh, gọi động cơ dịch, kiểm tra hậu dịch theo Glossary/từ cấm và hiển thị thẻ kết quả kèm nút tải/xuất `.docx` ngay trong dòng chat.
- `translation-rule-store`: Kho quản trị quy tắc dịch 2 tầng (Ngôn ngữ mặc định + Hồ sơ ngữ cảnh tùy chọn), giao diện Dashboard trên Sidebar, lưu trữ bền vững (Firestore REST trên Cloud Run + fallback cục bộ trên Desktop), phân vết email người sửa (Audit Log), Import/Export CSV/JSON và thử dịch nhanh.
- `docx-ooxml-engine`: Động cơ đọc, dịch in-place giữ nguyên định dạng OOXML (đoạn văn, inline style, bảng, header/footer, footnote, ảnh), dựng file `.docx` mới on-demand từ văn bản/bài viết web, và cung cấp endpoint tải nhị phân `.docx` an toàn cho cả Web và Desktop.
- `web-gdocs-ingestion`: Bộ nạp đầu vào cho đường dẫn web (bóc cấu trúc heading/đoạn/danh sách/bảng + fallback Chromium cho trang SPA) và đường dẫn Google Docs công khai (tải trực tiếp dạng `.docx` và xử lý rõ ràng trường hợp tài liệu bị khóa quyền).

### Modified Capabilities
<!-- Không thay đổi yêu cầu của capability sẵn có (repo plugin mới hoàn toàn). -->

## Impact

- **Repo & Đóng gói:** Tạo package ngoài repo `@sungroup/gaip-translation` tại `/Users/tungms/gaip-plugins/gaip-translation`, tuân thủ chuẩn `dsh` `^0.2.3-alpha.4` (`cordis.patch.yml`, `lib/index.js`, `lib/client.js`, `locale/vi.json`, `locale/en.json`, `icon.svg`).
- **Tích hợp `marcom-harness` (không sửa core):** Sử dụng các API có sẵn đã xác minh: `ctx.tools`, `ctx.skills`, `ctx.systemPrompt`, event `agent/pre-step`, `ctx.llm`, `ctx.agentDefaultModel`, `ctx.connection.fetch`, `ctx.storage`, và Client UI slots `sidebar.panellist`, `main`, `tool.call.toolview`.
- **Phụ thuộc runtime:** Thuần Node.js 24 ESM; pin `zod@4.6.6`; bổ sung thư viện thuần JS xử lý ZIP/XML và tạo `.docx` (`fflate`/`jszip`, `fast-xml-parser`, `docx`, bộ bóc tách HTML nhẹ); không thêm dependency GCP SDK (dùng REST 0-dependency qua Cloud Run Metadata Server ADC).
- **Hạ tầng GCP:** Tận dụng sẵn quyền `roles/datastore.user` (Firestore) và binary `/usr/bin/chromium` trên Cloud Run; tự fallback sang lưu trữ cục bộ (`ctx.storage.domain`) và HTTP fetch thuần trên Desktop.
