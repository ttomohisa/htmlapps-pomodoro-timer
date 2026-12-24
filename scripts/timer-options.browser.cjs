// Run against real standalone files offline. For opt-in native PiP window verification:
// POMODORO_NATIVE_PIP=1 node scripts/timer-options.browser.cjs (requires both Chromium PiP APIs).
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {T,KEY,LEGACY,evidence,fixture,readState,scenario,advance,download}=require('./timer-workflows.browser.cjs');
const MIN=60000, PRIVATE='Window check 641', EDITED='Renamed item 823';
async function settings(p,values,save=true){
  await p.locator('#settingsButton').click();
  for(const [id,value] of Object.entries(values)){
    const field=p.locator('#'+id);
    if(typeof value==='boolean'){
      if(await field.isChecked()!==value){await field.focus();await p.keyboard.press('Space');}
      assert.equal(await field.isChecked(),value,id+' is keyboard-operable');
    }else await field.fill(String(value));
  }
  await p.locator(save?'#settingsSave':'#settingsCancel').click();
}
const control=(p,wide,small)=>p.locator('#'+(p.viewportSize().width<=620?small:wide));
const go=p=>control(p,'mainToggleButton','mobileToggleButton').click();
const finish=p=>control(p,'finishButton','mobileFinishButton').click();
const add=p=>control(p,'addFiveButton','mobileAddButton').click();
async function scopedOptionDefaults(p){
  await p.locator('#settingsButton').click();
  for(const id of ['hideTaskToggle','scaleFlowBreakToggle'])assert.equal(await p.locator('#'+id).isChecked(),false,'opt-in for existing saves');
  await p.locator('#settingsCancel').click();
}
function notificationSpy(){
  window.qaNotices=[];
  Object.defineProperty(window,'Notification',{value:class{
    static permission='granted';
    constructor(title,options){window.qaNotices.push({title,body:options.body});}
  }});
}
function documentShim(){
  const windows=[];window.qaPipWindows=windows;
  Object.defineProperty(window,'documentPictureInPicture',{value:{get window(){return windows.at(-1)?.closed?null:windows.at(-1);},async requestWindow(){
    const win=new EventTarget();win.closed=false;win.document=document.implementation.createHTMLDocument();
    win.close=()=>{win.closed=true;win.dispatchEvent(new Event('pagehide'));};windows.push(win);return win;
  }}});
}
function canvasObserver(){
  // Observe actual drawing commands per frame, not just the canvas element's attributes.
  window.qaFrames=[];
  const proto=CanvasRenderingContext2D.prototype,rect=proto.fillRect,text=proto.fillText;
  proto.fillRect=function(x,y,w,h){if(this.canvas.id==='pipCanvas'&&x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height){
    if(qaFrames.length>160)qaFrames.shift();qaFrames.push([]);
  }return rect.apply(this,arguments);};
  proto.fillText=function(s){if(this.canvas.id==='pipCanvas'&&qaFrames.length)qaFrames.at(-1).push(s);return text.apply(this,arguments);};
}
function videoShim(){
  window.qaActiveVideo=null;
  Object.defineProperty(document,'pictureInPictureEnabled',{value:true});
  Object.defineProperty(document,'pictureInPictureElement',{get:()=>window.qaActiveVideo});
  HTMLMediaElement.prototype.play=async()=>{};
  HTMLVideoElement.prototype.requestPictureInPicture=async function(){window.qaActiveVideo=this;return {};};
  document.exitPictureInPicture=async()=>{const v=window.qaActiveVideo;window.qaActiveVideo=null;v.dispatchEvent(new Event('leavepictureinpicture'));};
}
function privacyInit(kind,native){
  // Playwright init scripts cannot capture Node scope. Serialize only these local test fixtures.
  const code=['('+notificationSpy+')();'];
  if(kind==='video')code.push("Object.defineProperty(window,'documentPictureInPicture',{value:undefined});",'('+canvasObserver+')();');
  if(!native)code.push('('+(kind==='video'?videoShim:documentShim)+')();');
  return code.join('\n');
}
async function openPip(p,kind){
  await p.locator('#pipButton').click();await p.waitForFunction(k=>k==='document'?!!documentPictureInPicture.window?.document.querySelector('#pTime'):!!document.pictureInPictureElement,kind);
}
async function surface(p,kind){
  return p.evaluate(k=>k==='document'?documentPictureInPicture.window.document.body.textContent:window.qaFrames.at(-1).join(' '),kind);
}
async function privacy(p,kind){
  const task=p.locator('#intentionInput'),PIP=p.locator('#pipButton'), saved=()=>readState(p);
  // Create all privacy-case state through the UI. No storage fixture runs here.
  await scopedOptionDefaults(p);
  await p.locator('#notifyToggle').focus();await p.keyboard.press('Space');
  assert.equal((await saved()).settings.notify,true);
  await task.fill(PRIVATE);
  await openPip(p,kind);
  assert.ok((await surface(p,kind)).includes(PRIVATE),'opt-out keeps the existing mini timer task');
  await settings(p,{hideTaskToggle:true},false);
  assert.ok((await surface(p,kind)).includes(PRIVATE),'Cancel leaves open mini timer unchanged');
  await settings(p,{hideTaskToggle:true,focusMinutesInput:0});
  assert.equal(await p.locator('#settingsDialog').isVisible(),true,'invalid draft does not commit privacy');
  assert.ok((await surface(p,kind)).includes(PRIVATE));
  await p.locator('#focusMinutesInput').fill('25');await p.locator('#settingsSave').click();
  assert.equal((await saved()).settings.hideTask,true);
  const brand=await p.locator('#brandName').innerText();
  assert.ok(!(await surface(p,kind)).includes(PRIVATE),'already-open surface redacted');
  assert.ok((await surface(p,kind)).includes(brand),'neutral localized app name');
  if(kind==='video')await p.evaluate(()=>window.qaFrames.length=0);
  await task.fill(EDITED);
  await p.locator('#languageButton').click();
  assert.equal(await task.inputValue(),EDITED,'main window retains task');
  const localized=await p.locator('#brandName').innerText();assert.ok((await surface(p,kind)).includes(localized));
  if(kind==='video')assert.ok(!(await p.evaluate(()=>JSON.stringify(window.qaFrames))).includes(EDITED),'no hidden text in subsequent canvas frames');
  await PIP.click();await openPip(p,kind);
  assert.ok(!(await surface(p,kind)).includes(EDITED),'reopening keeps the setting');
  await PIP.click();
  const before=await saved();assert.equal(before.timer.intention,EDITED);
  assert.equal(before.settings.hideTask,true);assert.equal(before.lang,await p.locator('html').getAttribute('lang'));
  await p.reload();await task.waitFor();
  assert.equal(await task.inputValue(),EDITED,'saved visible task restored before opening mini timer');
  assert.equal(await p.locator('html').getAttribute('lang'),before.lang);
  assert.deepEqual(await saved(),before,'reload preserves stored task, privacy, language and timer');
  await openPip(p,kind);
  assert.ok(!(await surface(p,kind)).includes(EDITED),'redacted after reload');
  await go(p);await advance(p,MIN*26);await finish(p);
  const notices=await p.evaluate(()=>window.qaNotices);
  assert.ok(notices.length>=2,'Flow and focus-ended notices tested');
  for(const {title,body} of notices){assert.ok(title&&body,'generic nonempty notification');assert.ok(![title,body].join(' ').includes(EDITED));}
  assert.ok((await p.locator('#historyList').innerText()).includes(EDITED));
  assert.ok((await download(p,'#exportCsvButton')).includes(EDITED));
  const json=JSON.parse(await download(p,'#exportButton'));assert.equal(json.data.history[0].intention,EDITED);
  // Turn off while the mini timer is open. The next focus again shows its task.
  await finish(p);await task.fill(PRIVATE);await settings(p,{hideTaskToggle:false});
  assert.ok((await surface(p,kind)).includes(PRIVATE));
  await go(p);await advance(p,MIN*27);await finish(p);
  assert.equal((await p.evaluate(()=>window.qaNotices.at(-1))).body,PRIVATE);
  await PIP.click();
}
async function ratio(p){
  const saved=()=>readState(p);
  await scopedOptionDefaults(p);await settings(p,{scaleFlowBreakToggle:true},false);
  await settings(p,{scaleFlowBreakToggle:true,autoBreakToggle:true});
  await go(p);await advance(p,20*MIN);await go(p);
  await advance(p,100*MIN);await p.reload();await p.locator('#timerTime').waitFor();
  assert.equal((await saved()).timer.remainingMs,5*MIN,'paused time excluded');
  await go(p);
  await advance(p,112*MIN);
  assert.equal((await saved()).timer.flowOvertime,true);
  await add(p); // bank 7 min overtime, then spend the +5 minutes before entering Flow again.
  await settings(p,{focusMinutesInput:40,shortMinutesInput:3});
  await p.clock.setFixedTime(T+130*MIN);await p.reload();await p.locator('#timerTime').waitFor();
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).timer.flowOvertime,KEY);
  await finish(p);let s=await saved();assert.equal(s.history[0].durationMs,50*MIN);assert.equal(s.history[0].overtimeMs,20*MIN);assert.equal(s.history[0].plannedMs,30*MIN);
  assert.equal(s.timer.mode,'short');assert.equal(s.timer.running,true);assert.equal(s.timer.plannedMs,10*MIN,'50 × original 5/25, not edited 3/40 or actual +5 planning length');
  await p.reload();await p.locator('#timerTime').waitFor();assert.equal((await saved()).timer.plannedMs,10*MIN);
  await add(p);assert.equal((await saved()).timer.plannedMs,15*MIN);await p.locator('#resetTimerButton').click();await p.locator('#confirmOk').click();
  s=await saved();assert.equal(s.timer.plannedMs,10*MIN);assert.equal(s.timer.running,false);
  await settings(p,{scaleFlowBreakToggle:false});assert.equal((await saved()).timer.remainingMs,10*MIN,'setting cannot retroactively modify assigned break');
  await finish(p);s=await saved();assert.equal(s.timer.plannedMs,40*MIN);assert.equal(s.timer.mode,'focus');assert.equal(s.history.length,2);
}
async function boundary(p,{opt=true,minutes,expected,mode='short',extra=false,clock=0}){
  if(opt)await settings(p,{scaleFlowBreakToggle:true});
  if(extra)await add(p);
  await go(p);await advance(p,minutes*MIN+clock);
  await finish(p);const s=await readState(p);assert.equal(s.timer.mode,mode);
  assert.equal(s.timer.plannedMs,expected*MIN);assert.equal(s.history[0].durationMs,minutes*MIN+clock,'break assignment never rewrites saved focus duration');
}
async function sessionOnly(p){
  const key=KEY;
  await p.evaluate(k=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(key,...rest){if(key===k)throw new DOMException('Full','QuotaExceededError');return orig.call(this,key,...rest);};},key);
  await p.locator('#intentionInput').fill(PRIVATE);await openPip(p,'document');
  await settings(p,{hideTaskToggle:true,scaleFlowBreakToggle:true});
  assert.ok(!(await surface(p,'document')).includes(PRIVATE),'privacy still applied when persistence fails');
  await go(p);await advance(p,50*MIN);await finish(p);
  assert.equal(await p.locator('#timerTime').innerText(),'10:00','scaled break available for session');
  await p.reload();await p.locator('#timerTime').waitFor();await scopedOptionDefaults(p);
}
// Synthetic fixture captured through the shipped v1.0.5 UI (4f52808) after entering
// Flow, pausing, and recording an earlier session with a saved duration preset.
const legacy=require('../tests/fixtures/v1.0.5-paused-flow.json');
async function legacyRestore(p){
  await advance(p,44*MIN);await scopedOptionDefaults(p);
  await settings(p,{hideTaskToggle:true,scaleFlowBreakToggle:true,focusMinutesInput:60,shortMinutesInput:3});
  let s=await readState(p);for(const [k,v] of Object.entries(legacy.timer))assert.deepEqual(s.timer[k],v,k);
  assert.deepEqual(s.presets,legacy.presets);assert.deepEqual(s.history,legacy.history);
  await finish(p);s=await readState(p);assert.equal(s.history[0].durationMs,35*MIN);assert.equal(s.history[0].overtimeMs,5*MIN);
  assert.deepEqual(s.history[1],legacy.history[0]);assert.equal(s.timer.plannedMs,7*MIN,'legacy ratio is 6/30, not edited 3/60');
}
async function main(){
  await fs.mkdir(evidence,{recursive:true});
  const browser=await chromium.launch(process.env.POMODORO_CHROMIUM?{executablePath:process.env.POMODORO_CHROMIUM}:{});
  const [normal='dist/index.html',packed='dist/index.self-extract.html']=process.argv.slice(2);
  try{
    for(const [kind,file,lang,width] of [['document',normal,'ja',1360],['video',packed,'en',320]]){
      await scenario(browser,file,width,lang,'private-'+kind,p=>privacy(p,kind),null,privacyInit(kind,false));
      if(process.env.POMODORO_NATIVE_PIP==='1')await scenario(browser,file,1360,lang,'native-private-'+kind,p=>privacy(p,kind),null,privacyInit(kind,true));
    }
    for(const [file,lang,width] of [[normal,'en',320],[packed,'ja',1360]])await scenario(browser,file,width,lang,'ratio-lifecycle',ratio);
    for(const [name,opts,round] of [
      ['fixed-default',{opt:false,minutes:50,expected:5},1],['no-flow-earned',{minutes:29,extra:true,expected:5},1],
      ['round-half-up',{minutes:27.5,expected:6},2],['cap-short',{minutes:450,expected:60},3],
      ['long-break',{minutes:450,expected:15,mode:'long'},4],
    ]){
      const seed=structuredClone(fixture);seed.timer.round=round;
      await scenario(browser,normal,1360,'en',name,p=>boundary(p,opts),seed);
    }
    await scenario(browser,normal,1360,'en','legacy-v105-flow',legacyRestore,legacy,null,LEGACY);
    await scenario(browser,packed,320,'ja','unwritable-options',sessionOnly,fixture,privacyInit('document',false));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
