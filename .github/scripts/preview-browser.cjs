'use strict';
// Runs without Cloudflare credentials, on a fresh runner and browser profile.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');

function previewTarget(url, name, digest) {
  assert.match(name, /^r[1-9]\d*-pr-[1-9]\d*$/);
  assert.match(digest, /^[a-f0-9]{64}$/);
  const origin = 'https://' + name + '-bk-previews.ttomohisa.workers.dev';
  assert.ok(url === origin || url === origin + '/', 'Unexpected Cloudflare preview URL');
  return origin + '/';
}

function verifyHTML(status, body, digest) {
  assert.equal(status, 200, 'Preview returned HTTP ' + status);
  assert.equal(createHash('sha256').update(body).digest('hex'), digest, 'Deployed HTML digest mismatch');
}

async function waitForDeployment(url, digest) {
  // A reused preview URL can serve the preceding commit while deployment propagates.
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(15000)});
      verifyHTML(response.status, Buffer.from(await response.arrayBuffer()), digest);
      return;
    } catch (error) {
      if (attempt === 12) throw error;
      console.log('Waiting for the current preview (' + attempt + '/12)');
      await delay(5000);
    }
  }
}

async function checkControls(page, width, start) {
  const dialog = page.locator('#helpDialog');
  const time = page.locator('#timerTime');
  const toggle = page.locator(width <= 620 ? '#mobileToggleButton' : '#mainToggleButton');
  await time.waitFor();
  assert.equal(await time.innerText(), '25:00');
  for (const [language, heading] of [['ja', '使い方と注意事項'], ['en', 'How to use & notes']]) {
    await page.locator('html[lang="' + language + '"]').waitFor({state:'attached'});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Horizontal page overflow in ' + language);
    await page.locator('#helpButton').click();
    await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('#helpTitle').innerText(), heading);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
      'Horizontal help overflow in ' + language);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.locator('#languageButton').click();
  }
  await page.locator('html[lang="ja"]').waitFor({state:'attached'});
  await toggle.click();
  assert.equal(await page.locator('#timerStatus').innerText(), '集中中');
  await page.clock.setFixedTime(start + 5000);
  await toggle.click();
  assert.equal(await time.innerText(), '24:55');
  assert.equal(await page.locator('#timerStatus').innerText(), '一時停止中');
}

async function checkViewport(browser, url, digest, width, height) {
  const context = await browser.newContext({
    viewport:{width, height}, hasTouch:width <= 620, locale:'ja-JP',
    serviceWorkers:'block', acceptDownloads:false, reducedMotion:'reduce'
  });
  const page = await context.newPage();
  const label = browser.browserType().name() + '-' + width;
  const problems = [];
  try {
    page.setDefaultTimeout(8000);
    page.on('pageerror', () => problems.push('uncaught exception'));
    page.on('console', message => {
      if (message.type() === 'error') problems.push('console error');
    });
    let initial = true;
    await context.route(/^https?:\/\//i, route => {
      const request = route.request();
      if (initial && request.isNavigationRequest() && request.method() === 'GET' && request.url() === url) {
        initial = false;
        return route.continue();
      }
      problems.push('unexpected ' + request.resourceType() + ' request');
      return route.abort();
    });
    await context.routeWebSocket('**/*', socket => {
      problems.push('unexpected WebSocket');
      return socket.close();
    });
    const start = Date.now();
    await page.clock.setFixedTime(start);
    const response = await page.goto(url, {waitUntil:'load', timeout:30000});
    assert.ok(response && response.url() === url && !response.request().redirectedFrom(), 'Unexpected navigation');
    verifyHTML(response.status(), await response.body(), digest);
    await checkControls(page, width, start);
    assert.deepEqual(problems, [], 'Browser errors or additional requests');
    console.log('PASS', label, 'HTML, ja/en, help, layout, timer, network');
  } catch (error) {
    await page.screenshot({path:'test-results/preview-browser/' + label + '.png', timeout:5000}).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function main() {
  const {PREVIEW_URL, PREVIEW_NAME, HTML_SHA256} = process.env;
  const url = previewTarget(PREVIEW_URL, PREVIEW_NAME, HTML_SHA256);
  await waitForDeployment(url, HTML_SHA256);
  const {chromium, firefox, webkit} = require('playwright');
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      for (const [width, height] of [[320, 568], [390, 844], [1360, 900]]) {
        try {
          await checkViewport(browser, url, HTML_SHA256, width, height);
        } catch (error) {
          console.error('FAIL', engine.name(), width, error.message.split('\n')[0]);
          process.exitCode = 1;
        }
      }
    } finally {
      await browser.close();
    }
  }
}

module.exports = {previewTarget, verifyHTML, checkViewport};
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
