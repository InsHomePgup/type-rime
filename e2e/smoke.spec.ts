import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

function trackErrors(page: Page): { consoleErrors: string[], pageErrors: string[] } {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error')
      consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => {
    pageErrors.push(err.message)
  })
  return { consoleErrors, pageErrors }
}

test.describe('TypeStudio smoke E2E', () => {
  test('all routes render with zero errors and static assets return 200', async ({ page, request }) => {
    const errors = trackErrors(page)

    const assets = [
      '/favicon.svg',
      '/logo.svg',
      '/fonts/TumanPUA.woff2',
      '/fonts/TigerExtFallback.woff2',
      '/fonts/TigerExtFallbackP1.woff2',
    ]
    for (const asset of assets) {
      const res = await request.get(asset)
      expect(res.status(), `${asset} should return 200`).toBe(200)
    }

    await page.goto('/')
    await expect(page.getByRole('link', { name: /TypeStudio/ })).toBeVisible()
    await expect(page.getByText('目前仅支持：全拼 · 自然码双拼 · 虎码')).toBeVisible()

    await page.goto('/shuangpin')
    await expect(page.getByRole('heading', { name: '自然码双拼' })).toBeVisible()

    await page.goto('/radicals')
    await expect(page.getByRole('heading', { name: /字根/ })).toBeVisible()

    await page.goto('/drills')
    await expect(page.getByRole('heading', { name: /专项/ })).toBeVisible()

    await page.goto('/articles')
    await expect(page.getByRole('heading', { name: '文章跟打' })).toBeVisible()

    await page.goto('/settings')
    await expect(page.getByRole('heading', { name: '偏好设置' })).toBeVisible()

    expect(errors.consoleErrors).toEqual([])
    expect(errors.pageErrors).toEqual([])
  })

  test('typing stage shows 3 schemes, full-article inline ziranma codes, and Ctrl+K picker', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')

    await expect(page.getByRole('button', { name: '全拼' })).toBeVisible()
    await expect(page.getByRole('button', { name: '自然码' })).toBeVisible()
    await expect(page.getByRole('button', { name: '虎码' })).toBeVisible()

    await page.getByRole('button', { name: '自然码' }).click()
    await page.getByRole('button', { name: '练习选项' }).click()
    await page.getByRole('button', { name: '全显' }).click()
    await page.keyboard.press('Escape')

    const codeSpans = page.locator('.typing-stage-surface span.h-3\\.5')
    await expect(codeSpans.first()).toBeVisible()
    expect(await codeSpans.count()).toBeGreaterThanOrEqual(10)

    await page.keyboard.press('Control+k')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()

    expect(errors.consoleErrors).toEqual([])
    expect(errors.pageErrors).toEqual([])
  })

  test('shuangpin 3-step workflow and unified shortcuts (Space / F5 / F4)', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/shuangpin')

    await expect(page.getByText('双拼就是用两个字母，拼出一段完整拼音。')).toBeVisible()
    await expect(page.getByText('规则 1：拆成两段，首个不变，第二个查码表')).toBeVisible()
    await expect(page.getByText('规则 2：2 个字母不变，1 个字母重复输入')).toBeVisible()
    await expect(page.getByText('规则 3：只有 i · u · v 对应两个字母')).toBeVisible()

    await page.getByRole('tab', { name: '2. 记码表训练' }).click()
    await expect(page.getByText('特殊开头 · i / u / v')).toBeVisible()

    await page.getByRole('button', { name: '盲测' }).click()
    await expect(page.getByText('直接按键盘输入完整 2 个字母（按空格可偷看提示）')).toBeVisible()
    await page.keyboard.press(' ')
    await expect(page.getByText('直接按键盘输入完整 2 个字母（按空格可偷看提示）')).toBeHidden()

    await page.keyboard.press('F5')
    await expect(page.getByText('上排 · Q – P')).toBeVisible()

    await page.keyboard.press('F4')
    await expect(page.getByText('上排 · Q – P')).toBeVisible()

    await page.getByRole('tab', { name: '3. 文章练习' }).click()
    await page.getByRole('button', { name: '开始双拼跟打' }).first().click()
    await expect(page).toHaveURL(/\/$/)

    expect(errors.consoleErrors).toEqual([])
    expect(errors.pageErrors).toEqual([])
  })

  test('tiger radicals page has no soft keyboard, supports Space peek, and registers TumanPUA', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/radicals')

    await expect(page.getByText('显示软键盘')).toHaveCount(0)
    await expect(page.getByText('隐藏软键盘')).toHaveCount(0)

    await page.getByRole('button', { name: '盲测' }).click()
    await page.keyboard.press(' ')
    await expect(page.getByText('答案：')).toBeVisible()

    const fontRegistered = await page.evaluate(() => {
      const doc = (globalThis as unknown as { document: { fonts: Iterable<{ family: string }> } }).document
      return [...doc.fonts].some(f => f.family.includes('TumanPUA'))
    })
    expect(fontRegistered).toBe(true)

    expect(errors.consoleErrors).toEqual([])
    expect(errors.pageErrors).toEqual([])
  })

  test('settings page shows 3-scheme notice and unified shortcuts card', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/settings')

    await expect(page.getByText('目前仅支持：全拼 · 自然码双拼 · 虎码').first()).toBeVisible()
    await expect(page.getByText('全局快捷键')).toBeVisible()
    await expect(page.getByText('F4', { exact: true })).toBeVisible()
    await expect(page.getByText('F5', { exact: true })).toBeVisible()
    await expect(page.getByText('Enter', { exact: true })).toBeVisible()
    await expect(page.getByText('空格', { exact: true })).toBeVisible()
    await expect(page.getByText('Esc / Backspace', { exact: true })).toBeVisible()
    await expect(page.getByText('Ctrl / ⌘ + K', { exact: true })).toBeVisible()

    expect(errors.consoleErrors).toEqual([])
    expect(errors.pageErrors).toEqual([])
  })
})
