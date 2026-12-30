// Optional integration smoke test. Run against a packaged website, without a network dependency.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {stat}=require('node:fs/promises');

async function check(browser) {
  const root=pathToFileURL(resolve(process.argv[2]||'dist/website','index.html'));
  const page=await browser.newPage({viewport:{width:1366,height:820},acceptDownloads:true});
  const failures=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>failures.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error')failures.push(msg.text().slice(0,120))});
  page.on('request',req=>{if(/^https?:/.test(req.url()))failures.push('External request: '+req.url())});
  const click=selector=>page.locator(selector).first().click();
  const at=hash=>page.waitForURL(url=>url.hash===hash);
  const find=async q=>{
    await page.keyboard.press('Control+k');
    await page.fill('#onlineQuery',q);
    await page.locator('#onlineFinder [role=option]').first().waitFor();
    await page.keyboard.press('Enter');
  };
  const download=async type=>{
    await click('#webExport');
    const [file]=await Promise.all([page.waitForEvent('download'),click('[data-download='+type+']')]);
    assert(file.suggestedFilename().endsWith('.'+type));
    assert((await stat(await file.path())).size>200);
    if(await page.locator('#webPanel').isVisible())await click('#webPanel [data-web=close]');
  };
  await page.goto(root.href);
  await click('a[href="app/index.html"]:visible');
  const checkStart=async()=>{
    await at('#/amino-acid/histidine');
    for(const selector of ['[data-tab=aa]','[data-section=aa]','[data-layout=codes]']){
      await page.waitForSelector(selector+'[aria-pressed=true]:visible');
    }
    assert.equal(await page.locator('#workbench').isVisible(),false);
  };
  await checkStart();
  await click('[data-layout=draw]');
  await page.waitForSelector('[data-layout=draw][aria-pressed=true]');
  await page.reload();
  await checkStart();
  await click('[data-layout=draw]');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('aidd.web.v1'))?.prefs.layout==='draw');
  await page.goto(new URL('app/index.html',root).href);
  await checkStart();
  await click('#navActions [data-web=desk]');
  await at('#/workbench');
  await click('[data-web=names]');
  assert.equal(await page.locator('#drugLookup [data-lookup-drug]').count(),713);
  await page.keyboard.press('Escape');
  await find('Tyr');
  await at('#/amino-acid/tyrosine');
  await click('#aaMark');
  const range=page.locator('article input[type=range]');
  await range.press('ArrowRight');
  await page.waitForFunction(()=>ph===7.5);
  await click('article [data-ph-lock]');
  await page.reload();
  await page.waitForFunction(()=>phLocked&&ph===7.5);
  await click('article [data-ph-lock]');
  await click('article [data-group=phenol]');
  await at('#/group/phenol');
  await page.goBack();
  await at('#/amino-acid/tyrosine');
  await page.waitForSelector('#aaMark[aria-pressed=true]');
  await page.waitForFunction(()=>!phLocked&&ph===7.4);
  await find('CML');
  await at('#/disease/cml');
  await find('EGFR');
  await page.waitForURL(url=>url.hash.startsWith('#/target/EGFR'));
  await find('MW < 300');
  await page.waitForFunction(()=>catalogue('drug').length===206);
  await find('ymtn');
  await at('#/drug/imatinib');
  await download('svg');
  await click('.pocketToggle');
  await page.waitForSelector('[data-chain="A"]');
  await click('[data-overview="0"]');
  await click('[data-pair="0"]');
  await at('#/complex/2HYY?drug=imatinib&pocket=1&pair=0');
  await page.reload();
  await page.waitForSelector('[data-pair="0"].pinned');
  await click('.web-logo');
  await click('.wb-shortcuts [data-web=structure]');
  await click('.ss-sample');
  await page.waitForSelector('.ss-add');
  assert.match(await page.locator('.ss-message').innerText(),/25/);
  for(const i of [0,1])await page.locator('.ss-add').nth(i).click();
  await click('.ss-compare');
  await page.waitForSelector('.rxCmpDiagram');
  await download('csv');
  await click('.web-logo');
  await click('[data-web=exampleCompare]');
  await page.waitForURL(url=>url.hash.startsWith('#/compare/drugs/imatinib,'));
  await page.reload();
  await page.waitForFunction(()=>chemistry.scaffolds.length>0);
  await download('png');
  await click('[data-rx-pick=toggle]');
  await at('#/drug/imatinib');
  await page.setViewportSize({width:1024,height:700});
  await click('.pocketToggle');
  await page.waitForSelector('[data-chain="A"]');
  const rect=await page.locator('[data-chain="A"]').boundingBox();
  assert(rect.y+rect.height<=700,'Chain selector must fit in the viewport');
  assert.deepEqual(failures,[]);
  console.log('Offline website passed. Navigation, search, favorites, structure, contact, comparison and downloads verified.');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.AIDD_CHROMIUM||undefined});
  try{await check(browser)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
