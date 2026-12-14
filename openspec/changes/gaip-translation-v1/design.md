# Design

## Context

Xem `proposal.md` (mục Why & What Changes) để nắm bài toán và phạm vi tính năng. Về mặt kỹ thuật, plugin `@sungroup/gaip-translation` chạy như một **out-of-tree plugin** trên bản phân phối GenAI Platform (`marcom-harness`, nền tảng DeepSeek Harness `0.2.3-alpha.4` / Cordis `4.2.0-alpha.3`) với các ràng buộc hạ tầng đã xác minh trực tiếp trong mã nguồn:

- **Runtime Cloud Run Web (`deploy/gcp/Dockerfile`):** Base `node:24.22.3-bookworm-slim` chỉ có Node.js 24, `chromium` (`/usr/bin/chromium`), `ffmpeg`, `git`, `ripgrep`; **không có Python 3, `python-docx`, LibreOffice hay Pandoc**. Do đó `skill-office` và `tool-document` có sẵn không chạy được trên Cloud Run.
- **Kích hoạt trong mọi chat:** `ctx.tools.register` đăng ký vào global layer (mọi preset `standard`, `ptc`, `minimal`, `genai` đều thấy); `ctx.skills.registerProvider` đăng ký skill động (tự hiện trong `<available_skills>` và bắt cú pháp `/dich`); `agent/pre-step` cho phép bơm nhắc nhở ngắn theo lượt mà xuyên qua cả preset `minimal` (`complete: true`).
- **Tệp đính kèm `.docx`:** Trên Web & Desktop, tệp đính kèm được Host lưu nguyên bản tại `$DSH_HOME/attachments/v1/files/<sha256>/<filename>.docx` và truyền đường dẫn tuyệt đối trên Host vào ngữ cảnh mô hình.
- **Lưu trữ & Danh tính Cloud Run:** Service account `app-runtime-sa@sgr-hack-agentcore` đã được cấp sẵn `roles/datastore.user` (Firestore); `ctx.connection.fetch.register` nhận đầy đủ header email từ IAP (`x-goog-authenticated-user-email`) hoặc `oauth2-proxy` (`x-forwarded-email`), còn Host tool `execute` chạy dưới quyền `owner` dùng chung (không nhận header HTTP).
- **Quy ước runtime Cordis/DSH bắt buộc:** `export const inject` phải là mảng chuỗi (tuyệt đối không dùng object `{ required, optional }`); pin `zod` đúng `4.6.6` để tránh `tsc` OOM; tên `storageDomain` khớp regex `^[a-z][a-z0-9_]*$`; `close()` phải trả về Promise của `domain.close()` để tránh `DomainError [already-open]` khi hot-reload; các route `ctx.connection.fetch.register` phải là exact path dưới `/api/...`.

## Goals / Non-Goals

**Goals:**
- Đóng gói trọn bộ trong **1 plugin độc lập ngoài repo** (`@sungroup/gaip-translation`), cài/gỡ/nâng cấp 1 lần qua Plugin Hub, chạy đồng nhất trên cả Cloud Run Web và Desktop.
- Đảm bảo độ tin cậy cao khi kích hoạt dịch theo quy tắc trong **bất kỳ cuộc chat nào** mà không làm phình system prompt của các cuộc chat thông thường.
- Xử lý đọc, dịch in-place giữ định dạng và tạo mới `.docx` **100% bằng Node.js/TypeScript** (0 phụ thuộc Python/LibreOffice).
- Quản trị Kho quy tắc dịch **2 tầng** (Ngôn ngữ mặc định + Hồ sơ ngữ cảnh tùy chọn) bền vững, đa người dùng, có ghi vết email và Audit Log.

