const {test} = require('node:test');
const assert = require('node:assert/strict');
const {makeApp} = require('./app-harness.cjs');
const M=60000;
const denied=()=>Promise.reject(Object.assign(new Error('Document PiP denied'),{name:'NotAllowedError'}));

test('adding five minutes immediately after a focus deadline does not announce canceled Flow and retains accrued overtime and ratio',()=>{
  const a=makeApp({notificationsGranted:true});
  a.api.state.settings={...a.api.state.settings,focus:5,short:2,sound:true,notify:true,scaleFlowBreak:true};
  // Settings edits must update the untouched timer's actual duration as well.
  a.api.state.timer.plannedMs=a.api.state.timer.remainingMs=5*M;
  a.click('mainToggleButton');a.advance(5*M+23000);a.click('addFiveButton');
  const t=a.api.state.timer;
  assert.equal(a.audio.starts,0);assert.equal(a.notifications.length,0);
  assert.equal(t.running,true);assert.equal(t.flowOvertime,false);
  assert.equal(t.flowElapsedMs,23000);assert.equal(t.remainingMs,5*M);
  assert.equal(a.api.currentElapsed(),5*M+23000);
  a.advance(4*M);a.click('finishButton');
  assert.equal(a.audio.starts,2);assert.equal(a.notifications.length,1);
  assert.equal(a.api.state.history[0].overtimeMs,23000);
  assert.equal(a.api.state.history[0].durationMs,9*M+23000);
  assert.equal(a.api.state.timer.plannedMs,4*M);
});

test('adding time after non-Flow focus expiry completes that phase once, not an obsolete countdown',()=>{
  const a=makeApp({notificationsGranted:true});a.api.state.settings.flow=false;a.api.state.settings.notify=true;
  a.click('mainToggleButton');a.advance(26*M);a.click('addFiveButton');
  assert.equal(a.api.state.history.length,1);assert.equal(a.notifications.length,1);
  assert.equal(a.api.state.timer.mode,'short');assert.equal(a.api.state.timer.plannedMs,5*M);
});

test('round dots retain their DOM identity during ordinary ticks and update on round/mode/language',()=>{
  const a=makeApp({locale:'ja'}),dots=a.el('rounds').children.slice();
  a.click('mainToggleButton');a.advance(1000);a.tick();a.tick();
  for(let i=0;i<4;i++)assert.equal(a.el('rounds').children[i],dots[i]);
  assert.match(a.el('rounds').attributes['aria-label'],/ラウンド 1/);
  a.click('languageButton');assert.match(a.el('rounds').attributes['aria-label'],/Round 1/);
  const updated=a.el('rounds').children.slice();
  a.tick();assert.equal(a.el('rounds').children[0],updated[0]);
  a.click('finishButton');assert.notEqual(a.el('rounds').children[0],updated[0]);a.click('finishButton');
  assert.match(a.el('rounds').attributes['aria-label'],/Round 2/);
});

test('history reuse updates newly rendered rows and locale without rewriting titles each tick',()=>{
  const saved=makeApp().persisted(),endedAt=Date.parse('2026-10-04T11:45:00Z');
  saved.history=[{id:'prior',endedAt,durationMs:20*1000,intention:'Prior task'}];
  const a=makeApp({saved,locale:'en'}),reuse=()=>a.el('historyList').querySelectorAll('.history-reuse')[0];
  let button=reuse(),n=button.titleWrites;
  assert.equal(button.disabled,false);a.tick();a.tick();assert.equal(button.titleWrites,n);
  a.click('mainToggleButton');assert.equal(button.disabled,true);assert(button.titleWrites>n);
  a.click('languageButton');button=reuse();assert.equal(button.disabled,true);assert.match(button.title,/リセット/);
  a.input('historySearchInput','Prior');button=reuse();assert.equal(button.disabled,true);assert.match(button.title,/リセット/);
  a.windowEvents.pagehide();assert.equal(a.api.state.timer.running,true);
  a.windowEvents.pageshow({persisted:true});button=reuse();assert.equal(button.disabled,true);
});

test('Today seconds switch to minutes at one minute total, including subsecond positive entries',()=>{
  for(const locale of ['ja','en']){
    const a=makeApp({locale}),suffix=locale==='ja'?'秒':' sec';
    assert.equal(a.el('todayMinutes').textContent,'0');assert.equal(a.el('todayMinutesLabel').textContent,locale==='ja'?'集中した分':'focus min');
    a.click('mainToggleButton');a.advance(100);a.click('finishButton');
    assert.equal(a.el('todayMinutes').textContent,'1'+suffix);
    a.click('finishButton');a.click('mainToggleButton');a.advance(59900);a.click('finishButton');
    assert.equal(a.el('todayMinutes').textContent,'1');assert.equal(a.el('todayMinutesLabel').textContent,locale==='ja'?'集中した分':'focus min');
  }
});

test('an in-memory distraction remains undoable after a failed storage write; stale timer Undo cannot change a new timer',async()=>{
  const a=makeApp();a.click('mainToggleButton');a.setStorageFailure(true);a.click('distractionButton');
  assert.equal(a.api.state.timer.distractions,1);assert.equal(a.el('toastAction').hidden,false);
  a.click('toastAction');assert.equal(a.api.state.timer.distractions,0);
  assert.match(a.el('toastMessage').textContent,/Could not save/);
  a.setStorageFailure(false);a.click('distractionButton');
  const pending=a.click('resetTimerButton');a.click('confirmOk');await pending;
  const next=a.api.state.timer;a.click('toastAction');assert.equal(a.api.state.timer,next);assert.equal(next.distractions,0);
});

