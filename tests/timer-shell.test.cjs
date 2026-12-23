'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { makeApp }=require('./app-harness.cjs');

test('an immediate pause reads as paused and resumes, including in the mini timer and after reload',async()=>{
  const a=makeApp();await a.api.openDocumentPip();a.click('mainToggleButton');a.advance(100);a.click('mainToggleButton');
  for(const id of ['mobileToggleButton','mainToggleText'])assert.equal(a.el(id).textContent,'Resume');
  assert.equal(a.el('timerStatus').textContent,'Paused');assert.equal(a.pipEl('pToggle').textContent,'Resume');
  assert.equal(a.reload().el('mainToggleText').textContent,'Resume');
});
test('an old reset confirmation cannot stop the next automatic break',async()=>{
  const a=makeApp();Object.assign(a.api.state.settings,{flow:false,autoBreak:true});
  a.click('mainToggleButton');const confirmation=a.click('resetTimerButton');a.advance(25*60000);a.tick();
  assert.equal(a.api.state.timer.mode,'short');assert.equal(a.api.state.timer.running,true);
  a.click('confirmOk');await confirmation;assert.equal(a.api.state.timer.mode,'short');assert.equal(a.api.state.timer.running,true);
});
test('invalid stored fields are isolated from valid language, settings and history',()=>{
  const a=makeApp({saved:{lang:'ja',settings:{focus:45,short:0,long:999,autoFocus:'yes',sound:false},
    timer:{intention:null,round:1.6,remainingMs:'bad',flowElapsedMs:[],running:'yes',mode:'mystery',distractions:-2},
    history:[{id:'valid',startedAt:1700000000000,endedAt:1700000001000,durationMs:1000,intention:'prior'}]}});
  const {timer,settings,history}=a.api.state;
  assert.equal(a.document.documentElement.lang,'ja');assert.equal(settings.focus,45);assert.equal(settings.short,5);assert.equal(settings.long,15);
  assert.equal(settings.autoFocus,false);assert.equal(timer.remainingMs,45*60000);assert.equal(timer.mode,'focus');
  assert.equal(timer.running,false);assert.equal(timer.intention,'');assert.equal(timer.round,1);assert.equal(timer.distractions,0);assert.equal(history[0].intention,'prior');
  a.click('mainToggleButton');a.advance(1000);a.click('finishButton');assert.equal(a.api.state.history.length,2);
});
test('Help app information remains bilingual with a single UTC build value and a version without a v prefix',()=>{
  const a=makeApp({locale:'ja'});
  assert.equal(a.el('aboutLabel').textContent,'アプリ情報');const b=a.el('builtAt');
  const ver=a.el('buildVersion').textContent;assert.match(ver,/^\d+\.\d+\.\d+$/);assert.equal(a.el('footerVersion').textContent,'v'+ver);
  assert.equal(b.textContent,b.attributes.datetime.slice(0,16).replace('T',' ')+' UTC');
  a.click('languageButton');assert.equal(a.el('aboutLabel').textContent,'App information');assert.equal(a.el('versionLabel').textContent,'Version');
  assert.equal(a.el('buildVersion').textContent,ver);
});
test('English today and filtered history distinguish zero, one, and more than one',()=>{
  const a=makeApp();
  assert.equal(a.el('historyCount').textContent,'0 sessions');
  for(const [i,name] of ['first','next'].entries()){
    a.input('intentionInput',name);a.click('mainToggleButton');a.advance(2000);
    a.click('distractionButton');a.click('finishButton');a.click('finishButton');
    assert.equal(a.el('todaySessionsLabel').textContent,i?'sessions done':'session done');
    assert.equal(a.el('todayDistractionsLabel').textContent,i?'distractions':'distraction');
    assert.equal(a.el('historyCount').textContent,i?'2 sessions':'1 session');
  }
  a.input('historySearchInput','first');assert.equal(a.el('historyCount').textContent,'1 session');assert.match(a.el('historyList').textContent,/1 distraction(?!s)/);
  a.click('languageButton');assert.equal(a.el('historyCount').textContent,'1件');
});
