import { describe, expect, it, vi } from 'vitest'
import {
  extractStructuredWebDocument,
  ingestWebUrl,
  looksLikeSpaShell,
} from '../src/ingest/index.ts'
import type { DnsLookupFn } from '../src/ingest/index.ts'

const PUBLIC_LOOKUP: DnsLookupFn = async () => [{ address: '93.184.216.34', family: 4 }]

const SAMPLE_ARTICLE_HTML = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Sun Group ra mắt dự án mới | News</title>
  <meta property="og:title" content="Sun Group ra mắt dự án mới tại Phú Quốc" />
  <style>.nav { color: red; }</style>
  <script>console.log("tracking script should be stripped");</script>
</head>
<body>
  <header>
    <nav><a href="/">Trang chủ</a><a href="/news">Tin tức</a></nav>
  </header>
  <div class="cookie-banner">Chúng tôi sử dụng cookie để cải thiện trải nghiệm.</div>
  <main>
    <article>
      <h1>Sun Group ra mắt dự án mới tại Phú Quốc</h1>
      <p>Sáng nay, Tập đoàn Sun Group &amp; đối tác quốc tế đã công bố khu nghỉ dưỡng cao cấp&#8212;hứa hẹn nâng tầm du lịch biển đảo.</p>
      <h2>Điểm nhấn kiến trúc</h2>
      <p>Công trình lấy cảm hứng từ thiên nhiên nhiệt đới với không gian mở&nbsp;và bền vững.</p>
      <h3>Các hạng mục chính</h3>
      <ul>
        <li>Biệt thự hướng biển</li>
        <li>Quảng trường lễ hội trung tâm</li>
      </ul>
      <ol>
        <li>Giai đoạn 1: Khởi công Q1</li>
        <li>Giai đoạn 2: Vận hành Q4</li>
      </ol>
      <table>
        <thead>
          <tr><th>Hạng mục</th><th>Quy mô</th></tr>
        </thead>
        <tbody>
          <tr><td>Khu biệt thự</td><td>120 căn</td></tr>
          <tr><td>Khách sạn 5 sao</td><td>350 phòng</td></tr>
        </tbody>
      </table>
    </article>
    <aside>Bài viết liên quan không nên lọt vào nội dung chính.</aside>
  </main>
  <footer>© 2026 News Corp. Bản quyền được bảo lưu.</footer>