test('Document PiP request rejection attempts supported Video PiP, reports actual view-only support, closes stream',async()=>{
  const a=makeApp({documentPipRequest:denied,videoPip:true});
  await a.click('pipButton');assert.equal(a.pip.documentRequests,1);assert.equal(a.pip.videoRequests,1);
  assert.equal(a.api.pipKind,'video');assert.equal(a.document.pictureInPictureElement,a.el('pipVideo'));
  assert.match(a.el('pipSupportText').textContent,/view-only/);assert.match(a.el('toastMessage').textContent,/Display-only/);
  await a.click('pipButton');assert.equal(a.pip.streams[0].track.stopped,true);assert.equal(a.el('pipVideo').srcObject,null);
  assert.equal(a.document.pictureInPictureElement,null);
});

test('lack of Video PiP or a rejected Video PiP request reports failure without leaked streams',async()=>{
  for(const videoPip of [false,true]){
    const a=makeApp({documentPipRequest:denied,videoPip,videoPipRequest:denied});await a.click('pipButton');
    assert.equal(a.api.pipKind,'');assert.equal(a.pip.videoRequests,videoPip?1:0);
    assert.match(a.el('toastMessage').textContent,/Could not open/);
    assert.equal(a.el('pipButton').attributes['aria-busy'],'false');
    if(videoPip){assert.equal(a.el('pipVideo').srcObject,null);assert.equal(a.pip.streams[0].track.stopped,true);}
  }
});

test('a canceled Document PiP request does not open a different window',async()=>{
  const a=makeApp({documentPipRequest:()=>Promise.reject(Object.assign(new Error('canceled'),{name:'AbortError'})),videoPip:true});
  await a.click('pipButton');assert.equal(a.pip.videoRequests,0);assert.equal(a.api.pipKind,'');
});

test('pending Document PiP rejection after pagehide does not attempt fallback',async()=>{
  let reject;
  const a=makeApp({documentPipRequest:()=>new Promise((_,r)=>{reject=r;}),videoPip:true});
  const p=a.click('pipButton');a.windowEvents.pagehide();reject(new Error('late rejection'));await p;
  assert.equal(a.pip.videoRequests,0);assert.equal(a.api.pipKind,'');
  assert.equal(a.pip.streams.length,0);
});

test('pending Video PiP completion after pagehide releases late native window as well as original stream',async()=>{
  let resolve;
  const a=makeApp({documentPip:false,videoPip:true,videoPipRequest:()=>new Promise(r=>{resolve=r;})});
  const p=a.click('pipButton');await new Promise(setImmediate);assert.equal(a.pip.videoRequests,1);
  a.windowEvents.pagehide();assert.equal(a.pip.streams[0].track.stopped,true);
  resolve();await p;
  assert.equal(a.document.pictureInPictureElement,null);assert.equal(a.el('pipVideo').srcObject,null);
  assert.equal(a.api.pipKind,'');
});

test('successful Document PiP closes normally without trying Video PiP',async()=>{
  const a=makeApp({videoPip:true});
  await a.click('pipButton');assert.equal(a.pip.documentRequests,1);assert.equal(a.pip.videoRequests,0);assert.equal(a.api.pipKind,'document');
  await a.click('pipButton');assert.equal(a.pipWindow.closed,true);assert.equal(a.api.pipKind,'');assert.equal(a.pip.videoRequests,0);
});

test('a late successful Document PiP request closes its obsolete window after pagehide',async()=>{
  let resolve;
  const a=makeApp({documentPipRequest:()=>new Promise(r=>{resolve=r;}),videoPip:true});
  const p=a.click('pipButton');a.windowEvents.pagehide();resolve();await p;
  assert.equal(a.pipWindow.closed,true);assert.equal(a.api.pipKind,'');assert.equal(a.pip.videoRequests,0);
});

test('an obsolete Video PiP resolution must not release a successor stream after restored page ownership',async()=>{
  const resolve=[];
  const a=makeApp({documentPip:false,videoPip:true,videoPipRequest:()=>new Promise(r=>resolve.push(r))});
  const obsolete=a.click('pipButton');await new Promise(setImmediate);
  a.windowEvents.pagehide();a.windowEvents.pageshow({persisted:true});
  const successor=a.click('pipButton');await new Promise(setImmediate);
  assert.equal(resolve.length,2);
  resolve[1]();await successor;
  const active=a.el('pipVideo').srcObject;assert.equal(active,a.pip.streams[1].stream);
  resolve[0]();await obsolete;
  assert.equal(a.api.pipKind,'video');assert.equal(a.el('pipVideo').srcObject,active);
  assert.equal(a.document.pictureInPictureElement,a.el('pipVideo'));
  assert.equal(a.pip.streams[0].track.stopped,true);assert.equal(a.pip.streams[1].track.stopped,false);
  await a.click('pipButton');assert.equal(a.pip.streams[1].track.stopped,true);
});
