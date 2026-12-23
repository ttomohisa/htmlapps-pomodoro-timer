'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {makeApp}=require('./app-harness.cjs');
const M=60000;
function saveOptions(a,{hide,scale,auto,focus,short,long}={}){
  a.click('settingsButton');
  for(const [id,value] of [['hideTaskToggle',hide],['scaleFlowBreakToggle',scale],['autoBreakToggle',auto]]){
    if(value!==undefined)a.el(id).checked=value;
  }
  for(const [id,value] of [['focusMinutesInput',focus],['shortMinutesInput',short],['longMinutesInput',long]]){
    if(value!==undefined)a.el(id).value=value;
  }
  a.click('settingsSave');
}
function timeRun(a,ms){a.click('mainToggleButton');a.advance(ms);a.click('finishButton');}
function expectedBreak(a,minutes,mode='short'){const t=a.api.state.timer;assert.equal(t.mode,mode);assert.equal(t.plannedMs,minutes*M);}
function workState(a){return JSON.parse(JSON.stringify(a.api.state.timer));}
function lastVideoTask(a){return a.canvasCalls.filter(x=>x.y===218).at(-1)?.text;}

test('both choices default off; editing and cancelling a settings draft has no side effects',()=>{
  const a=makeApp();const prior=workState(a);a.click('settingsButton');
  for(const id of ['hideTaskToggle','scaleFlowBreakToggle']){assert.equal(a.el(id).checked,false);a.el(id).checked=true;}
  a.click('settingsCancel');assert.equal(a.api.state.settings.hideTask,false);assert.equal(a.api.state.settings.scaleFlowBreak,false);
  a.click('settingsButton');assert.equal(a.el('hideTaskToggle').checked,false);assert.equal(a.el('scaleFlowBreakToggle').checked,false);
  a.el('hideTaskToggle').checked=true;a.el('focusMinutesInput').value=0;a.click('settingsSave');assert.ok(a.el('settingsDialog').open);assert.equal(a.api.state.settings.hideTask,false);
  assert.deepEqual(workState(a),prior);
});

test('privacy changes both mini views live, follows language, and leaves the editor, history and exports untouched',async()=>{
  const a=makeApp({locale:'en',notificationsGranted:true});const secret='Draft: July budget';
  a.input('intentionInput',secret);a.api.state.settings.notify=true;
  await a.api.openDocumentPip();a.api.drawVideoPip();assert.equal(a.pipEl('pTask').textContent,secret);assert.equal(lastVideoTask(a),secret);
  saveOptions(a,{hide:true});
  assert.equal(a.pipEl('pTask').textContent,'Pomodoro Timer');assert.equal(lastVideoTask(a),'Pomodoro Timer');
  // Pending video mode is not yet registered as PiP, but a capture stream may already exist.
  a.el('pipVideo').srcObject={};a.click('languageButton');
  assert.equal(a.pipEl('pTask').textContent,'ポモドーロタイマー');assert.equal(lastVideoTask(a),'ポモドーロタイマー');
  saveOptions(a,{hide:false});assert.equal(a.pipEl('pTask').textContent,secret);assert.equal(lastVideoTask(a),secret);
  saveOptions(a,{hide:true});assert.equal(a.el('intentionInput').value,secret);
  const b=a.reload();await b.api.openDocumentPip();b.api.drawVideoPip();
  assert.equal(b.pipEl('pTask').textContent,'ポモドーロタイマー');assert.equal(lastVideoTask(b),'ポモドーロタイマー');assert.equal(b.el('intentionInput').value,secret);
  b.click('exportButton');assert.equal(JSON.parse(await b.downloads.at(-1).blob.text()).data.timer.intention,secret);
  timeRun(b,M);assert.equal(b.notifications.length,1);assert.ok(!JSON.stringify(b.notifications).includes(secret));
  assert.equal(b.notifications[0].body,'集中時間が終わりました。');assert.equal(b.api.state.history[0].intention,secret);assert.ok(b.el('historyList').textContent.includes(secret));
  b.click('exportCsvButton');assert.ok((await b.downloads.at(-1).blob.text()).includes(secret));
});

