// Disposable browser contexts; no runtime downloads or user profiles. Optional
// extra CLI arguments are previously released normal/self-extract HTML files:
// node scripts/timer-multitab.browser.cjs <normal> <self-extract> [<old HTML>...]
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const engines = require('playwright');
const {KEY, LEGACY, T, fixture, evidence, readState, download} = require('./timer-workflows.browser.cjs');
const MIN = 60000, OLD_TASK='Legacy draft', TASK='Completed private draft';
const historical = '<!doctype html><title>Legacy writer fixture</title><input id="intentionInput"><script>'+
  'const k='+JSON.stringify(LEGACY)+',s='+JSON.stringify({...fixture,history:[],presets:[]})+
  ';const i=document.querySelector("input");function save(){s.timer.intention=i.value;localStorage.setItem(k,JSON.stringify(s));}'+
  'i.addEventListener("input",save);addEventListener("pagehide",save);</script>';
const active = p=>p.waitForFunction(()=>document.getElementById('tabNotice')?.hidden&&!document.getElementById('mainToggleButton').disabled);
const mirror = p=>p.waitForFunction(()=>document.getElementById('tabNotice')&&!document.getElementById('tabNotice').hidden&&document.getElementById('mainToggleButton').disabled);
const sessionOnly = p=>p.waitForFunction(()=>document.getElementById('tabNotice')&&!document.getElementById('tabNotice').hidden&&!document.getElementById('mainToggleButton').disabled);
const control=(p,wide,small)=>p.locator('#'+(p.viewportSize().width<=620?small:wide));
const go=p=>control(p,'mainToggleButton','mobileToggleButton').click();
const finish=p=>control(p,'finishButton','mobileFinishButton').click();
const raw=(p,key)=>p.evaluate(k=>localStorage.getItem(k),key);
async function saveSettings(p,values){
  await p.locator('#settingsButton').click();
  for(const [id,value] of Object.entries(values)){
    const el=p.locator('#'+id);
    if(typeof value==='boolean'){
      if(await el.isChecked()!==value){await el.focus();await p.keyboard.press('Space');}
      assert.equal(await el.isChecked(),value);
    }else await el.fill(String(value));
  }
  await p.locator('#settingsSave').click();
}
// Times are per document: waking an expired mirror must not advance the other
// tab's clock. Playwright's clock controller is shared by the entire context.
const advance=(p,ms)=>p.evaluate(v=>{Date.now=()=>v;document.dispatchEvent(new Event('visibilitychange'));},T+ms);
async function record(p){
  await saveSettings(p,{hideTaskToggle:true,scaleFlowBreakToggle:true});
  await p.locator('#intentionInput').fill(TASK);await go(p);await advance(p,26*MIN);await finish(p);
}
function preserved(s){
  assert.equal(s.settings.hideTask,true);assert.equal(s.settings.scaleFlowBreak,true);
  assert.deepEqual(s.history.map(h=>h.intention),[TASK]);
}
async function test(browser,file,lang,width,name,run){
  const web=process.env.POMODORO_TEST_HTTPS==='1';
  const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},locale:lang,timezoneId:'UTC',offline:!web,hasTouch:width===320,acceptDownloads:true});
  const url=web?'https://timer.invalid/standalone.html':pathToFileURL(path.resolve(file)).href, errors=[], requests=[];
  // Optional secure-origin path for engines that isolate file URLs. Only the
  // top-level document is served; all other requests are explicitly blocked.
  if(web){const body=await fs.readFile(file);await ctx.route('**/*',r=>r.request().url()===url&&r.request().isNavigationRequest()
    ?r.fulfill({contentType:'text/html',body}):r.abort());}
  ctx.setDefaultTimeout(6000);
  ctx.on('request',r=>{if(/^https?:/.test(r.url())&&!(web&&r.url()===url&&r.isNavigationRequest()&&r.resourceType()==='document'))requests.push(r.url());});
  const open=async(body,init)=>{
    const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    if(init)await p.addInitScript(init);
    if(body)await p.route(url,r=>r.fulfill({contentType:'text/html',body}));
    await p.addInitScript(epoch=>{Date.now=()=>epoch;},T);await p.goto(url);return p;
  };
  try{
    await run(open,ctx);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log('PASS',name,path.basename(file),lang,width);
  }catch(e){
    await ctx.pages().at(-1)?.screenshot({path:path.join(evidence,'multitab-failure.png')}).catch(()=>{});
    throw new Error([name,file,lang,width,e.message].join(' '),{cause:e});
  }finally{await ctx.close();}
}
async function legacyRace(open,body,ownerFirst){
  // Old and new bytes are served to distinct documents at the *same file URL*,
  // as when replacing a downloaded HTML in place while an old tab is open.
  const a=await open(body);await a.locator('#intentionInput').fill(OLD_TASK);
  await a.evaluate(()=>addEventListener('pagehide',()=>localStorage.setItem('qa-old-closed','yes')));
  const b=await open();await active(b);assert.equal(await b.locator('#intentionInput').inputValue(),OLD_TASK);
  await record(b);preserved(await readState(b));const initial=await raw(b,LEGACY);
  // Exercise a real legacy edit and a real unload, not just setItem from the test.
  await a.locator('#intentionInput').fill('Old version still running');
  assert.notEqual(await raw(b,LEGACY),initial);
  if(ownerFirst)await b.close();
  await a.close();
  const c=await open();if(ownerFirst)await active(c);else await mirror(c);
  await c.waitForFunction(()=>localStorage.getItem('qa-old-closed')==='yes');
  preserved(await readState(c));
  // Inspect the app's in-memory state through its public exporter as well as storage.
  const exported=JSON.parse(await download(c,'#exportButton'));preserved(exported.data);
  if(!ownerFirst){await b.close();await active(c);}
  await c.reload();await active(c);preserved(await readState(c));
  await c.locator('#settingsButton').click();
  assert.equal(await c.locator('#hideTaskToggle').isChecked(),true);assert.equal(await c.locator('#scaleFlowBreakToggle').isChecked(),true);
  await c.locator('#settingsCancel').click();
}
async function sameTabUpgrade(open,body){
  const p=await open(body);
  if(await p.locator('#hideTaskToggle').count())await saveSettings(p,{hideTaskToggle:true,scaleFlowBreakToggle:true});
  await p.locator('#intentionInput').fill(TASK);await go(p);await advance(p,26*MIN);await finish(p);
  await go(p);await advance(p,27*MIN);await go(p);
  const old=JSON.parse(await raw(p,LEGACY));assert.equal(old.history[0].intention,TASK);
  assert.equal(old.timer.running,false);assert.equal(old.timer.remainingMs,old.timer.plannedMs-MIN);
  await p.unrouteAll({behavior:'wait'});await p.reload();await active(p);
  const legacyRaw=await raw(p,LEGACY);
  const expectOld=s=>{
    for(const group of ['settings','timer'])for(const [field,value] of Object.entries(old[group]))
      assert.deepEqual(s[group][field],value,group+'.'+field);
    assert.deepEqual(s.history,old.history);assert.deepEqual(s.presets,old.presets);
    assert.equal(s.lang,old.lang);
  };
  expectOld(await readState(p));await p.reload();await active(p);expectOld(await readState(p));
  assert.equal(await raw(p,LEGACY),legacyRaw,'no change to retained legacy record');
}
async function modern(open,scope,lang,width){
  const a=await open();await active(a);const b=await open();await mirror(b);
  for(const id of ['settingsButton','resetTimerButton','pipButton','mobileToggleButton','mainToggleButton','clearHistoryButton']){
    assert.equal(await b.locator('#'+id).isDisabled(),true,id+' is unavailable in mirror');
  }
  assert.equal(await b.locator('#intentionInput').isEditable(),false);
  assert.ok(await b.locator('#tabNotice').innerText());
  assert.equal(await b.locator('html').getAttribute('lang'),lang);
  assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow');
  const rect=await b.locator('#tabNotice').boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width+1&&rect.y+rect.height<=b.viewportSize().height,'notice visible without scrolling');
  await b.screenshot({path:path.join(evidence,'multitab-'+scope+'-'+lang+'-'+width+'.png')});
  await b.locator('#helpButton').click();await b.keyboard.press('Escape');
  await saveSettings(a,{focusMinutesInput:1,scaleFlowBreakToggle:true,hideTaskToggle:true});
  const flow=a.locator("#flowToggle");if(await flow.isChecked()){await flow.focus();await a.keyboard.press("Space");}
  await a.locator('#intentionInput').fill(TASK);
  await b.waitForFunction(t=>document.getElementById('intentionInput').value===t,TASK);
  await go(a);await advance(a,15000);await go(a);
  assert.equal((await readState(b)).timer.remainingMs,45000);
  for(const key of ['Space','n','d','p'])await b.keyboard.press(key);
  assert.equal((await readState(a)).history.length,0);assert.equal((await readState(a)).timer.running,false);
  await b.reload();await mirror(b);assert.equal(await b.locator('#timerTime').innerText(),'0:45');
  // The waiting tab must neither expire the focus early nor record a duplicate.
  await go(a);await advance(b,2*MIN);assert.equal((await readState(b)).history.length,0);
  const c=await open();await mirror(c);await a.close();
  await active(b);await b.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).history.length===1,KEY);
  await mirror(c);await advance(c,2*MIN);preserved(await readState(b));
  await c.waitForFunction(t=>document.getElementById('historyList').textContent.includes(t),TASK);
  const csv=await download(c,'#exportCsvButton');assert.ok(csv.includes(TASK));
  await b.locator('#clearHistoryButton').click();await b.keyboard.press('Escape');preserved(await readState(c));
  await b.locator('#clearHistoryButton').click();await b.locator('#confirmOk').click();
  await c.waitForFunction(t=>!document.getElementById('historyList').textContent.includes(t),TASK);
  assert.deepEqual((await readState(c)).history,[]);
  await b.close();await active(c);await c.reload();await active(c);assert.deepEqual((await readState(c)).history,[]);
}
async function competing(open){
  const pages=await Promise.all([open(),open(),open()]);
  // During lock acquisition the notice is intentionally hidden, but the timer
  // controls are disabled. Wait for every tab to finish that checking state.
  await Promise.all(pages.map(p=>p.waitForFunction(()=>{
    const notice=document.getElementById('tabNotice'), toggle=document.getElementById('mainToggleButton');
    return !!notice&&!!toggle&&notice.hidden!==toggle.disabled;
  })));
  const owners=[];
  for(const p of pages){
    if(await p.locator('#tabNotice').isHidden()&&await p.locator('#mainToggleButton').isEnabled())owners.push(p);
    else await mirror(p);
  }
  assert.equal(owners.length,1,'only one initial controller');
  const locks=await owners[0].evaluate(()=>navigator.locks.query());
  assert.equal(locks.held.filter(lock=>lock.name===KEY).length,1,'one exclusive storage lock');
  assert.equal(locks.pending.filter(lock=>lock.name===KEY).length,2,'both mirrors are waiting for the lock');
  const owner=owners[0],waiting=pages.filter(p=>p!==owner);
  for(const p of waiting)await mirror(p);
  await owner.locator('#intentionInput').fill(TASK);
  await waiting[0].close();await owner.close();await active(waiting[1]);
  assert.equal(await waiting[1].locator('#intentionInput').inputValue(),TASK,'closed waiting tab cannot take the lock');
}
async function unsupported(open,init){
  const safe=await open();await active(safe);await saveSettings(safe,{hideTaskToggle:true});await safe.locator('#intentionInput').fill(OLD_TASK);await go(safe);
  const before=await raw(safe,KEY);const isolated=await open(null,init);await sessionOnly(isolated);
  assert.ok(await isolated.locator('#tabNotice').innerText());
  const local=JSON.parse(await download(isolated,'#exportButton')).data;
  assert.equal(local.timer.running,false,'do not duplicate another active timer');assert.equal(local.settings.hideTask,true);
  await isolated.locator('#intentionInput').fill(TASK);await go(isolated);await advance(isolated,8000);await go(isolated);
  assert.equal(await isolated.locator('#timerTime').innerText(),'24:52');
  assert.equal(await raw(safe,KEY),before,'isolated edits never touched shared storage');
  await isolated.close();await safe.reload();await active(safe);assert.equal(await safe.locator('#intentionInput').inputValue(),OLD_TASK);
}
async function main(){
  await fs.mkdir(evidence,{recursive:true});
  const [normal='dist/index.html',packed='dist/index.self-extract.html',...older]=process.argv.slice(2);
  const legacy=[['offline-fixture',historical],...await Promise.all(older.map(async f=>[path.basename(f),await fs.readFile(f)]))];
  const engine=process.env.POMODORO_ENGINE||'chromium';
  const browser=await engines[engine].launch(engine==='chromium'&&process.env.POMODORO_CHROMIUM?{executablePath:process.env.POMODORO_CHROMIUM}:{});
  console.log('Browser:',engine,browser.version(),process.env.POMODORO_TEST_HTTPS==='1'?'intercepted HTTPS':'offline file://');
  try{
    for(const [i,file] of [normal,packed].entries()){
      for(const [lang,w] of [['ja',320],['en',1360]])await test(browser,file,lang,w,'two-tabs',open=>modern(open,i,lang,w));
      for(const [label,body] of legacy){
        await test(browser,file,i?'ja':'en',i?320:1360,'legacy-'+label,open=>legacyRace(open,body,!!i));
        if(label!=='offline-fixture')await test(browser,file,i?'ja':'en',i?320:1360,'same-tab-upgrade-'+label,open=>sameTabUpgrade(open,body));
      }
    }
    await test(browser,normal,'en',1360,'simultaneous-opens',competing);
    await test(browser,packed,'ja',320,'no-web-locks',open=>unsupported(open,()=>Object.defineProperty(navigator,'locks',{value:undefined})));
    await test(browser,normal,'en',1360,'lock-request-denied',open=>unsupported(open,()=>Object.defineProperty(navigator,'locks',{value:{request(){return Promise.reject(new DOMException('Denied','SecurityError'));}}})));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