**Non-Goals:**
- Không hỗ trợ Google Docs nội bộ/private yêu cầu OAuth2 cá nhân hoặc Google Drive API Service Account ở bản v1 (chỉ hỗ trợ link công khai *Anyone with the link*).
- Không chuyển đổi hoặc dịch tệp `.doc` nhị phân cũ, `.pdf` scan/OCR, `.pptx` hay `.xlsx` ở v1.
- Không xuất chế độ song ngữ 2 cột / xen kẽ đoạn trong v1 (chỉ xuất bản dịch tương ứng 1-1 theo nguồn).
- Không sửa mã nguồn lõi `marcom-harness` hay Dockerfile production.

## Decisions

### 1. Kiến trúc 1 plugin tích hợp ngoài repo với 2 module nội bộ
- **Lựa chọn:** Một package duy nhất `@sungroup/gaip-translation` chứa cả Host Layer (`lib/index.js`: Auto-activation, Translation/OOXML Engine, Rule Store, HTTP routes) lẫn Client UI Layer (`lib/client.js`: Sidebar Dashboard + Inline Chat Tool Cards).
- **Lý do:** Chia sẻ trực tiếp `RuleStore` trong cùng process mà không cần định nghĩa Cordis service contract liên-plugin; tránh lỗi lệch phiên bản hoặc plugin Dịch bị treo `PENDING` nếu thiếu plugin Kho quy tắc.
- **Phương án đã cân nhắc:** (i) Tách 2 plugin độc lập nối qua Cordis service — tăng gánh nặng vận hành cài 2 lần trên Plugin Hub; (ii) Đưa engine vào `packages/bundle/genai` — buộc build/redeploy lại toàn bộ Cloud Run mỗi lần sửa logic dịch.

### 2. Cơ chế tự động kích hoạt 3 lớp trong mọi cuộc chat
- **Lựa chọn:** Kết hợp:
  1. `ctx.tools.register(...)` (global) đăng ký 5 tool: `translation_get_rules`, `translation_translate_text`, `translation_translate_url`, `translation_translate_docx`, `translation_export_docx`.
  2. `ctx.skills.registerProvider(...)` đăng ký skill `dich` / `gaip-translate` có mô tả động cập nhật danh sách ngôn ngữ & ngữ cảnh đang bật (gọi `control.invalidate()` mỗi khi Kho quy tắc thay đổi), tự hỗ trợ lệnh tắt `/dich`.
  3. Hook `ctx.on('agent/pre-step', ...)` chạy bộ nhận diện nhẹ (regex/từ khóa ý định dịch như `dịch cho tôi`, `dịch giúp`, `dịch đoạn`, `dịch file`, `dịch link`, `translate`, `/dich`) trên tin nhắn user mới nhất của lượt hiện tại; **chỉ khi khớp** mới nối thêm một nhắc nhở ngắn bắt buộc gọi tool tra cứu Kho quy tắc dịch trước khi dịch.
- **Lý do:** Hoạt động xuyên qua mọi preset kể cả `minimal` (vốn bỏ qua `systemPrompt.section`), đồng thời giữ 0 token thừa cho các cuộc chat bình thường.
- **Phương án đã cân nhắc:** Chỉ dùng `ctx.systemPrompt.section` tĩnh — bị ghi đè ở preset `minimal` và tốn token ở mọi cuộc chat.