test('normal notifications retain the task by default; switching privacy never rewrites past notifications',()=>{
  const a=makeApp({notificationsGranted:true});a.api.state.settings.notify=true;
  a.input('intentionInput','earlier');timeRun(a,M);assert.equal(a.notifications.at(-1).body,'earlier');
  a.click('finishButton');saveOptions(a,{hide:true});a.input('intentionInput','later');timeRun(a,M);
  assert.equal(a.notifications[0].body,'earlier');assert.equal(a.notifications.at(-1).body,'Focus time finished.');
  assert.equal(a.api.state.history[0].intention,'later');
});

test('a failed write still protects current PiP and warns that the decision is session-only',async()=>{
  const a=makeApp();a.input('intentionInput','private');await a.api.openDocumentPip();
  a.setStorageFailure(true);saveOptions(a,{hide:true,scale:true});
  assert.equal(a.pipEl('pTask').textContent,'Pomodoro Timer');assert.equal(a.persisted().settings.hideTask,false);
  assert.match(a.el('toastMessage').textContent,/session only/);
  a.setStorageFailure(false);saveOptions(a);assert.equal(a.persisted().settings.hideTask,true);
});

test('50 minutes of actual focus at 25:5 gives only the next short break 10 min; opt out stays at 5',()=>{
  for(const enable of [false,true]){
    const a=makeApp();saveOptions(a,{scale:enable});timeRun(a,50*M);expectedBreak(a,enable?10:5);
    assert.equal(a.api.state.history[0].durationMs,50*M);assert.equal(a.api.state.history[0].overtimeMs,25*M);
    assert.equal(a.api.state.history[0].plannedMs,25*M);assert.equal(a.api.state.settings.short,5);
    assert.equal(a.api.state.timer.running,false);
    a.click('finishButton');timeRun(a,5*M);expectedBreak(a,5);
  }
});
test('no positive Flow, an untouched timer, or simply pressing +5 cannot earn extra break minutes',()=>{
  for(const [extra,ms] of [[false,25*M],[true,29*M]]){
    const a=makeApp();saveOptions(a,{scale:true});a.click('finishButton');assert.equal(a.api.state.history.length,0);
    if(extra)a.click('addFiveButton');timeRun(a,ms);expectedBreak(a,5);assert.equal(a.api.state.history[0].overtimeMs,0);assert.equal(a.api.state.timer.assignedBreak,undefined);
  }
  const a=makeApp();a.api.state.settings.flow=false;saveOptions(a,{scale:true});a.click('mainToggleButton');a.advance(60*M);a.tick();
  expectedBreak(a,5);assert.equal(a.api.state.history[0].durationMs,25*M);
});
test('nearest whole minute rounding, configured short-break floor and 60 min ceiling',()=>{
  for(const [elapsed,short,expected] of [[27*M+29999,5,5],[27.5*M,5,6],[50*M,12,12],[400*M,5,60]]){
    const a=makeApp();saveOptions(a,{scale:true});a.click('mainToggleButton');
    if(short!==5)saveOptions(a,{short});
    a.advance(elapsed);a.click('finishButton');expectedBreak(a,expected);
  }
});
test('multiple Flow periods and +5 count elapsed time exactly once; pausing, reloading and large clock jumps while paused add nothing',()=>{
  let a=makeApp();saveOptions(a,{scale:true,auto:true});a.click('mainToggleButton');
  a.advance(30*M);a.tick();a.click('mainToggleButton');a.advance(300*M);a=a.reload();
  assert.equal(a.api.currentElapsed(),30*M);
  a.click('addFiveButton');assert.equal(a.api.currentElapsed(),30*M);
  a.click('mainToggleButton');a.advance(10*M);a.tick();assert.equal(a.api.currentElapsed(),40*M);
  a.click('addFiveButton');assert.equal(a.api.currentElapsed(),40*M);
  a.advance(2*M);a.click('mainToggleButton');a.advance(80*M);
  a.click('finishButton');expectedBreak(a,8);assert.equal(a.api.state.timer.running,true);
  assert.equal(a.api.state.history[0].durationMs,42*M);assert.equal(a.api.state.history[0].overtimeMs,10*M);
});
test('before-start +5 and changes while running never change the captured ratio, including after reload',()=>{
  let a=makeApp();a.click('addFiveButton');saveOptions(a,{scale:true});a.click('mainToggleButton');
  a.advance(15*M);saveOptions(a,{focus:60,short:7});a=a.reload();a.advance(35*M);a.click('finishButton');
  expectedBreak(a,10);assert.equal(a.api.state.history[0].plannedMs,30*M);
  a.click('finishButton');timeRun(a,120*M);expectedBreak(a,14);
});
test('disabling the option before completion uses the normal short break; enabling mid-focus uses the captured ratio',()=>{
  for(const [initial,last,minutes] of [[true,false,5],[false,true,10]]){
    const a=makeApp();saveOptions(a,{scale:initial});a.click('mainToggleButton');a.advance(26*M);a.tick();
    const before=workState(a);saveOptions(a,{scale:last});assert.deepEqual(workState(a),before);
    a.advance(24*M);a.click('finishButton');expectedBreak(a,minutes);
  }
});
test('the fourth focus always uses the configured long break, including with an automatic start',()=>{
  const a=makeApp();saveOptions(a,{scale:true,long:17,auto:true});
  for(let round=1;round<=4;round++){
    timeRun(a,50*M);expectedBreak(a,round===4?17:10,round===4?'long':'short');assert.ok(a.api.state.timer.running);
    a.click('finishButton');
  }
  assert.equal(a.api.state.timer.round,1);assert.equal(a.api.state.timer.mode,'focus');
});
test('a scaled break survives reload, edits, +5 and reset; subsequent short breaks are independent',async()=>{
  let a=makeApp();saveOptions(a,{scale:true});timeRun(a,50*M);expectedBreak(a,10);
  a.click('addFiveButton');a=a.reload();expectedBreak(a,15);saveOptions(a,{short:3});expectedBreak(a,15);
  await a.click('resetTimerButton');expectedBreak(a,10);assert.equal(a.api.state.timer.running,false);
  a.click('finishButton');timeRun(a,M);expectedBreak(a,3);
});
test('legacy active sessions restore without migrating history; invalid ratio/assigned break metadata is ignored',()=>{
  const base=makeApp();base.click('mainToggleButton');base.advance(40*M);base.tick();const legacy=base.persisted();
  delete legacy.settings.scaleFlowBreak;delete legacy.settings.hideTask;delete legacy.timer.breakRatio;
  const now=legacy.timer.startedAt+50*M;
  for(const badRatio of [undefined,{},null,'25:5',{focus:0,short:500}]){
    const seed=structuredClone(legacy);seed.timer.breakRatio=badRatio;
    const a=makeApp({time:now,saved:seed});assert.equal(a.api.state.settings.hideTask,false);assert.equal(a.api.state.settings.scaleFlowBreak,false);
    saveOptions(a,{scale:true});a.click('finishButton');expectedBreak(a,10);
  }
  const broken=structuredClone(legacy);broken.settings.hideTask='yes';broken.settings.scaleFlowBreak={};
  Object.assign(broken.timer,{mode:'short',running:false,startedAt:null,plannedMs:5*M,remainingMs:5*M,assignedBreak:61});
  const b=makeApp({time:now,saved:broken});assert.equal(b.api.state.timer.assignedBreak,undefined);assert.equal(b.api.state.settings.hideTask,false);assert.equal(b.api.state.settings.scaleFlowBreak,false);
});
