import { createServer } from 'node:http'
import { build } from 'esbuild'
import { createTranslationRoutes } from '../../lib/index.js'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const proofDir = await mkdtemp(join(tmpdir(), 'gaip-browser-fixture-'))
await build({ entryPoints: ['tests/browser/fixture.tsx'], bundle: true, format: 'esm', platform: 'browser', outfile: join(proofDir, 'bundle.js'), jsx: 'automatic', loader: { '.json': 'json' } })
const calls = []
let deny = false
let release
const blocked = new Promise((resolve) => { release = resolve })
const provider = async (input, options = {}) => {
  const url = String(input); calls.push({ url, method: options.method ?? 'GET', body: options.body })
  if (url.startsWith('https://auth.grammarly.com/')) return deny ? new Response(null, { status: 403 }) : Response.json({ access_token: 'test-token' })
  if (url === 'https://api.grammarly.com/ecosystem/api/v2/scores') return Response.json({ score_request_id: 'test-id', file_upload_url: 'https://prod-writingscore-file-upload.s3-external-1.amazonaws.com/document' })
  if (url.includes('s3-external-1.amazonaws.com')) { await blocked; return new Response(null, { status: 200 }) }
  if (url.endsWith('/test-id')) return Response.json({ status: 'COMPLETED', score: { general_score: 0.86 } })
  throw Error('unexpected mock URL')
}
process.env.GRAMMARLY_CLIENT_ID = 'local-test-only'; process.env.GRAMMARLY_CLIENT_SECRET = 'local-test-only'
const disabled = createTranslationRoutes({ ruleStore: {}, tempStore: {}, grammarlyEnabled: false, fetchImpl: provider })
const enabled = createTranslationRoutes({ ruleStore: {}, tempStore: {}, grammarlyEnabled: true, fetchImpl: provider })
let connected = false
const server = createServer(async (req, res) => {
  if (req.url === '/' || req.url === '/?viewer') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><html lang="vi"><meta charset="utf-8"><body><div id="root"></div><script type="module" src="/bundle.js"></script></body></html>'); return }
  if (req.url === '/bundle.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(await readFile(join(proofDir, 'bundle.js'))); return }
  const route = (connected ? enabled : disabled).find((r) => r.path === req.url)
  if (!route) { res.writeHead(404); res.end(); return }
  const chunks = []; for await (const chunk of req) chunks.push(chunk)
  const request = new Request('http://localhost' + req.url, { method: req.method, ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}) })
  const response = await route.fetch(request); res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.getByRole('button', { name: 'Tích hợp' }).click()
  await page.getByText('Chưa cấu hình', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Chấm điểm với Grammarly' }).click()
  await page.getByRole('alert').getByText('Chưa kết nối:', { exact: false }).waitFor()
  assert.equal(calls.length, 0, 'no provider calls while disabled')
  connected = true
  await page.getByRole('button', { name: 'Quy tắc', exact: true }).click()
  assert.equal(await page.locator('[data-gaip-tr-dropzone] input[type=file]').nth(1).getAttribute('webkitdirectory'), '')
  await page.getByRole('button', { name: 'Tích hợp', exact: true }).click()
  await page.getByText('Đã cấu hình', { exact: true }).waitFor()
  assert.equal(calls.length, 0, 'no provider calls before scoring click')
  await page.getByRole('button', { name: 'Chấm điểm với Grammarly' }).click()
  await page.getByRole('button', { name: 'Đang chấm điểm…' }).waitFor()
  release()
  await page.getByText('Điểm Grammarly: 86/100').waitFor()
  assert.equal(calls.length, 4)
  assert.equal(Buffer.from(calls[2].body).toString(), Array(35).fill('translation').join(' '))
  deny = true
  await page.getByRole('button', { name: 'Chấm điểm với Grammarly' }).click()
  await page.getByRole('alert').getByText('Grammarly từ chối quyền truy cập', { exact: false }).waitFor()
  await page.setViewportSize({ width: 430, height: 900 })
  await page.goto(`http://127.0.0.1:${server.address().port}/?viewer`)
  const opener = page.getByRole('button', { name: 'Open reader' })
  await opener.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Close' }).waitFor()
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Close')
  await page.keyboard.press('Shift+Tab')
  assert.equal(await dialog.evaluate((el) => el.contains(document.activeElement)), true)
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Close')
  for (const selector of ['.gaip-tr-toc-heading', '.gaip-tr-toc-item .gaip-tr-badge', '.gaip-tr-modal-title']) {
    assert.equal(await page.locator(selector).evaluateAll((items) => items.every((item) => item.scrollWidth <= item.clientWidth)), true, selector)
  }
  await page.keyboard.press('Escape')
  assert.equal(await dialog.count(), 0)
  assert.equal(await opener.evaluate((el) => el === document.activeElement), true)
  console.log('PASS disconnected, configured, consent, loading, mocked 86/100, uploaded text and provider access error')
} finally { release(); if (browser) await browser.close(); await new Promise((resolve) => server.close(resolve)); await rm(proofDir, { recursive: true, force: true }) }