</body>
</html>`

describe('extractStructuredWebDocument', () => {
  it('extracts title, headings, paragraphs, lists, tables, and strips nav/footer/script/cookie noise', () => {
    const doc = extractStructuredWebDocument(
      SAMPLE_ARTICLE_HTML,
      'https://example.com/news/phu-quoc',
    )

    expect(doc.url).toBe('https://example.com/news/phu-quoc')
    expect(doc.title).toBe('Sun Group ra mắt dự án mới tại Phú Quốc')
    expect(doc.usedChromiumFallback).toBe(false)

    // Noise must be excluded
    expect(doc.markdown).not.toContain('tracking script')
    expect(doc.markdown).not.toContain('Trang chủ')
    expect(doc.markdown).not.toContain('sử dụng cookie')
    expect(doc.markdown).not.toContain('Bài viết liên quan')
    expect(doc.markdown).not.toContain('Bản quyền được bảo lưu')

    // Structured blocks preserved in order
    expect(doc.blocks).toEqual([
      { type: 'heading', level: 1, text: 'Sun Group ra mắt dự án mới tại Phú Quốc' },
      {
        type: 'paragraph',
        text: 'Sáng nay, Tập đoàn Sun Group & đối tác quốc tế đã công bố khu nghỉ dưỡng cao cấp—hứa hẹn nâng tầm du lịch biển đảo.',
      },
      { type: 'heading', level: 2, text: 'Điểm nhấn kiến trúc' },
      {
        type: 'paragraph',
        text: 'Công trình lấy cảm hứng từ thiên nhiên nhiệt đới với không gian mở và bền vững.',
      },
      { type: 'heading', level: 3, text: 'Các hạng mục chính' },
      {
        type: 'list',
        ordered: false,
        items: ['Biệt thự hướng biển', 'Quảng trường lễ hội trung tâm'],
      },
      {
        type: 'list',
        ordered: true,
        items: ['Giai đoạn 1: Khởi công Q1', 'Giai đoạn 2: Vận hành Q4'],
      },
      {
        type: 'table',
        rows: [
          ['Hạng mục', 'Quy mô'],
          ['Khu biệt thự', '120 căn'],
          ['Khách sạn 5 sao', '350 phòng'],
        ],
      },
    ])

    // 1-to-1 clean Markdown output
    expect(doc.markdown).toContain('## Điểm nhấn kiến trúc')
    expect(doc.markdown).toContain('### Các hạng mục chính')
    expect(doc.markdown).toContain('- Biệt thự hướng biển\n- Quảng trường lễ hội trung tâm')
    expect(doc.markdown).toContain('1. Giai đoạn 1: Khởi công Q1\n2. Giai đoạn 2: Vận hành Q4')
    expect(doc.markdown).toContain('| Hạng mục | Quy mô |\n| --- | --- |\n| Khu biệt thự | 120 căn |')
  })
})

describe('looksLikeSpaShell', () => {
  it('detects empty React/Next SPA shells and ignores content-rich pages', () => {
    const spaHtml = '<html><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>'
    expect(looksLikeSpaShell(spaHtml, 0)).toBe(true)
    expect(looksLikeSpaShell(spaHtml, 250)).toBe(false)
    expect(looksLikeSpaShell('<html><body><p>Plain short text</p></body></html>', 16)).toBe(false)
  })
})

describe('ingestWebUrl', () => {
  it('falls back to Chromium renderer for empty SPA shell and enforces 1-process mutex', async () => {
    const spaShellHtml = `<!doctype html>
      <html>
        <head><title>SPA App</title></head>
        <body><div id="root"></div><script type="module" src="/assets/index.js"></script></body>
      </html>`

    const renderedDom = `<!doctype html>
      <html>
        <head><title>Báo cáo du lịch 2026</title></head>
        <body>
          <main>
            <h1>Báo cáo du lịch 2026</h1>
            <p>Nội dung bài viết đầy đủ đã được kết xuất bằng JavaScript trên trình duyệt không giao diện.</p>
          </main>
        </body>
      </html>`

    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(spaShellHtml, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    })

    let activeRenders = 0
    let maxConcurrentRenders = 0

    const chromiumRenderer = vi.fn(async (_url: string) => {
      activeRenders += 1
      maxConcurrentRenders = Math.max(maxConcurrentRenders, activeRenders)
      await new Promise((resolve) => setTimeout(resolve, 40))
      activeRenders -= 1
      return renderedDom
    })

    const [doc1, doc2] = await Promise.all([
      ingestWebUrl('https://spa.example.com/report-1', {
        fetchImpl: fetchMock,
        lookup: PUBLIC_LOOKUP,
        chromiumRenderer,
      }),
      ingestWebUrl('https://spa.example.com/report-2', {
        fetchImpl: fetchMock,
        lookup: PUBLIC_LOOKUP,
        chromiumRenderer,
      }),
    ])

    expect(doc1.usedChromiumFallback).toBe(true)
    expect(doc2.usedChromiumFallback).toBe(true)
    expect(doc1.title).toBe('Báo cáo du lịch 2026')
    expect(doc1.markdown).toContain('kết xuất bằng JavaScript')
    expect(chromiumRenderer).toHaveBeenCalledTimes(2)
    expect(maxConcurrentRenders).toBe(1)
  })

  it('rejects 401/403/429 responses with WEB_BLOCKED_OR_LOGIN_REQUIRED', async () => {
    for (const status of [401, 403, 429]) {
      const fetchMock = vi.fn<typeof fetch>(
        async () => new Response('Denied', { status }),
      )
      await expect(
        ingestWebUrl('https://protected.example.com/article', {
          fetchImpl: fetchMock,
          lookup: PUBLIC_LOOKUP,
        }),
      ).rejects.toMatchObject({
        code: 'WEB_BLOCKED_OR_LOGIN_REQUIRED',
        recoveryHint: expect.stringContaining('sao chép trực tiếp văn bản'),
      })
    }
  })

  it('rejects Cloudflare bot challenge and full-page login walls without returning error text', async () => {
    const cloudflareHtml = `<!doctype html>
      <html>
        <head><title>Just a moment...</title></head>
        <body><div id="cf-browser-verification">Checking your browser before accessing...</div></body>
      </html>`

    const cfFetch = vi.fn<typeof fetch>(async () => {
      return new Response(cloudflareHtml, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    })

    await expect(
      ingestWebUrl('https://cf.example.com/post', {
        fetchImpl: cfFetch,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'WEB_BLOCKED_OR_LOGIN_REQUIRED',
    })

    const loginWallHtml = `<!doctype html>
      <html>
        <head><title>Sign In</title></head>
        <body>
          <form>
            <h1>Đăng nhập tài khoản</h1>
            <input type="email" name="email" />
            <input type="password" name="password" />
            <button type="submit">Đăng nhập</button>
          </form>
        </body>
      </html>`

    const loginFetch = vi.fn<typeof fetch>(async () => {
      return new Response(loginWallHtml, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    })

    await expect(
      ingestWebUrl('https://portal.example.com/private', {
        fetchImpl: loginFetch,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'WEB_BLOCKED_OR_LOGIN_REQUIRED',
    })
  })

  it('rejects pages with empty content after extraction with WEB_EMPTY_CONTENT', async () => {
    const emptyFetch = vi.fn<typeof fetch>(async () => {
      return new Response('<html><body><p>Hi</p></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    })

    await expect(
      ingestWebUrl('https://empty.example.com/', {
        fetchImpl: emptyFetch,
        lookup: PUBLIC_LOOKUP,
      }),
    ).rejects.toMatchObject({
      code: 'WEB_EMPTY_CONTENT',
    })
  })
})