### 3. Xử lý `.docx` thuần Node.js (OOXML ZIP/XML) và bảo toàn inline style
- **Lựa chọn:**
  - **Đọc & dịch in-place `.docx`:** Dùng `fflate` (hoặc `jszip`) giải nén/nén lại OOXML nguyên vẹn mọi phần không chứa văn bản (ảnh, theme, styles, rels, media, numbering), và `fast-xml-parser` (chế độ `preserveOrder: true`, giữ nguyên thứ tự node và thuộc tính XML) xử lý `word/document.xml`, `word/header*.xml`, `word/footer*.xml`, `word/footnotes.xml`, `word/endnotes.xml`.
  - **Chiến lược giữ định dạng cục bộ trong đoạn (`<w:p>` / `<w:tc>`):**
    1. Chuẩn hóa đoạn bằng cách gộp các `<w:r>` liền kề có `<w:rPr>` tương đương (khử fragmentation do Word sinh `rsid`/spellcheck).
    2. Nếu đoạn chỉ còn 1 kiểu run → gửi văn bản thuần của đoạn để dịch, ghi vào run đầu và xóa các run dư.
    3. Nếu đoạn có nhiều kiểu run (in đậm, nghiêng, gạch chân, màu chữ, hyperlink xen kẽ) → bọc mỗi run bằng thẻ đánh dấu gọn `<g id="1">...</g>` để LLM dịch nguyên câu đủ ngữ cảnh nhưng giữ đúng ranh giới style; sau đó giải mã thẻ và ghi trả vào đúng `<w:rPr>` tương ứng (nếu LLM trả sai/mất thẻ, tự động fallback sạch về style chính của đoạn mà không làm hỏng XML).
  - **Chunking:** Gom 20–40 đoạn văn/lô (giới hạn tổng ký tự ~6.000–8.000 ký tự/lô), đính kèm 2–3 đoạn trước làm ngữ cảnh chỉ đọc, gọi `ctx.llm.stream` theo `ctx.agentDefaultModel.currentSelection()` với `concurrency <= 2` và truyền `exec.signal` để hỗ trợ hủy giữa chừng.
  - **Tạo `.docx` on-demand (từ copy-paste hoặc link web):** Dùng thư viện `docx` thuần JS dựng tài liệu sạch từ AST Markdown/blocks (tiêu đề, H1–H4, đoạn văn, danh sách bullet/numbered, bảng).
- **Lý do:** Chạy được ngay trên Cloud Run (`node:24.22.3-bookworm-slim`) lẫn Desktop mà không cần Python hay LibreOffice; đóng gói gọn, không có native addon dễ vỡ cross-platform.
- **Phương án đã cân nhắc:** Dùng `python-docx` hoặc LibreOffice qua `tool-document` — không chạy được trên Cloud Run hiện tại.

### 4. Mô hình dữ liệu 2 tầng & Lưu trữ Firestore REST + Fallback Local
- **Lựa chọn:**
  - **Mô hình dữ liệu 2 tầng:**
    - `LanguageRuleSet` (Tầng 1, khóa theo `langCode` chuẩn ISO như `en`, `vi`, `zh`, `ko`, `ja`, `ru`, `fr`): `displayName`, `enabled`, `styleGuidelines[]`, `formattingRules[]`, `doNotUse[]`, `glossary[]` (`source`, `target`, `keepOriginal`, `caseSensitive`, `note`), `examples[]`, `updatedBy`, `updatedAt`, và mảng `contexts: ContextProfile[]`.
    - `ContextProfile` (Tầng 2): `id`, `name`, `triggerKeywords[]`, `extraStyleGuidelines[]`, `extraFormattingRules[]`, `glossaryOverrides[]`, `doNotUseOverrides[]`, `examples[]`, `updatedBy`, `updatedAt`.
    - `RuleAuditEntry`: `id`, `timestamp`, `actorEmail`, `langCode`, `contextId?`, `action`, `summary`.
  - **Hợp nhất quy tắc (`resolveEffectiveRules`):** Nạp Tầng 1 → nếu có `contextId` (hoặc khớp `triggerKeywords`) thì nối thêm hướng dẫn/quy tắc định dạng/ví dụ và merge bảng Glossary + Từ cấm (Tầng 2 ghi đè cùng `source` của Tầng 1). Khi dựng prompt dịch, lọc các mục Glossary xuất hiện trong văn bản nguồn (hoặc giữ toàn bộ nếu tổng <= 200 mục) để tối ưu độ chính xác.
  - **Backend lưu trữ:** Theo chuẩn 0-dependency của `marcom-harness`, viết `AccessTokenProvider` gọi Cloud Run Metadata Server (`http://metadata.google.internal/...`) để đọc/ghi **Firestore REST v1** (collection `gaip_translation_rules` và `gaip_translation_audit`); tự động fallback sang **`ctx.storage.domain`** (`gaip_translation_rules`, lưu JSON dưới `$DSH_HOME/storages/`) khi chạy Desktop không có GCP ADC. Đảm bảo `close()` trả về `Promise` từ `domain.close()`.
