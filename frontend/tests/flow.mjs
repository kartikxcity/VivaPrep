import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'

const url = 'http://127.0.0.1:5173'
const learning = process.argv.includes('--learning')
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
  await page.locator('.scene img').evaluate(img => img.decode())
  await click('Sign up')
  await page.locator('.scene img').evaluate(img => img.decode())
  await shot('signup')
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
  await page.locator('input[value="interview"]').check()
  await page.emulateMedia({reducedMotion: 'no-preference'})
  const examiner = page.locator('.scene img')
  await examiner.evaluate(img => img.decode())
  // The scene pauses off screen when a mobile user scrolls to the mode selector.
  await examiner.scrollIntoViewIfNeeded()
  await page.waitForFunction(() => document.querySelector('.satellite').style.transform !== '')
  const tag = page.locator('.satellite').first()
  const scene = page.locator('.scene')
  const start = await tag.getAttribute('style')
  const heightAtStart = await scene.evaluate(el => el.style.getPropertyValue('--rise'))
  await page.waitForFunction(([oldTag, oldHeight]) =>
    document.querySelector('.satellite').getAttribute('style') !== oldTag &&
    document.querySelector('.scene').style.getPropertyValue('--rise') !== oldHeight,
    [start, heightAtStart])
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.waitForFunction(() => document.querySelector('.scene').style.getPropertyValue('--pan') === '0px')
  const still = await tag.getAttribute('style')
  const resting = await scene.getAttribute('style')
  await shot('upload')
  assert.equal(await tag.getAttribute('style'), still)
  assert.equal(await scene.getAttribute('style'), resting)
  await page.emulateMedia({reducedMotion: 'no-preference'})
  if (learning) {
    await page.locator('input[value="learning"]').check()
    await page.locator('.scene img').evaluate(img => img.decode())
    await shot('learning')
  }
  const fileInput = page.locator('input[type=file]')
  const startButton = page.getByRole('button', {name: 'Start viva'})
  for (const [filename, bytes] of [['notes.txt', 1], ['empty.py', 0], ['large.cpp', 65537]]) {
    await fileInput.setInputFiles({name: filename, mimeType: 'text/plain', buffer: Buffer.alloc(bytes)})
    await page.getByRole('alert').waitFor()
    assert.ok(await startButton.isDisabled())
  }
  await fileInput.setInputFiles({name: 'test.py', mimeType: 'text/plain', buffer: Buffer.from(py)})
  await click('Remove file')
  assert.ok(await startButton.isDisabled())
  const name = mobile ? 'search.cpp' : 'search.py'
  await page.locator('input[type=file]').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(mobile ? cpp : py)})
  await click('Start viva')
  await page.waitForSelector('textarea',{timeout:55000})
  await shot('session')
  assert.equal(await page.locator('.tools').count(), learning ? 1 : 0)
  if (mobile) {
    await page.locator('.code summary').click()
    await shot('code')
    await page.locator('.code summary').click()
  }
  let i = 0
  if (learning) {
    const waitFor = async selector => {
      await page.locator(selector).or(page.getByRole('alert')).first().waitFor({timeout:50000})
      if (await page.getByRole('alert').count()) throw Error(await page.getByRole('alert').innerText())
    }
    await page.locator('textarea').fill('My draft')
    // An unavailable examiner must leave both the draft and the full ten points intact.
    await page.route('**/api/sessions/*/', route => route.fulfill({
      status: 503, json: {detail: 'AI help is unavailable. Try again.'},
    }), {times: 1})
    await click('Get hint')
    await page.getByRole('alert').waitFor()
    assert.equal(await page.locator('textarea').inputValue(), 'My draft')
    assert.match(await page.locator('.cost').innerText(), /Max 10\/10/)
    await click('Get hint')
    await waitFor('.clue')
    assert.equal(await page.locator('textarea').inputValue(), 'My draft')
    await click('Get hint 2')
    await waitFor('.clue:nth-child(2)')
    assert.equal(await page.locator('textarea').inputValue(), 'My draft')
    await shot('hints')
    await page.reload()
    await waitFor('.clue:nth-child(2)')
    assert.ok(await page.getByRole('button',{name:'Hints used'}).isDisabled())
    await page.locator('textarea').fill('When values[mid] is below target, low moves to mid + 1. Otherwise if greater, high moves to mid - 1. With sorted input this discards half the interval.')
    await click('Submit answer')
    await waitFor('.question .feedback')
    assert.match(await page.locator('.feedback').innerText(), /8\/10/)
    await page.locator('.question button.primary').click()
    await page.locator('textarea').fill('Keep this')
    await click('Show answer')
    await click('Keep trying')
    assert.equal(await page.locator('textarea').inputValue(), 'Keep this')
    await click('Show answer')
    await click('Reveal for 0/10')
    await waitFor('.question .solution')
    assert.match(await page.locator('.solution').innerText(), /0\/10/)
    await shot('solution')
    await page.locator('.question button.primary').click()
    await page.locator('.previous summary').click()
    await page.locator('.previous .solution').waitFor()
    i = 2
  }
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
    await page.waitForSelector('.question > .feedback',{timeout:55000})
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
  if (learning) {
    const stats = await page.locator('.assistance strong').allTextContents()
    assert.equal(Number(stats[0]), i - 2)
    assert.deepEqual(stats.slice(2), ['2', '1'])
    await page.locator('.review summary').nth(1).click()
    await page.locator('.review .solution').waitFor()
  }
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
