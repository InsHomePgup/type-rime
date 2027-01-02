import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import process from 'node:process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

interface RouteCheck {
  path: string
  expectText: string
}

const ROUTES: readonly RouteCheck[] = [
  { path: '/', expectText: 'TypeStudio' },
  { path: '/shuangpin', expectText: '自然码双拼' },
  { path: '/radicals', expectText: '字根' },
  { path: '/drills', expectText: '专项' },
  { path: '/articles', expectText: '文章跟打' },
  { path: '/settings', expectText: '偏好设置' },
]

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe',
  '/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

function findChromeBinary(): string | null {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && existsSync(candidate))
      return candidate
  }
  return null
}

async function isReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(1500),
    })
    return res.ok
  }
  catch {
    return false
  }
}

async function waitForServer(url: string, timeoutMs = 15_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isReachable(url))
      return true
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  return false
}

function isBenignConsoleLine(message: string): boolean {
  return message.includes('[vite] connecting...')
    || message.includes('[vite] connected.')
    || message.startsWith('[vite] hot updated:')
    || message.startsWith('[vite] css hot updated:')
}

function extractConsoleIssues(stderr: string): string[] {
  const issues: string[] = []
  const lines = stderr.replace(/\r/g, '').split('\n')
  for (const line of lines) {
    if (!line.includes(':CONSOLE:'))
      continue
    const match = line.match(/CONSOLE:\d+\]\s+"([\s\S]*)"/)
    const content = match ? match[1]! : line
    if (isBenignConsoleLine(content))
      continue
    issues.push(content)
  }
  return issues
}

async function checkRoute(
  chromeBin: string,
  baseURL: string,
  route: RouteCheck,
): Promise<{ route: RouteCheck, ok: boolean, reasons: string[] }> {
  const url = `${baseURL.replace(/\/$/, '')}${route.path}`
  const reasons: string[] = []
  try {
    const { stdout, stderr } = await execFileAsync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--enable-logging=stderr',
        '--v=0',
        '--virtual-time-budget=5000',
        '--dump-dom',
        url,
      ],
      {
        timeout: 20_000,
        maxBuffer: 8 * 1024 * 1024,
      },
    )

    const consoleIssues = extractConsoleIssues(stderr)
    for (const issue of consoleIssues)
      reasons.push(`console: ${issue}`)

    if (!stdout.includes(route.expectText))
      reasons.push(`DOM missing expected text "${route.expectText}"`)
  }
  catch (err) {
    reasons.push(err instanceof Error
      ? err.message
      : String(err))
  }

  return {
    route,
    ok: reasons.length === 0,
    reasons,
  }
}

async function main(): Promise<void> {
  const chromeBin = findChromeBinary()
  if (!chromeBin) {
    console.error('No Chrome/Chromium binary found. Set CHROME_PATH and retry.')
    process.exitCode = 1
    return
  }

  const explicitBaseURL = process.env.VERIFY_BASE_URL
  let baseURL = explicitBaseURL ?? 'http://localhost:5173'
  let tempServer: ReturnType<typeof spawn> | null = null

  try {
    if (!(await isReachable(baseURL))) {
      if (explicitBaseURL) {
        console.error(`Target server not reachable: ${baseURL}`)
        process.exitCode = 1
        return
      }
      baseURL = 'http://127.0.0.1:4174'
      console.log(`Starting temporary Vite server at ${baseURL}...`)
      tempServer = spawn(
        process.execPath,
        [
          'node_modules/vite/bin/vite.js',
          '--host',
          '127.0.0.1',
          '--port',
          '4174',
          '--strictPort',
        ],
        { stdio: 'ignore' },
      )
      if (!(await waitForServer(baseURL))) {
        console.error(`Timed out waiting for temporary Vite server at ${baseURL}`)
        process.exitCode = 1
        return
      }
    }

    console.log(`Checking ${ROUTES.length} routes at ${baseURL} using ${chromeBin}`)

    let failed = 0
    const concurrency = 2
    for (let i = 0; i < ROUTES.length; i += concurrency) {
      const batch = ROUTES.slice(i, i + concurrency)
      const results = await Promise.all(batch.map(route => checkRoute(chromeBin, baseURL, route)))
      for (const res of results) {
        if (res.ok) {
          console.log(`PASS ${res.route.path}`)
        }
        else {
          failed++
          console.error(`FAIL ${res.route.path}`)
          for (const reason of res.reasons)
            console.error(`  - ${reason}`)
        }
      }
    }

    if (failed > 0) {
      console.error(`\n${failed}/${ROUTES.length} route(s) failed browser verification.`)
      process.exitCode = 1
      return
    }

    console.log(`\nAll ${ROUTES.length} routes passed with 0 console errors.`)
  }
  finally {
    if (tempServer)
      tempServer.kill()
  }
}

await main()