- **Lý do:** Firestore ghi bền vững tức thời trên Cloud Run (không lệ thuộc chu kỳ đồng bộ 30s của GCS FUSE) và đã có sẵn IAM `roles/datastore.user`; fallback cục bộ giữ trải nghiệm Desktop zero-config.
- **Phương án đã cân nhắc:** Chỉ dùng `ctx.storage.domain` (rủi ro mất dữ liệu mới nhất nếu Cloud Run restart giữa chu kỳ 30s sync); cài `@google-cloud/firestore` SDK (nặng, mang gRPC native bindings dễ lỗi trên Desktop).

### 5. Giao tiếp Host–Client, Tải `.docx` nhị phân & Giao diện UI
- **Lựa chọn:**
  - **Exact API routes qua `ctx.connection.fetch.register`:**
    - `GET /api/gaip-translation/rules` & `POST /api/gaip-translation/rules` (đọc/lưu `LanguageRuleSet` & `ContextProfile`)
    - `POST /api/gaip-translation/rules-delete` (xóa ngôn ngữ hoặc ngữ cảnh)
    - `POST /api/gaip-translation/glossary-import` (parse & validate CSV/JSON ở chế độ `merge` hoặc `replace`)
    - `GET /api/gaip-translation/audit` (danh sách lịch sử chỉnh sửa mới nhất)
    - `POST /api/gaip-translation/test-translate` (chạy thử dịch nhanh trên Dashboard kèm hậu kiểm)
    - `POST /api/gaip-translation/export-docx` (tạo `.docx` on-demand từ bản dịch văn bản/link web, trả về `downloadId` + `fileName`)
    - `GET /api/gaip-translation/download` (query `?id=<uuid>`, kiểm tra regex UUID chặt chống path traversal, stream nhị phân `.docx` từ `$DSH_HOME/storages/gaip_translation/tmp/` với TTL dọn tự động 24h)
  - **Danh tính người sửa:** Đọc header `x-goog-authenticated-user-email` (bỏ tiền tố `accounts.google.com:`) → `x-forwarded-email` → `x-auth-request-email` → fallback `"local-user"`.
  - **Client UI (`lib/client.js`):** Build bằng `esbuild` format CJS bọc `window.__ModuleLoader__.load`, giữ external toàn bộ `PLATFORM_MODULES` (`react`, `react/jsx-runtime`, `react-dom`, `zod`, `@deepseek-ai/dsh-client-*`). Đăng ký:
    - `sidebar.panellist` + `main` (key `'gaip-translation'`): Dashboard 3 tab (**Quy tắc theo Ngôn ngữ**, **Glossary & Từ cấm**, **Thử dịch & Lịch sử**).
    - `tool.call.toolview` (key theo tên wire của các tool dịch): Thẻ kết quả ngay trong dòng chat hiển thị badge ngôn ngữ/ngữ cảnh, số mục Glossary đã áp dụng, cảnh báo hậu kiểm, và nút **Tải xuống `.docx`** / **Xuất & Tải `.docx`**.
- **Lý do:** Tái sử dụng đúng pattern đã kiểm chứng thực tế trên `marcom-harness` và `@sungroup/gaip-social-listening`; hoạt động trơn tru cả Web lẫn Desktop.

