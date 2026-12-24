// Real file:// workflows. The wall clock and denial/error responses are controlled;
// there is no network, account, notification prompt, or real user state.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const KEY = 'bk-pomodoro-v2', LEGACY = 'bk-pomodoro-v1';
const T = Date.UTC(2026, 3, 15, 12);
const evidence = path.resolve('test-results/mobile-footer');
const readState = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const fixture = {
  lang: 'en',
  settings: {focus:25, short:5, long:15, flow:true, sound:false, notify:false, autoBreak:false, autoFocus:false},
  timer: {mode:'focus', round:1, running:false, plannedMs:1500000, remainingMs:1500000, endAt:null, startedAt:null, durationAdjusted:false, flowOvertime:false, flowElapsedMs:0, flowStartAt:null, distractions:0, intention:''},
  history: [{id:'previous',startedAt:T-86400000-900000,endedAt:T-86400000,durationMs:900000,plannedMs:1500000,overtimeMs:0,round:1,intention:'Old draft',distractions:2}],
  presets:[{focus:30,short:5,long:15}]
};
async function scenario(browser, file, width, lang, name, run, seed = fixture, init, seedKey = KEY) {
  const context = await browser.newContext({viewport:{width,height:width===320?568:900},locale:lang,offline:true,isMobile:width<=620,hasTouch:width<=620,timezoneId:'UTC',acceptDownloads:true,reducedMotion:'reduce'});
  const page = await context.newPage(), errors=[], requests=[];
  page.setDefaultTimeout(6000);
  context.on('request',r=>{if(/^https?:/.test(r.url())) requests.push(r.url())});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  try {
    const url=pathToFileURL(path.resolve(file)).href;
    if(init) await page.addInitScript(init);
    await page.clock.setFixedTime(T);
    if(seed!==null){
      // Seed exactly once at the real file origin, before any app code opens. Never
      // reinstall fixtures on reload, in PiP windows, or during document.open().
      await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture setup</title>'}),{times:1});
      await page.goto(url);assert.equal(await page.title(),'Fixture setup');
      await page.evaluate(({key,value})=>localStorage.setItem(key,value),
        {key:seedKey,value:typeof seed==='string'?seed:JSON.stringify({...seed,lang})});
      await page.reload();
    }else await page.goto(url);
    await page.locator('#helpButton').waitFor();
    await run(page,width);
    assert.deepEqual(errors,[],'no script/console errors');
    assert.deepEqual(requests,[],'offline: no HTTP(S) requests attempted');
    console.log('PASS '+name+' '+file+' '+lang+' '+width);
  } catch(e) {
    await page.screenshot({path:path.join(evidence,'failure-'+name+'.png')}).catch(()=>{});
    throw new Error([name,file,lang,width,e.message].join(' '), {cause:e});
  } finally {await context.close();}
}
async function advance(page,ms) {
  await page.clock.setFixedTime(T+ms);
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
}
async function download(page,id) {
  const menu=page.locator('#historyExport');
  if(await menu.getAttribute('open')===null) await menu.locator('summary').click();
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(id).click()]);
  return fs.readFile(await file.path(),'utf8');
}
async function lifecycle(p,width){
  const $=id=>p.locator('#'+id), click=id=>width<=620?$(id).tap():$(id).click();
  const go=width<=620?'mobileToggleButton':'mainToggleButton', finish=width<=620?'mobileFinishButton':'finishButton', add=width<=620?'mobileAddButton':'addFiveButton';
  const state=()=>readState(p), task='Docs "v2", 日本語';
  assert.equal(await $('timerTime').innerText(),'25:00');
  await click('historyAllButton');
  assert.match(await $('historyList').innerText(),/Old draft/);
  await p.locator('.history-reuse').first().click();
  assert.equal(await $('intentionInput').inputValue(),'Old draft');
  await $('intentionInput').fill(task);
  await click('settingsButton');
  await $('focusMinutesInput').fill('0'); await click('settingsSave');
  assert.equal(await $('settingsDialog').isVisible(),true,'invalid duration keeps draft open');
  assert.equal((await state()).settings.focus,25);
  await $('focusMinutesInput').fill('1'); await click('durationSetSave'); await click('durationSetSave');
  assert.equal((await state()).presets.length,2,'no duplicate presets');
  await p.locator('.duration-set-remove').last().click(); await click('durationSetUndo');
  await click('settingsCancel'); assert.equal((await state()).settings.focus,25);
  await click('settingsButton'); await p.locator('.duration-set-apply').last().click(); await click('settingsSave');
  assert.equal(await $('timerTime').innerText(),'1:00');
  await click(go); await advance(p,15000);
  await click('distractionButton'); await click('toastAction'); assert.equal((await state()).timer.distractions,0);
  await click('distractionButton'); await click(go); assert.equal((await state()).timer.remainingMs,45000);
  await advance(p,180000);
  await p.reload(); await $('intentionInput').waitFor();
  assert.equal(await $('intentionInput').inputValue(),task); assert.equal(await $('timerTime').innerText(),'0:45');
  assert.equal((await state()).timer.running,false);
  await click('resetTimerButton'); await p.keyboard.press('Escape');
  assert.equal((await state()).timer.distractions,1); assert.equal((await state()).timer.remainingMs,45000);
  await click(go);
  // Reopen the offline file after the deadline, as on a suspended/backgrounded tab.
  await p.clock.setFixedTime(T+230000); await p.reload(); await $('timerTime').waitFor();
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).timer.flowOvertime,KEY);
  assert.match(await $('timerTime').innerText(),/\+0*0:05/);
  await click(go); await click(add);
  assert.equal((await state()).timer.flowOvertime,false); assert.equal((await state()).timer.flowElapsedMs,5000);
  assert.equal((await state()).timer.remainingMs,300000); await click(finish);
  let s=await state();
  assert.equal(s.timer.mode,'short'); assert.equal(s.timer.running,false);
  assert.equal(s.history[0].durationMs,65000); assert.equal(s.history[0].distractions,1); assert.equal(s.history[0].intention,task);
  assert.equal(await $('todaySessions').innerText(),'1');
  await click('historyTodayButton'); assert.doesNotMatch(await $('historyList').innerText(),/Old draft/);
  await click('historyAllButton'); await $('historySearchInput').fill('v2');
  const csv=await download(p,'#exportCsvButton');
  assert.equal(csv.charCodeAt(0),0xfeff); assert.match(csv,/"Docs ""v2"", 日本語"/); assert.doesNotMatch(csv,/Old draft/);
  const json=JSON.parse(await download(p,'#exportButton')); assert.equal(json.schemaVersion,1); assert.equal(json.data.history.length,2);
  await click(finish); assert.equal((await state()).timer.round,2);
  await click(go); await advance(p,240000); await click('resetTimerButton'); await click('confirmOk');
  assert.equal((await state()).timer.running,false); assert.equal((await state()).timer.remainingMs,60000);
  await click('clearHistoryButton'); await click('confirmCancel'); assert.equal((await state()).history.length,2);
  // Failure to persist a destructive operation must not remove the original records.
  await p.evaluate(k=>{const orig=Storage.prototype.setItem; Storage.prototype.setItem=function(key,...args){if(key===k)throw new DOMException('Full','QuotaExceededError'); return orig.call(this,key,...args);};},KEY);
  await click('clearHistoryButton'); await click('confirmOk'); assert.match(await $('historyList').innerText(),/日本語/);
  await p.reload(); await $('clearHistoryButton').waitFor(); await click('clearHistoryButton'); await click('confirmOk');
  assert.equal((await state()).history.length,0);
}
async function natural(p){
  const click=id=>p.locator('#'+id).click();
  await click('mainToggleButton'); await advance(p,70000);
  let s=await readState(p); assert.equal(s.history.length,2); assert.equal(s.history[0].durationMs,60000);
  assert.equal(s.history[0].endedAt,T+60000); assert.equal(s.timer.mode,'long'); assert.equal(s.timer.running,true);
  await advance(p,145000); s=await readState(p); assert.equal(s.timer.mode,'focus'); assert.equal(s.timer.round,1); assert.equal(s.timer.running,true);
  await p.locator('#intentionInput').focus(); await p.keyboard.type('pdn '); assert.equal((await readState(p)).timer.running,true,'typing does not trigger shortcuts');
  await p.locator('#intentionInput').evaluate(el=>el.blur()); await p.keyboard.press('Space'); assert.equal((await readState(p)).timer.running,false);
  await p.keyboard.press('Space'); assert.equal((await readState(p)).timer.running,true);
}
async function denied(p){
  const click=id=>p.locator('#'+id).click();
  assert.equal(await p.locator('#pipButton').isDisabled(),true,'unsupported PiP does not block timer');
  const notify=p.locator('#notifyToggle'); await notify.focus(); await p.keyboard.press('Space');
  assert.equal(await notify.isChecked(),false); assert.equal((await readState(p)).settings.notify,false);
  assert.equal(await p.evaluate(()=>window.qaPermissionRequests),1,'permission only requested on user action');
  await click('mainToggleButton'); await advance(p,10000); await click('finishButton'); assert.equal((await readState(p)).history.length,2);
}
// Controlled PiP completions exercise cancellation and stale callbacks without an OS popup.
function documentApi(){
  // Isolate the Document-only lifecycle. The separate PR12 suite exercises
  // automatic Document-to-Video fallback and both APIs' cancellation paths.
  Object.defineProperty(document,'pictureInPictureEnabled',{value:false});
  window.qaPip={requests:0,windows:[],reject:null};
  Object.defineProperty(window,'documentPictureInPicture',{value:{requestWindow(){
    const qa=window.qaPip;qa.requests++;
    if(qa.requests===1)return new Promise((_,reject)=>{qa.reject=reject;});
    const w=new EventTarget(); w.closed=false; w.document=document.implementation.createHTMLDocument();
    w.close=()=>{w.closed=true;}; // pagehide will deliberately arrive after the next open.
    qa.windows.push(w);return Promise.resolve(w);
  }}});
}
async function documentFailures(p){
  const button=p.locator('#pipButton');
  const press=()=>button.click();
  await press(); await press(); assert.equal(await p.evaluate(()=>qaPip.requests),1,'one outstanding window request');
  await p.evaluate(()=>qaPip.reject(new DOMException('Canceled','NotAllowedError')));
  await p.waitForFunction(()=>document.querySelector('#pipButton').getAttribute('aria-busy')==='false');
  await press(); const task='Focus draft'; await p.locator('#intentionInput').fill(task);
  assert.equal(await p.evaluate(()=>qaPip.windows[0].document.getElementById('pTask').textContent),task);
  await p.evaluate(()=>qaPip.windows[0].document.getElementById('pToggle').click());
  assert.equal((await readState(p)).timer.running,true);
  await press(); await press(); assert.equal(await p.evaluate(()=>qaPip.windows.length),2);
  await p.evaluate(()=>qaPip.windows[0].dispatchEvent(new Event('pagehide')));
  await p.locator('#intentionInput').fill('Second window');
  assert.equal(await p.evaluate(()=>qaPip.windows[1].document.getElementById('pTask').textContent),'Second window');
  await p.evaluate(()=>{qaPip.windows[1].close();qaPip.windows[1].dispatchEvent(new Event('pagehide'));});
  await press(); assert.equal(await p.evaluate(()=>qaPip.windows.length),3,'reopens after user closes PiP');
}
function videoApi(){
  Object.defineProperty(window,'documentPictureInPicture',{value:undefined});
  Object.defineProperty(document,'pictureInPictureEnabled',{value:true});
  window.qaVideo={tracks:[],requests:0,active:null};
  Object.defineProperty(document,'pictureInPictureElement',{get:()=>qaVideo.active});
  const orig=HTMLCanvasElement.prototype.captureStream;
  HTMLCanvasElement.prototype.captureStream=function(...args){const stream=orig.apply(this,args);qaVideo.tracks.push(...stream.getTracks());return stream;};
  HTMLMediaElement.prototype.play=async()=>{}; // media permission outcome controlled; capture tracks are real.
  HTMLVideoElement.prototype.requestPictureInPicture=async function(){
    if(++qaVideo.requests===1)throw new DOMException('Canceled','NotAllowedError');
    qaVideo.active=this;return {};
  };
  document.exitPictureInPicture=async()=>{const old=qaVideo.active;qaVideo.active=null;old.dispatchEvent(new Event('leavepictureinpicture'));};
}
async function videoFailures(p){
  const button=p.locator('#pipButton'), press=()=>button.click();
  const released=async()=>assert.deepEqual(await p.evaluate(()=>({
    ended:qaVideo.tracks.every(t=>t.readyState==='ended'),detached:document.getElementById('pipVideo').srcObject===null
  })),{ended:true,detached:true});
  await press();await released();
  await press();assert.equal(await p.evaluate(()=>qaVideo.tracks.at(-1).readyState),'live');
  await press();await released(); // close from the app
  await press();await p.evaluate(()=>document.exitPictureInPicture());await released(); // OS close callback
  await press();assert.equal(await p.evaluate(()=>qaVideo.requests),4);
  await p.evaluate(()=>document.exitPictureInPicture());await released();
}
async function main(){
  await fs.mkdir(evidence,{recursive:true});
  const browser=await chromium.launch(process.env.POMODORO_CHROMIUM?{executablePath:process.env.POMODORO_CHROMIUM}:{});
  try {
    const [normal,packed]=process.argv.slice(2);
    const files=[normal||'dist/index.html',packed||'dist/index.self-extract.html'];
    for (let i=0;i<files.length;i++) for (const [width,lang] of [[1360,i?'ja':'en'],[320,i?'en':'ja']]) await scenario(browser,files[i],width,lang,'timer-lifecycle',lifecycle);
    const alt=structuredClone(fixture); Object.assign(alt.settings,{focus:1,short:1,long:1,flow:false,autoBreak:true,autoFocus:true}); Object.assign(alt.timer,{round:4,plannedMs:60000,remainingMs:60000});
    await scenario(browser,files[0],1360,'en','auto-round',natural,alt);
    await scenario(browser,files[0],1360,'en','permission-denied',denied,fixture,()=>{
      Object.defineProperty(window,'documentPictureInPicture',{value:undefined});
      Object.defineProperty(document,'pictureInPictureEnabled',{value:false});
      window.qaPermissionRequests=0; Object.defineProperty(window,'Notification',{value:class{static permission='default'; static async requestPermission(){window.qaPermissionRequests++;throw new Error('Denied');}}});
    });
    await scenario(browser,files[0],1360,'en','pip-pending-reopen',documentFailures,fixture,documentApi);
    await scenario(browser,files[0],320,'ja','pip-fallback-cleanup',videoFailures,fixture,videoApi);
    await scenario(browser,files[1],320,'en','storage-unavailable',async p=>{
      const go=p.locator('#mobileToggleButton');
      await p.locator('#intentionInput').fill('Private tab'); await go.tap(); await advance(p,20000); await go.tap();
      assert.equal(await p.locator('#timerTime').innerText(),'24:40','in-memory timer works without storage');
      await p.reload(); await p.locator('#timerTime').waitFor();
      assert.equal(await p.locator('#intentionInput').inputValue(),''); assert.equal(await p.locator('#timerTime').innerText(),'25:00');
    },null,()=>{
      for(const op of ['getItem','setItem']){const old=Storage.prototype[op]; Storage.prototype[op]=function(key,...args){
        if(key==='bk-pomodoro-v1'||key==='bk-pomodoro-v2')throw new DOMException('Unavailable','SecurityError');return old.call(this,key,...args);
      };}
    });
    await scenario(browser,files[0],320,'ja','damaged-save',async p=>{
      await p.locator('#mobileToggleButton').click(); await advance(p,5000);
      assert.equal(await p.locator('#timerTime').innerText(),'24:55');
      assert.ok(await p.locator('#tabNotice').isVisible());
      assert.equal(await p.evaluate(k=>localStorage.getItem(k),KEY),'{broken','retain unreadable save for recovery');
    },'{broken');
  } finally {await browser.close();}
}
module.exports={fixture,KEY,LEGACY,T,evidence,readState,scenario,advance,download};
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
