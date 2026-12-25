// Verify the targeted corrections recovered from the old UI PR, not its stale
// application. Uses real DOM/localStorage/Web Locks and controlled OS API outcomes.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {fixture,KEY,T,readState,scenario,advance,download,evidence}=require('./timer-workflows.browser.cjs');
const MIN=60000;
const $=(p,id)=>p.locator('#'+id);
const btn=(p,wide,phone)=>$(p,p.viewportSize().width<=620?phone:wide);
const go=p=>btn(p,'mainToggleButton','mobileToggleButton').click();
const finish=p=>btn(p,'finishButton','mobileFinishButton').click();
const add=p=>btn(p,'addFiveButton','mobileAddButton');
const ready=p=>p.waitForFunction(()=>!document.getElementById('mainToggleButton').disabled);
const mirror=p=>p.waitForFunction(()=>!document.getElementById('tabNotice').hidden&&document.getElementById('mainToggleButton').disabled);
const settled=p=>p.waitForFunction(()=>document.getElementById('pipButton').getAttribute('aria-busy')==='false');
function audioAndNotifications(){
  window.qaAudio=0;window.qaNotices=[];
  window.AudioContext=class{
    constructor(){this.state='running';this.currentTime=0;this.destination={};}
    createOscillator(){return {frequency:{},connect(){},start(){window.qaAudio++;},stop(){}};}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
  };
  window.Notification=class{
    static permission='granted';
    constructor(title,options){window.qaNotices.push({title,...options});}
  };
}
const counts=p=>p.evaluate(()=>[window.qaAudio,window.qaNotices.length]);
async function boundary(p,quiet){
  await ready(p);await go(p);
  // Click in the narrow time window after the deadline but before any
  // interval/visibility callback can notice expiry. No race between test steps.
  if(quiet){
    await p.evaluate(({at,id})=>{Date.now=()=>at;document.getElementById(id).click();},
      {at:T+25*MIN+1234,id:p.viewportSize().width<=620?'mobileAddButton':'addFiveButton'});
    assert.deepEqual(await counts(p),[0,0],'explicit +5 must not announce just-crossed Flow expiry');
  }else{
    await advance(p,25*MIN+1234);assert.deepEqual(await counts(p),[2,1],'ordinary Flow expiry chimes/notifies once');
    await add(p).click();assert.deepEqual(await counts(p),[2,1],'already announced Flow is not announced twice');
  }
  let s=await readState(p);assert.equal(s.timer.running,true);assert.equal(s.timer.flowOvertime,false);
  assert.equal(s.timer.flowElapsedMs,1234);assert.equal(s.timer.remainingMs,5*MIN);assert.equal(s.timer.plannedMs,30*MIN);
  // The explicitly overridden Date.now holds for quiet mode; move it to the
  // intended final wall-clock time before re-entering/re-observing Flow.
  await p.evaluate(at=>{Date.now=()=>at;document.dispatchEvent(new Event('visibilitychange'));},T+50*MIN+789);
  s=await readState(p);assert.equal(s.timer.flowOvertime,true);await finish(p);
  s=await readState(p);
  assert.equal(s.history[0].durationMs,50*MIN+789);assert.equal(s.history[0].overtimeMs,20*MIN+789);
  assert.equal(s.history[0].plannedMs,30*MIN);assert.equal(s.timer.mode,'short');assert.equal(s.timer.plannedMs,10*MIN);
  assert.deepEqual(await counts(p),quiet?[4,2]:[6,3],'new actual Flow and completion each produce one chime/notice');
}
async function nonFlow(p){
  await ready(p);await go(p);
  await p.evaluate(({at,id})=>{Date.now=()=>at;document.getElementById(id).click();},
    {at:T+25*MIN+1234,id:p.viewportSize().width<=620?'mobileAddButton':'addFiveButton'});
  const s=await readState(p);assert.equal(s.history.length,1);assert.equal(s.history[0].durationMs,25*MIN);
  assert.equal(s.timer.mode,'short');assert.equal(s.timer.plannedMs,5*MIN,'+5 must not extend the new phase accidentally');
  assert.deepEqual(await counts(p),[2,1],'ordinary non-Flow expiry is not silenced');
}
async function watchRoundAndReuse(p){
  await p.evaluate(()=>{
    window.qaRounds=Array.from(document.querySelectorAll('#rounds .round-dot'));
    window.qaReuseChanges=0;window.qaRoundsChanges=0;
    const list=document.getElementById('historyList'),rounds=document.getElementById('rounds');
    window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(records=>{
      for(const record of records){
        if(record.target===rounds&&record.type==='childList')window.qaRoundsChanges++;
        if(record.type==='attributes'&&record.target.matches('.history-reuse'))window.qaReuseChanges++;
      }
    });
    window.qaObserver.observe(rounds,{childList:true});window.qaObserver.observe(list,{subtree:true,attributes:true,attributeFilter:['title','disabled']});
  });
}
async function stableTicks(p){
  await p.waitForTimeout(850);
  const changes=await p.evaluate(()=>({
    same:qaRounds.every((dot,i)=>document.querySelectorAll('#rounds .round-dot')[i]===dot),
    rounds:qaRoundsChanges,reuse:qaReuseChanges
  }));
  assert.deepEqual(changes,{same:true,rounds:0,reuse:0},'repeated idle/timer ticks leave unchanged DOM in place');
}
async function checkRound(p,round){
  const dots=$(p,'rounds').locator('.round-dot');assert.equal(await dots.count(),4);
  for(let i=0;i<4;i++){
    const cls=await dots.nth(i).getAttribute('class');assert.equal(cls.split(/\s+/).includes('done'),i<round-1);assert.equal(cls.split(/\s+/).includes('current'),i===round-1);
  }
  assert.match(await $(p,'rounds').getAttribute('aria-label'),new RegExp(round+'\\s*/\\s*4'));
  await watchRoundAndReuse(p);await stableTicks(p);
}
async function roundsAndReuse(p){
  await ready(p);await checkRound(p,1);
  const reuse=p.locator('.history-reuse').first();assert.ok(await reuse.isEnabled());
  const initialLabel=await $(p,'rounds').getAttribute('aria-label');
  await $(p,'languageButton').click();assert.notEqual(await $(p,'rounds').getAttribute('aria-label'),initialLabel);
  await checkRound(p,1);
  // New rows from filtering and relocalization still need the correct enabled
  // state, even though the state key did not change.
  await $(p,'historySearchInput').fill('absent');assert.equal(await reuse.count(),0);
  await $(p,'historySearchInput').fill('');assert.ok(await reuse.isEnabled());
  await go(p);assert.ok(await reuse.isDisabled());await checkRound(p,1);
  await $(p,'historySearchInput').fill('absent');await $(p,'historySearchInput').fill('');assert.ok(await reuse.isDisabled());
  await advance(p,10000);await finish(p);assert.ok(await reuse.isDisabled());await checkRound(p,1);
  await finish(p);assert.ok(await reuse.isEnabled());await checkRound(p,2);
  const b=await p.context().newPage();const errors=[];b.on('pageerror',e=>errors.push(e.message));await b.goto(p.url());await mirror(b);
  await checkRound(b,2);assert.ok(await b.locator('.history-reuse').first().isDisabled());
  // Same key, but ownership changes: all reuse actions must be updated.
  await p.close();await ready(b);assert.ok(await b.locator('.history-reuse').first().isEnabled());
  await checkRound(b,2);assert.deepEqual(errors,[]);
}
async function today(p,lang){
  await ready(p);assert.equal(await $(p,'todayMinutes').innerText(),'0');
  await go(p);await advance(p,20123);await finish(p);
  const seconds=()=>$(p,'todayMinutes').innerText();
  const value=await seconds();assert.equal(value,lang==='ja'?'20秒':'20 sec','sub-minute positive total displays seconds');

  const label=await $(p,'todayMinutesLabel').innerText();assert.equal(label,lang==='ja'?'集中時間':'focus time');
  const rect=await $(p,'todayMinutes').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=p.viewportSize().width+1);
  await $(p,'languageButton').click();assert.equal(await seconds(),lang==='ja'?'20 sec':'20秒');
  await finish(p);await go(p);await advance(p,60123);await finish(p);
  assert.equal(await seconds(),'1','minute totals keep existing rounded display');
}
function pipApis(){
  const qa=window.qaPip={docCalls:0,videoCalls:0,direct:'reject',video:'resolve',windows:[],tracks:[],active:null,requestDoc:null,requestVideo:null,exits:0};
  function docWindow(){const w=new EventTarget();w.closed=false;w.document=document.implementation.createHTMLDocument();
    w.close=()=>{w.closed=true;w.dispatchEvent(new Event('pagehide'));};qa.windows.push(w);return w;}
  Object.defineProperty(window,'documentPictureInPicture',{configurable:true,value:{requestWindow(){
    qa.docCalls++;
    if(qa.direct==='pending')return new Promise((resolve,reject)=>{qa.requestDoc={resolve:()=>resolve(docWindow()),reject:()=>reject(new DOMException('Denied','NotAllowedError'))};});
    if(qa.direct==='reject')return Promise.reject(new DOMException('Denied','NotAllowedError'));
    return Promise.resolve(docWindow());
  }}});
  Object.defineProperty(document,'pictureInPictureEnabled',{configurable:true,value:true});
  Object.defineProperty(document,'pictureInPictureElement',{get:()=>qa.active});
  const capture=HTMLCanvasElement.prototype.captureStream;
  HTMLCanvasElement.prototype.captureStream=function(...args){const s=capture.apply(this,args);qa.tracks.push(...s.getTracks());return s;};
  HTMLMediaElement.prototype.play=async()=>{};
  HTMLVideoElement.prototype.requestPictureInPicture=function(){
    const v=this;qa.videoCalls++;
    if(qa.video==='pending')return new Promise((resolve,reject)=>{qa.requestVideo={resolve:()=>{qa.active=v;resolve({});},reject};});
    if(qa.video==='reject')return Promise.reject(new DOMException('Denied','NotAllowedError'));
    qa.active=v;return Promise.resolve({});
  };
  document.exitPictureInPicture=async()=>{qa.exits++;const old=qa.active;qa.active=null;old?.dispatchEvent(new Event('leavepictureinpicture'));};
}
const pipState=p=>p.evaluate(()=>({doc:qaPip.docCalls,video:qaPip.videoCalls,live:qaPip.tracks.filter(t=>t.readyState==='live').length,
  active:!!qaPip.active,attached:!!document.getElementById('pipVideo').srcObject}));
