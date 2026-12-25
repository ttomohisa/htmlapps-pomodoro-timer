// Check the shipped HTML itself at the phone breakpoint, narrow portrait and short landscape.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const evidence=path.resolve('test-results/mobile-footer');
const expectedVersion=JSON.parse(fs.readFileSync('app.config.json','utf8').replace(/^\uFEFF/, '')).version;
const fits=(r,w,h)=>r && r.x>=-1 && r.x+r.width<=w+1 && r.y>=-1 && r.y+r.height<=h+1;
async function layout(browser,file,lang,width,height){
  const landscape=width>=480&&width<=900&&height<=480, phone=width<=620||landscape;
  const context=await browser.newContext({viewport:{width,height},locale:lang,offline:true,isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
  const page=await context.newPage(), $=id=>page.locator('#'+id), errs=[], requests=[];
  const label=[file,lang,width+'x'+height].join(' '), capture=file==='dist/index.html'&&[320,667,1360].includes(width);
  const shot=kind=>page.screenshot({path:path.join(evidence,lang+'-'+width+'-'+kind+'.png')});
  context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
  page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  try {
    await page.goto(pathToFileURL(path.resolve(file)).href); await $('helpButton').waitFor();
    if(await page.locator('html').getAttribute('lang')!==lang) await $('languageButton').click();
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    assert.equal(await $('appFooter').isVisible(),width>820&&!landscape); assert.equal(await $('mobileDock').isVisible(),phone);
    assert.equal(await $('localBadge').isVisible(),width>820&&!landscape);
    assert.equal((await $('localBadge').textContent()).trim(),lang==='en'?'Fully local processing':'完全ローカル処理');
    assert.equal(await $('footerVersion').textContent(),'v'+expectedVersion);
    assert.equal(await page.locator('#appFooter a').getAttribute('href'),'https://github.com/ttomohisa/htmlapps-pomodoro-timer');
    assert.doesNotMatch(await page.locator('header').innerText(),/\bv?\d+\.\d+\.\d+\b/);
    const visibleTitle=()=>$('brandName').evaluate(e=>{
      const s=getComputedStyle(e),r=document.createRange();r.selectNodeContents(e);
      return {font:[s.fontSize,s.fontFamily,s.fontWeight],range:r.getBoundingClientRect().toJSON(),parent:e.getBoundingClientRect().toJSON()};
    });
    const a=await visibleTitle(); await $('languageButton').click(); const b=await visibleTitle(); await $('languageButton').click();
    assert.deepEqual(a.font,b.font,'title type is consistent across languages');
    for(const {range,parent} of [a,b]){assert.ok(fits({x:range.x,y:range.y,width:range.width,height:range.height},width,height),'title in viewport');
      assert.ok(range.right<=parent.right+1&&range.left>=parent.left-1,'no clipped title');}
    for(const id of ['languageButton','helpButton','pipButton',phone?'mobileToggleButton':'mainToggleButton']){
      const box=await $(id).boundingBox(); assert.ok(box.width>=44&&box.height>=44,id+' touch target');
    }
    const headingLeft=id=>$(id).evaluate(e=>e.getBoundingClientRect().left);
    if(width>=1000) assert.ok(Math.abs(await headingLeft('todayTitle')-await headingLeft('quickTitle'))<1,'sidebar headings align');
    if(phone) assert.ok(fits(await $('mobileDock').boundingBox(),width,height),'dock fits');
    if(landscape){
      const dock=await $('mobileDock').boundingBox();
      for(const id of ['pipButton','timerTime','intentionInput'])assert.ok(fits(await $(id).boundingBox(),width,dock.y),id+' visible above landscape dock');
    }
    if(height>=568)assert.ok(fits(await $('pipButton').boundingBox(),width,height),'mini-window visible before scrolling');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
    if(capture)await shot('home');
    if(landscape){await $('mobileToggleButton').tap(); await $('mobileToggleButton').tap();}
    const menu=$('historyExport'),summary=menu.locator('summary');
    assert.equal(await menu.getAttribute('open'),null);
    await summary.click(); await page.locator('.history-export-menu').click({position:{x:8,y:8}});
    assert.equal(await $('exportCsvButton').isVisible(),true); assert.equal(await $('exportButton').isVisible(),true);
    const menuBox=await page.locator('.history-export-menu').boundingBox(); assert.ok(menuBox.x>=-1&&menuBox.x+menuBox.width<=width+1);
    await $('historyTitle').click(); assert.equal(await menu.getAttribute('open'),null);
    await summary.focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('open'),null); assert.ok(await summary.evaluate(el=>document.activeElement===el));
    await $('helpButton').click(); const d=$('helpDialog'),body=d.locator('.dialog-body'),info=$('appInfo'),about=info.locator('summary').first();
    assert.ok(await body.evaluate(el=>el.lastElementChild.id==='appInfo'),'app info is last');
    assert.equal(await info.getAttribute('open'),null); assert.match(await about.innerText(),lang==='ja'?/アプリ情報/:/About this app/i);
    await about.focus(); await page.keyboard.press('Enter'); assert.notEqual(await info.getAttribute('open'),null);
    assert.equal(await $('buildVersion').innerText(),expectedVersion); assert.equal(await $('buildLicense').innerText(),'MIT License');
    const stamp=await $('builtAt').getAttribute('datetime'); assert.ok(Number.isFinite(Date.parse(stamp)),'build timestamp is valid');
    assert.equal(await $('builtAt').innerText(),new Date(stamp).toISOString().slice(0,16).replace('T',' ')+' UTC');
    await $('builtAt').scrollIntoViewIfNeeded();
    assert.ok(fits(await $('builtAt').boundingBox(),width,height),'time is reachable at bottom');
    assert.ok(await body.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'help width');
    if(capture)await shot('about');
    const box=await d.boundingBox(), outside=[[1,1],[width-1,1],[1,height-1],[width-1,height-1]].find(([x,y])=>x<box.x||x>box.x+box.width||y<box.y||y>box.y+box.height);
    assert.ok(outside,'real backdrop'); const y=await page.evaluate(()=>scrollY);
    await page.mouse.move(...outside); await page.mouse.wheel(0,350); await page.waitForTimeout(100); assert.equal(await page.evaluate(()=>scrollY),y,'no backdrop scroll');
    for(const how of ['backdrop','Escape','close']){
      if(how==='backdrop')await page.mouse.click(...outside);else if(how==='Escape')await page.keyboard.press('Escape');else await $('helpClose').click();
      await d.waitFor({state:'hidden'}); assert.ok(await $('helpButton').evaluate(el=>el===document.activeElement),'focus returns to Help');
      if(how!=='close')await $('helpButton').click();
    }
    // Both new opt-in settings and Save stay reachable without moving the page underneath.
    await $('settingsButton').click();
    const settings=$('settingsDialog'), panel=settings.locator('.dialog-body');
    for(const id of ['scaleFlowBreakToggle','hideTaskToggle']){
      const input=$(id), name=await input.getAttribute('aria-labelledby'), desc=await input.getAttribute('aria-describedby');
      assert.ok(name&&desc&&await $(name).innerText()&&await $(desc).innerText());
      assert.equal(await input.isChecked(),false,'setting defaults off');
      const target=input.locator('..');await target.scrollIntoViewIfNeeded();
      const box=await target.boundingBox();assert.ok(fits(box,width,height)&&box.width>=44&&box.height>=44,id+' reachable touch target');
    }
    assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'settings fit viewport');
    if(capture)await shot('options');
    await $('settingsSave').scrollIntoViewIfNeeded();assert.ok(fits(await $('settingsSave').boundingBox(),width,height),'Save reachable');
    await page.keyboard.press('Escape');await settings.waitFor({state:'hidden'});
    assert.deepEqual(requests,[]);assert.deepEqual(errs,[]);console.log('PASS '+label);
  }catch(e){await shot('failed').catch(()=>{});throw new Error(label+': '+e.message,{cause:e});}finally{await context.close();}
}
async function main(){
  fs.mkdirSync(evidence,{recursive:true});
  const browser=await chromium.launch(process.env.POMODORO_CHROMIUM?{executablePath:process.env.POMODORO_CHROMIUM}:{});
  try{
    for(const lang of ['ja','en'])for(const [w,h] of [[1360,900],[821,568],[820,568],[621,568],[620,568],[320,568],[393,252],[667,375],[760,360]])await layout(browser,'dist/index.html',lang,w,h);
    await layout(browser,'pomodoro-timer.html','en',360,640);await layout(browser,'dist/index.self-extract.html','ja',360,640);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
