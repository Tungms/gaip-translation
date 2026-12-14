# Tasks

## 1. Khởi tạo Package Plugin `@sungroup/gaip-translation`

- [x] 1.1 Khởi tạo cấu trúc package `@sungroup/gaip-translation` theo chuẩn `gaip-plugin-dev` (`package.json` pin `zod@4.6.6`, `cordis.patch.yml`, `tsconfig.json`, `locale/vi.json`, `locale/en.json`, `assets/icon.svg`, script build Host bằng TypeScript/tsdown và Client bằng `esbuild` bọc `window.__ModuleLoader__.load` với external `PLATFORM_MODULES`) và xác minh `pnpm install && pnpm run typecheck && pnpm run build` chạy sạch không lỗi.
- [x] 1.2 Cấu hình Vitest và khung kiểm thử nền, xác minh `pnpm test` chạy thành công với smoke test tải module plugin và xác thực `export const inject` là mảng chuỗi hợp lệ.

## 2. Kho Quy Tắc Dịch 2 Tầng & Lưu Trữ Bền Vững (`translation-rule-store`)

- [x] 2.1 Định nghĩa Zod schema cho `LanguageRuleSet` (Tầng 1), `ContextProfile` (Tầng 2), `RuleAuditEntry` cùng bộ hợp nhất `resolveEffectiveRules(targetLang, contextId?, promptText?)` và kiểm chứng bằng unit test cho các trường hợp mặc định, ghi đè Tầng 2, ngôn ngữ tắt (`enabled=false`), ngôn ngữ chưa cấu hình và lọc Glossary theo văn bản nguồn.
- [x] 2.2 Triển khai lớp lưu trữ kép (`RuleStore`): `AccessTokenProvider` 0-dependency + Firestore REST v1 (collection `gaip_translation_rules` & `gaip_translation_audit`) trên Cloud Run và tự động fallback sang `ctx.storage.domain` (`gaip_translation_rules`, `close()` trả Promise của `domain.close()`) trên Desktop kèm bộ dữ liệu mẫu ban đầu (`en`, `vi`), xác minh bằng unit test CRUD, vòng đời `open/close` không lỗi hot-reload và mô phỏng fallback khi Metadata Server không khả dụng.
- [x] 2.3 Triển khai bộ parse/export CSV và JSON cho bảng Glossary (chế độ `merge` và `replace`, kiểm định trường bắt buộc và báo rõ dòng lỗi), xác minh bằng unit test có cả trường hợp trích dẫn CSV tiếng Việt/UTF-8, trùng khóa và dữ liệu sai định dạng.
- [x] 2.4 Đăng ký các exact API route `/api/gaip-translation/rules`, `/api/gaip-translation/rules-delete`, `/api/gaip-translation/glossary-import`, `/api/gaip-translation/audit` qua `ctx.connection.fetch.register` kèm trích xuất email từ header IAP/`oauth2-proxy` (fallback `"local-user"`) ghi `updatedBy` và Audit Log, xác minh bằng test tích hợp HTTP giả lập cả header Cloud Run và môi trường Desktop.

## 3. Động Cơ Dịch & Xử Lý `.docx` Thuần Node.js (`docx-ooxml-engine`)

- [x] 3.1 Triển khai lớp gọi LLM one-shot (`ctx.llm.stream` + `ctx.agentDefaultModel.currentSelection()`), dựng prompt bám sát quy tắc 2 tầng và bộ hậu kiểm xác định (`postCheckTranslation`: phát hiện từ cấm `doNotUse` và thuật ngữ `keepOriginal` bị dịch sai), xác minh bằng unit test với mock LLM stream.
- [x] 3.2 Triển khai bộ đọc và dịch in-place OOXML (`.docx`) thuần Node.js (`fflate`/`jszip` + `fast-xml-parser` `preserveOrder: true`): quét `document.xml`, `header*.xml`, `footer*.xml`, `footnotes.xml`, `endnotes.xml`, chuẩn hóa gộp `<w:r>` cùng `<w:rPr>`, đánh dấu thẻ `<g id="k">` bảo toàn inline bold/italic/color kèm fallback an toàn, chia lô chunking có ngữ cảnh liền kề và tôn trọng `AbortSignal`; xác minh bằng unit test round-trip trên mẫu `.docx` có bảng, header/footer, ảnh và inline style cùng kịch bản hủy giữa chừng và lỗi file hỏng/`.doc`.
- [x] 3.3 Triển khai bộ dựng `.docx` mới on-demand từ văn bản/Markdown cấu trúc (tiêu đề, H1–H4, đoạn văn, danh sách, bảng) bằng thư viện `docx` thuần JS, xác minh bằng unit test mở lại tệp `.docx` sinh ra kiểm tra đúng cấu trúc OOXML và nội dung.
- [x] 3.4 Triển khai kho tệp `.docx` tạm (`$DSH_HOME/storages/gaip_translation/tmp/` với bộ dọn TTL 24h gắn `ctx.effect`), endpoint `POST /api/gaip-translation/export-docx` và `GET /api/gaip-translation/download?id=<uuid>` (kiểm tra UUID chặt chống path traversal, trả đúng `Content-Type` và `Content-Disposition: attachment`), xác minh bằng test tích hợp tải nhị phân hợp lệ và trả 404 cho mã không tồn tại/hết hạn/path traversal.