async function fallback(p){
  await ready(p);const button=$(p,'pipButton');await button.click();await settled(p);
  assert.deepEqual(await pipState(p),{doc:1,video:1,live:1,active:true,attached:true},'Document PiP denial falls back to a real capture stream');
  await button.click();await settled(p);assert.deepEqual(await pipState(p),{doc:1,video:1,live:0,active:false,attached:false});
  // Both supported APIs denied: no dangling tracks, timer remains usable.
  await p.evaluate(()=>{qaPip.video='reject';});await button.click();await settled(p);
  assert.deepEqual(await pipState(p),{doc:2,video:2,live:0,active:false,attached:false});
  await go(p);await advance(p,12345);await go(p);
  assert.equal((await readState(p)).timer.remainingMs,25*MIN-12345);
  // A new invocation is allowed to prefer Document PiP again.
  await p.evaluate(()=>{qaPip.direct='resolve';});await button.click();await settled(p);
  assert.equal(await p.evaluate(()=>qaPip.windows.length),1);assert.equal((await pipState(p)).video,2);
  await button.click();await settled(p);
}
async function unsupportedFallback(p){
  await ready(p);await p.evaluate(()=>Object.defineProperty(document,'pictureInPictureEnabled',{value:false}));await $(p,'pipButton').click();await settled(p);
  assert.deepEqual(await pipState(p),{doc:1,video:0,live:0,active:false,attached:false});await go(p);assert.equal((await readState(p)).timer.running,true);
}
async function handoff(p,kind){
  await ready(p);const peer=await p.context().newPage();await peer.goto(p.url());await mirror(peer);
  const errors=[];peer.on('pageerror',e=>errors.push(e.message));
  await p.evaluate(kind=>{if(kind==='video'){qaPip.video='pending';Object.defineProperty(window,'documentPictureInPicture',{value:undefined});}else qaPip.direct='pending';},kind);
  await $(p,'pipButton').click();
  await p.waitForFunction(kind=>kind==='video'?!!qaPip.requestVideo:!!qaPip.requestDoc,kind);
  // Keep the old document alive to deliver delayed Promise outcomes after
  // pagehide/handoff, as browser platform callbacks can arrive via BFCache.
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await ready(peer);const before=await readState(peer);
  await p.evaluate(kind=>{if(kind==='video')qaPip.requestVideo.resolve();else if(kind==='doc-resolve')qaPip.requestDoc.resolve();else qaPip.requestDoc.reject();},kind);
  await p.waitForTimeout(400);await p.waitForFunction(()=>!qaPip.active&&!document.getElementById('pipVideo').srcObject);
  assert.equal((await pipState(p)).live,0);assert.equal((await pipState(p)).video,kind==='video'?1:0,'obsolete Document request must never start fallback');
  assert.equal(await p.evaluate(()=>qaPip.windows.every(w=>w.closed)),true);
  assert.deepEqual(await readState(peer),before);await go(peer);assert.equal((await readState(peer)).timer.running,true);assert.deepEqual(errors,[]);
}
async function undo(p,owner){
  await ready(p);await go(p);
  if(owner)await p.evaluate(k=>{const save=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw new DOMException('Full','QuotaExceededError');return save.call(this,key,value);};},KEY);
  await $(p,'distractionButton').click();assert.equal(await $(p,'distractionCount').innerText(),'1');
  assert.ok(await $(p,'toastAction').isVisible(),'undo is available even when only this tab stores the edit');
  await $(p,'toastAction').click();assert.equal(await $(p,'distractionCount').innerText(),'0');
  await $(p,'distractionButton').click();await advance(p,8000);await finish(p);
  await p.evaluate(()=>document.getElementById('toastAction').click());
  assert.equal(await $(p,'distractionCount').innerText(),'0','stale undo does not alter next phase');
  const json=JSON.parse(await download(p,'#exportButton'));
  assert.equal(json.data.history[0].distractions,1,'completed record unchanged');
}
// Optional authentic v1.1.1 artifacts run as the first, still-active
// controller. Replace the downloaded file at exactly the same URL.
async function previousRelease(p,nextFile){
  await ready(p);assert.equal(await $(p,'buildVersion').textContent(),'1.1.1');
  await $(p,'settingsButton').click();
  for(const id of ['hideTaskToggle','scaleFlowBreakToggle']){
    const el=$(p,id);if(!await el.isChecked()){await el.focus();await p.keyboard.press('Space');}
    assert.equal(await el.isChecked(),true);
  }
  await $(p,'settingsSave').click();
  await $(p,'intentionInput').fill('Previous release task');await go(p);await advance(p,26*MIN+123);await finish(p);
  await go(p);await advance(p,27*MIN+456);await go(p);
  const old=await readState(p);assert.equal(old.history.length,1);assert.equal(old.timer.running,false);
  const b=await p.context().newPage(),errors=[],body=await fs.readFile(nextFile);
  b.on('pageerror',e=>errors.push(e.message));
  await b.route(p.url(),r=>r.fulfill({contentType:'text/html',body}));await b.goto(p.url());await mirror(b);
  assert.equal(await $(b,'buildVersion').textContent(),require('../app.config.json').version);assert.deepEqual(await readState(b),old);
  await p.close();await ready(b);assert.deepEqual(await readState(b),old);
  await b.reload();await ready(b);assert.deepEqual(await readState(b),old);
  assert.deepEqual(errors,[]);
}
async function main(){
  await fs.mkdir(evidence,{recursive:true});
  const browser=await chromium.launch(process.env.POMODORO_CHROMIUM?{executablePath:process.env.POMODORO_CHROMIUM}:{});
  const [normal='dist/index.html',packed='dist/index.self-extract.html',priorNormal,priorPacked]=process.argv.slice(2);
  try{
    for(const [file,width,lang] of [[normal,1360,'en'],[packed,320,'ja']]){
      const seed={...fixture,history:[],settings:{...fixture.settings,flow:true,sound:true,notify:true,scaleFlowBreak:true}};
      await scenario(browser,file,width,lang,'quiet-plus-five',p=>boundary(p,true),seed,audioAndNotifications);
      await scenario(browser,file,width,lang,'ordinary-expiry',p=>boundary(p,false),seed,audioAndNotifications);
      await scenario(browser,file,width,lang,'ordinary-nonflow',nonFlow,{...seed,settings:{...seed.settings,flow:false}},audioAndNotifications);
      await scenario(browser,file,width,lang,'stable-rounds-and-reuse',roundsAndReuse);
      await scenario(browser,file,width,lang,'today-seconds',p=>today(p,lang),{...fixture,history:[]});
      await scenario(browser,file,width,lang,'document-video-fallback',fallback,fixture,pipApis);
      await scenario(browser,file,width,lang,'document-only-denied',unsupportedFallback,fixture,pipApis);
      for(const kind of ['doc-reject','doc-resolve','video'])await scenario(browser,file,width,lang,'stale-pip-'+kind,p=>handoff(p,kind),fixture,pipApis);
      await scenario(browser,file,width,lang,'undo-save-failure',p=>undo(p,true),{...fixture,history:[]});
      await scenario(browser,file,width,lang,'undo-session-only',p=>undo(p,false),null,()=>Object.defineProperty(navigator,'locks',{value:undefined}));
    }
    for(const [prior,next,width,lang] of [[priorNormal,normal,1360,'en'],[priorPacked,packed,320,'ja']])if(prior)
      await scenario(browser,prior,width,lang,'real-v111-handoff-and-upgrade',p=>previousRelease(p,next),null);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
