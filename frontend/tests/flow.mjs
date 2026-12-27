import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'

const url = 'http://127.0.0.1:5173'
const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome'})
await mkdir('../.local/shots', {recursive: true})
const py = `def find_index(values, target):
    low, high = 0, len(values) - 1
    while low <= high:
        mid = (low + high) // 2
        if values[mid] == target:
            return mid
        if values[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1
`
const cpp = `int find_index(const std::vector<int>& values, int target) {
    int low = 0, high = int(values.size()) - 1;
    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (values[mid] == target) return mid;
        if (values[mid] < target) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}`

async function run(width, height, mobile) {
  const page = await browser.newPage({viewport:{width,height}, isMobile:mobile, hasTouch:mobile})
  const errors = []
  const modes = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', async r => {
    if (!r.url().match(/\/api\/sessions\/[a-f0-9-]+\/$/) || !r.ok()) return
    const data = await r.json()
    modes.push(data.answers.at(-1)?.mode || data.mode)
    console.log(width, modes.at(-1), data.question?.text || 'complete', data.answers.at(-1)?.score)
  })
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' overflows')
    await page.screenshot({path:'../.local/shots/' + width + name + '.png', fullPage:true})
  }
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const email = randomUUID() + '@example.org'
  const password = 'Sky!River&Valley+' + randomUUID().slice(0, 10)
  async function credentials() {
    await page.locator('[name=email]').fill(email)
    await page.locator('#password').fill(password)
  }
  await page.goto(url)
  await page.getByText('Welcome back').waitFor()
  await shot('login')
  await click('Sign up')
  await page.locator('[name=name]').fill('Alex')
  await credentials()
  await click('Create account')
  await page.getByText('No sessions yet').or(page.getByRole('alert')).waitFor()
  if (await page.getByRole('alert').count()) throw Error(await page.getByRole('alert').innerText())
  await shot('dashboard')
  await click('Sign out')
  await page.waitForSelector('#password')
  await credentials()
  await click('Sign in')
  await page.getByText('No sessions yet').waitFor()
  await page.locator('nav a[href="/upload"]').click()
  await page.waitForSelector('input[type=file]',{state:'attached'})
  await shot('upload')
  const name = mobile ? 'search.cpp' : 'search.py'
  await page.locator('input[type=file]').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(mobile ? cpp : py)})
  await click('Start viva')
  await page.waitForSelector('textarea',{timeout:55000})
  await shot('session')
  if (mobile) {
    await page.locator('.code summary').click()
    await shot('code')
    await page.locator('.code summary').click()
  }
  let i = 0
  const answers = [
    'I am unsure.',
    'The input values must be sorted. When the target exceeds values[mid], find_index removes the left half by setting low to mid + 1. This keeps the search interval shrinking.',
    'For an empty input high is -1 so the loop never runs and it returns -1. A missing target also returns -1.',
    'Example: when the input has duplicate values, the first mid matching target is returned, not necessarily the smallest index.',
    'Time complexity is O(log n) because each loop halves the search space. Extra memory is constant O(1) for low, high and mid.',
  ]
  while (i < 5) {
    await page.locator('textarea').fill(answers[i])
    await click('Submit answer')
    await page.waitForSelector('.feedback',{timeout:55000})
    if (!i) await shot('feedback')
    i++
    const next = page.locator('.question button.primary')
    const done = (await next.innerText()).includes('View report')
    await next.click()
    if (done) break
    if (i === 1) {
      await page.getByRole('link', { name: 'Dashboard' }).click()
      await page.getByText('Resume').click()
      await page.waitForSelector('textarea')
    }
  }
  await page.waitForSelector('.ring')
  await page.locator('.review summary').first().click()
  await shot('report')
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await page.locator('.item').click()
  await page.waitForSelector('.ring')
  assert.equal(await page.locator('.review').count(), i)
  assert.deepEqual(errors, [])
  console.log('PASS', width, await page.locator('.ring').innerText(), i, 'answers', modes)
  await page.close()
}

try {
  if (process.argv[2] !== 'mobile') await run(1440,900,false)
  if (process.argv[2] !== 'desktop') await run(390,844,true)
} finally {
  await browser.close()
}