## 4. Bộ Nạp Đầu Vào Link Web & Google Docs Công Khai (`web-gdocs-ingestion`)

- [x] 4.1 Triển khai SSRF guard (chặn giao thức ngoài `http/https`, `localhost`, dải IP nội bộ/metadata `169.254.169.254`, giới hạn redirect <= 5, timeout 30s và trần 15 MB) và bộ tải Google Docs công khai (`docs.google.com/document/d/<DOC_ID>/export?format=docx`, xác thực magic bytes ZIP để phân biệt với trang HTML khóa quyền và trả thông báo hướng dẫn rõ), xác minh bằng unit test cho link public, link private trả HTML/403, URL nội bộ bị chặn và tệp quá dung lượng.
- [x] 4.2 Triển khai bộ nạp đường dẫn web công khai (HTTP fetch → bóc tách cấu trúc tiêu đề/heading/đoạn/danh sách/bảng thuần JS, tự fallback `/usr/bin/chromium --headless=new --no-sandbox --dump-dom` có mutex giới hạn 1 tiến trình và timeout 20s khi gặp khung SPA rỗng, báo rõ khi bị chặn/đăng nhập), xác minh bằng unit test với HTML bài báo chuẩn, trang SPA giả lập và trang lỗi 401/403.

## 5. Tự Động Kích Hoạt Trong Mọi Chat & Bộ Host Tools (`chat-auto-translation`)

- [x] 5.1 Đăng ký 5 Host tool toàn cục qua `ctx.tools.register` (`translation_get_rules`, `translation_translate_text`, `translation_translate_url`, `translation_translate_docx`, `translation_export_docx`) nối với RuleStore, OOXML Engine và Ingestion, kèm endpoint `POST /api/gaip-translation/test-translate`, xác minh bằng unit test cho cả 4 loại đầu vào (copy-paste, `.docx` attachment path, Google Docs công khai, link web) và đầu ra tương ứng.
- [x] 5.2 Triển khai lớp tự động kích hoạt trong mọi cuộc chat gồm skill động `ctx.skills.registerProvider` (tự invalidate khi Kho quy tắc thay đổi, hỗ trợ lệnh `/dich`) và hook `ctx.on('agent/pre-step', ...)` chỉ bơm nhắc nhở buộc tra cứu quy tắc khi phát hiện ý định dịch (không chạm cuộc chat thường, hoạt động xuyên preset `minimal`/`standard`/`ptc`/`genai`), xác minh bằng unit test các mẫu câu tiếng Việt/Anh, `/dich` và câu hỏi chat thông thường.

## 6. Giao Diện Client UI — Dashboard Kho Quy Tắc & Thẻ Chat

- [x] 6.1 Xây dựng trang Dashboard **Kho quy tắc dịch** đăng ký vào `sidebar.panellist` + `main` (3 tab: *Quy tắc theo Ngôn ngữ* với Tầng 1 & Tầng 2, *Glossary & Từ cấm* kèm tìm kiếm và Import/Export CSV/JSON, *Thử dịch nhanh & Lịch sử Audit Log*), toàn bộ chữ qua `locale/vi.json` & `locale/en.json` dùng thương hiệu "GenAI Platform" và CSS variables hỗ trợ Dark/Light mode; xác minh build `lib/client.js` sạch không bundle trùng `react` và pass unit/render test.
- [x] 6.2 Xây dựng thẻ kết quả dịch tùy biến đăng ký vào slot `tool.call.toolview` cho các tool dịch của plugin (hiển thị badge ngôn ngữ đích, hồ sơ ngữ cảnh, số thuật ngữ khớp, cảnh báo hậu kiểm, nút **Tải xuống `.docx`** cho đầu vào `.docx`/Google Docs và nút **Xuất & Tải `.docx`** on-demand cho văn bản/link web), xác minh render đúng ở các pha `preparing`/`start`/`result` và kích hoạt tải xuống hoạt động qua API `/api/gaip-translation/download`.

## 7. Kiểm Định Tích Hợp Toàn Trình & Đóng Gói

- [x] 7.1 Viết bộ kiểm thử tích hợp end-to-end giả lập đủ 4 luồng đầu vào (copy-paste → văn bản + xuất `.docx` on-demand; link web → văn bản + xuất `.docx`; Google Docs công khai → `.docx` in-place; tệp `.docx` đính kèm → `.docx` in-place) kiểm chứng tuân thủ Glossary/từ cấm và chạy `pnpm run typecheck && pnpm test && pnpm run build && pnpm pack --dry-run` đảm bảo gói đóng gói đầy đủ `lib/index.js`, `lib/client.js`, `locale/*.json`, `assets/icon.svg`, `cordis.patch.yml`.
- [ ] 7.2 Bổ sung `README.md` và `docs/DETAIL.md` tiếng Việt hướng dẫn cài đặt qua Plugin Hub, cách cấu hình Kho quy tắc 2 tầng và xử lý sự cố (Google Docs khóa quyền, trang SPA) *(đã hoàn thiện `README.md` & `docs/DETAIL.md`)*, đồng thời xác minh cài thử plugin trên GenAI Platform (kiểm tra công tắc bật sau khi tải lại trang, Dashboard hiển thị đúng và lệnh *"dịch cho tôi ..."* trong chat mới kích hoạt đúng quy tắc).