### 6. Nạp Link Web & Google Docs an toàn
- **Lựa chọn:**
  - **SSRF guard chung:** Chặn mọi URL không phải `http:`/`https:`, phân giải DNS / kiểm tra địa chỉ cấm (`localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`), giới hạn redirect <= 5, timeout 30s và dung lượng tải tối đa 15 MB.
  - **Google Docs:** Nhận diện regex `docs.google.com/document/d/([a-zA-Z0-9_-]+)` → gọi `GET https://docs.google.com/document/d/<DOC_ID>/export?format=docx`; kiểm tra magic bytes ZIP (`PK\x03\x04`) và `Content-Type` để phân biệt chính xác tệp `.docx` thật với trang HTML yêu cầu đăng nhập (Google thường trả 200 kèm HTML login hoặc 401/403).
  - **Link Web:** HTTP fetch → trích xuất cấu trúc bài viết (title, H1–H6, paragraph, list, table) bằng bộ parser HTML thuần JS; nếu nội dung trích xuất quá ngắn (< 200 ký tự) và phát hiện dấu hiệu khung SPA (`<div id="root">`, `__NEXT_DATA__`, v.v.) + phát hiện binary `/usr/bin/chromium` khả dụng, tự động chạy Chromium headless (`--headless=new --no-sandbox --dump-dom` với timeout 20s) để kết xuất DOM trước khi trích xuất lại.

## Risks / Trade-offs

- **[Phân mảnh `<w:r>` phức tạp trong `.docx` có thể làm LLM sinh sai thẻ `<g id="...">`]** → Bắt buộc bước normalize gộp run cùng style trước để giảm tối đa số thẻ `<g>`; kiểm tra đối xứng thẻ đầu ra trước khi ghi XML; nếu thiếu/lệch thẻ thì fallback an toàn sang kiểu chữ chủ đạo của đoạn để tệp `.docx` đầu ra luôn hợp lệ 100% và mở được trên Word.
- **[Đầu ra LLM không tuyệt đối tuân thủ Glossary/từ cấm trên văn bản dài]** → Lọc và đưa Glossary liên quan vào prompt kèm ràng buộc tường minh, kết hợp lớp **hậu kiểm xác định (deterministic post-check)** sau khi dịch để tự động quét từ cấm và thuật ngữ `keepOriginal`, báo rõ lên thẻ kết quả cho biên tập viên soát nhanh.
- **[Nhiều thành viên cùng sửa 1 bộ quy tắc đồng thời trên Cloud Run]** → Dùng trường `updatedAt` / version để cảnh báo hoặc ghi nhận rõ trong Audit Log; toàn bộ cập nhật đều đi qua endpoint có kiểm định Zod chặt.
- **[Chromium headless trên Cloud Run tốn RAM nếu gọi đồng thời nhiều link SPA]** → Chỉ kích hoạt fallback khi HTTP fetch thuần trả rỗng/SPA, giới hạn tối đa 1 tiến trình Chromium chạy song song (mutex/semaphore) kèm timeout cứng 20s và kill sạch tiến trình con trong `finally`.
- **[Tệp `.docx` tạm phình dung lượng ổ đĩa theo thời gian]** → Lưu trong thư mục riêng `$DSH_HOME/storages/gaip_translation/tmp/` với bộ dọn TTL 24h chạy định kỳ qua `ctx.effect` (tự dừng khi tắt plugin) và giới hạn trần tổng dung lượng thư mục tạm.

## Migration Plan

1. Khởi tạo cấu trúc package `@sungroup/gaip-translation` từ chuẩn `gaip-plugin-dev` trong repo `/Users/tungms/gaip-plugins/gaip-translation` (kèm sẵn bộ quy tắc mẫu tham khảo cho `en` và `vi` có thể chỉnh/xóa ngay).
2. Kiểm thử toàn bộ unit test (OOXML round-trip, inline style preservation, rule 2-tier merge, post-check, SSRF guard, CSV/JSON import) và build `lib/index.js` + `lib/client.js`.
3. Đẩy lên GitHub repo riêng của plugin, cài đặt trên GenAI Platform (Production Cloud Run và Desktop) qua **Plugin → Thêm plugin bằng URL GitHub → Bật ngay**, tải lại trang kiểm tra công tắc plugin đã giữ trạng thái bật.
4. **Rollback:** Gỡ cài đặt hoặc tắt plugin trên màn hình Quản lý Plugin của GenAI Platform; không ảnh hưởng dữ liệu hay dịch vụ khác của `marcom-harness` (collection Firestore và storage domain tách biệt hoàn toàn với `marcom_social_listening`).
