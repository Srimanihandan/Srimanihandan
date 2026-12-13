// Public landing pages linked from my GitHub repositories. No sign-in or form submission.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const pages = [
  ["Portfolio","https://portfolio-ruddy-alpha-43yl45vjmm.vercel.app","#lap","Lap control"],
  ["Inkwell","https://blog-writer-xi.vercel.app","a[href=\"/write\"]","Editor link"],
  ["Train delay predictor","https://train-umber-ten.vercel.app","#previous_delay_min","Prediction form"],
  ["Smart Queue","https://que-checker.vercel.app","#queueList .serve-btn, #queueList li","Queue state"],
  ["TaskFlow","https://taskflow-eosin-eta.vercel.app","#btn-login","Demo board entry"],
  ["Mosaic Kitchen","https://restartuant-website.vercel.app","#menuGrid .add-btn","Menu items"],
  ["SK Farms","https://sk-farms.vercel.app","#product","Order form only"],
];

async function check(browser, [name, url, selector, feature]) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  let status;
  let format;
  const allowed = new Set([url]);
  if (name === 'Mosaic Kitchen') allowed.add('https://mosaickitchen-website.vercel.app');
  const scripts = [];
  let errors = 0;
  page.on('pageerror', () => { errors++; });
  page.on('response', response => {
    const source = new URL(response.url());
    if (allowed.has(source.origin) && response.request().resourceType() === 'script') {
      const format = source.pathname.endsWith('.jsx') ? 'JSX source' : 'script';
      const mime = (response.headers()['content-type'] || 'unknown').split(';')[0];
      scripts.push([format, response.status(), mime]);
    }
  });
  try {
    // Render only the site's own static assets. Avoid analytics, APIs and payment widgets.
    await page.route('**/*', route => {
      const request = route.request();
      const target = new URL(request.url());
      const ownPage = allowed.has(target.origin) && request.method() === 'GET';
      if (ownPage && ['document', 'stylesheet', 'script', 'font'].includes(request.resourceType())) {
        return route.continue();
      }
      return route.abort();
    });
    const response = await page.goto(url, { waitUntil:'domcontentloaded', timeout:20000 });
    status = response?.status();
    format = (response?.headers()['content-type'] || 'unknown').split(';')[0];
    const finalHost = new URL(page.url()).hostname;
    if (status !== 200 || !allowed.has(new URL(page.url()).origin)) {
      console.log(name, 'landing host', finalHost, 'status', status);
      return [name, status, 'Page unavailable'];
    }
    if (format === 'application/json') {
      const isAPI = name === 'Train delay predictor' &&
        (await response.json())?.message === 'Train Delay Predictor API is running.';
      return [name, status, isAPI ? 'Only the API landing response is available' : 'Unexpected JSON'];
    }
    await page.locator(selector).first().waitFor({ state:'attached', timeout:8000 });
    return [name, status, feature];
  } catch {
    console.log(name, 'format', format, 'landing host', new URL(page.url()).hostname, 'scripts', scripts, 'browser errors', errors,
      'root elements', await page.locator('#root').count(),
      'fields', await page.locator('input').count());
    return [name, status || 'No response', status === 200 ? 'Expected content missing' : 'Page unavailable'];
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  try {
    const results = [];
    for (const demo of pages) results.push(await check(browser, demo));
    const rows = results.map(([name, code, result]) => '| ' + [name, code, result].join(' | ') + ' |');
    const summary = [
      '## Public demo pages', '',
      'This report checks the initial screen in Chrome. It skips accounts, external scripts, APIs, payments and submissions.', '',
      '| Project | HTTP | Element found |', '| --- | --- | --- |', ...rows, '',
    ].join('\n');
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    const missing = results.filter((r, i) => r[2] !== pages[i][3]);
    for (const [name] of missing) console.warn('::warning::Check the public link for ' + name);
    if (missing.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
