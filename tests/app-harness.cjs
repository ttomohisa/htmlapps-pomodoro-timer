const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Execute the shipped inline application with a deterministic clock and minimal DOM.
// Timer behavior, event handlers, persistence and CSV generation are production code.
function makeApp({time = '2026-10-04T12:00:00Z', saved, file = process.env.POMODORO_TEST_HTML || 'src/index.template.html', locale = 'en', storageFailure = false, notificationsGranted = false, documentPip = true, documentPipRequest, videoPip = false, videoPipRequest} = {}) {
  let clock = typeof time === 'number' ? time : Date.parse(time);
  let stored = saved ? JSON.stringify(saved) : null;
  const elements = new Map(), events = {}, windowEvents = {}, intervals = [], downloads = [], blobs = new Map();
  const audio={contexts:0,resumes:0,starts:0};
  class FakeAudioContext {constructor(){audio.contexts++;this.state='suspended';this.currentTime=0;this.destination={};}resume(){audio.resumes++;this.state='running';return Promise.resolve();}createOscillator(){return {frequency:{value:0},connect(){},start(){audio.starts++;},stop(){}};}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}}
  function element(tag = 'div') {
    let text = '', previousFocus, title = '', titleWrites = 0;
    return {tagName: tag.toUpperCase(), value: '', checked: false, hidden: false, disabled: false, open: false, children: [], attributes: {}, listeners: {}, className: '', style: {setProperty() {}}, classList: {add() {}, remove() {}, toggle() {}},
      get title() {return title;}, set title(value) {titleWrites++;title=String(value);}, get titleWrites() {return titleWrites;},
      get textContent() { return text + this.children.map(x => x.textContent || '').join(''); },
      set textContent(value) { text = String(value); this.children = []; },
      set innerHTML(value) { text = value; this.children = []; },
      setAttribute(key, value) { this.attributes[key] = String(value); },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      removeEventListener(type, fn) {if(this.listeners[type]===fn)delete this.listeners[type];},
      append(...children) { this.children.push(...children); }, appendChild(child) { this.children.push(child); },
      querySelector() { return element(); },
      querySelectorAll(selector) { return this.children.flatMap(child => [...(selector === 'button' ? child.tagName === 'BUTTON' ? [child] : [] : child.className.split(' ').includes(selector.slice(1)) ? [child] : []), ...child.querySelectorAll(selector)]); },
      click() { if (this.disabled) return; if (this.tagName === 'A') downloads.push({name: this.download, blob: blobs.get(this.href)}); return this.listeners.click?.({target: this}); },
      focus() { document.activeElement = this; }, remove() {},
      // Model the native dialog focus-restoration and unprevented Escape contract.
      // Actual browser geometry and native focus behavior need separate browser QA.
      showModal() { previousFocus = document.activeElement; this.open = true; },
      close() { if (!this.open) return; this.open = false; previousFocus?.focus(); this.listeners.close?.({target: this}); },
      cancel() { const event = {target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }}; this.listeners.cancel?.(event); if (!event.defaultPrevented) this.close(); }
    };
  }
  let raw = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
  const payload=raw.match(/<script id="payload" type="application\/octet-stream">([^<]+)<\/script>/);
  if(payload)raw=require('node:zlib').gunzipSync(Buffer.from(payload[1].trim(),'base64')).toString('utf8');
  for (const match of raw.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g)) {
    const node = element(match[1]);
    for (const attr of match[0].matchAll(/([\w-]+)="([^"]*)"/g)) node.setAttribute(attr[1], attr[2]);
    elements.set(match[2], node);
  }
  const el = id => elements.get(id) || null;
  const canvasCalls=[];
  const canvasContext={textAlign:"start",fillRect(){},fillText(text,x,y){canvasCalls.push({text,x,y,align:this.textAlign});}};
  el("pipCanvas").getContext=()=>canvasContext;
  const pipElements=new Map(['pMode','pRound','pTime','pTask','pToggle','pAdd','pFinish'].map(id=>[id,element()]));
  const pip={documentRequests:0,videoRequests:0,videoExits:0,streams:[]};
  const pipWindow={closed:false,document:{documentElement:{},head:element(),body:element(),getElementById(id){return pipElements.get(id);}},
    events:{},addEventListener(type,fn){this.events[type]=fn;},close(){if(this.closed)return;this.closed=true;this.events.pagehide?.();}};
  const documentPipAPI=documentPip?{documentPictureInPicture:{async requestWindow(){
    pip.documentRequests++;if(documentPipRequest)await documentPipRequest(pipWindow);
    return pipWindow;
  }}}:{};
  const document = {getElementById: el, createElement: element, documentElement: {}, body: element('body'), addEventListener(type, fn) { events[type] = fn; }};
  if(videoPip){
    const video=el('pipVideo');document.pictureInPictureEnabled=true;document.pictureInPictureElement=null;
    el('pipCanvas').captureStream=()=>{const track={stopped:false,stop(){this.stopped=true;}};const stream={getTracks(){return [track];}};pip.streams.push({stream,track});return stream;};
    video.play=async()=>{};video.pause=()=>{};
    video.requestPictureInPicture=async()=>{pip.videoRequests++;if(videoPipRequest)await videoPipRequest(video);document.pictureInPictureElement=video;video.listeners.enterpictureinpicture?.();};
    document.exitPictureInPicture=async()=>{pip.videoExits++;document.pictureInPictureElement=null;video.listeners.leavepictureinpicture?.();};
  }
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } }
  const notifications=[];
  class FakeNotification {static permission='granted';constructor(title,options){notifications.push({title,...options});}}
  const notificationAPI=notificationsGranted?{Notification:FakeNotification}:{};
  const context = vm.createContext({document,...notificationAPI, window: {...notificationAPI, AudioContext:FakeAudioContext,addEventListener(type,fn){windowEvents[type]=fn;},...documentPipAPI}, navigator: {language: locale, locks:{request(_key,_options,fn){return Promise.resolve(fn());}}}, AbortController, localStorage: {getItem() { return stored; }, setItem(key, value) { if (storageFailure) throw new Error("Synthetic storage failure"); stored = value; }}, Date: FakeDate, Intl, Blob, URL: {createObjectURL(blob) { const key = `blob:${blobs.size}`; blobs.set(key, blob); return key; }, revokeObjectURL() {}}, setTimeout() {return 1;}, clearTimeout() {}, setInterval(fn) { intervals.push(fn); return intervals.length; }, clearInterval() {}});
  const source = raw.match(/<script>\s*([\s\S]*?)<\/script>/)[1]
    .replace('__APP_CONFIG_JSON__', '{name:"Pomodoro Timer",version:"1.0.0"}')
    .replace('__BUILD_MANIFEST_JSON__', '{generatedAtUtc:"2026-10-04T00:00:00Z",dependencies:[]}')
    .replace('    init();', '    globalThis.testApi={get state(){return state},currentElapsed,currentFlowElapsed,saveState,finishCurrent,drawVideoPip,openDocumentPip,get pipKind(){return pipKind}};\n    init();');
  vm.runInContext(source, context);
  context.testApi.state.settings.sound = false;
  return {api: context.testApi, el, events, windowEvents, document, downloads, canvasCalls, audio, notifications,pip,pipWindow, pipEl:id=>pipElements.get(id), click(id) { if (!el(id)) throw Error(`Missing control: ${id}`); return el(id).click(); }, input(id, value) { el(id).value = value; el(id).listeners.input?.({target: el(id)}); }, advance(ms) {clock += ms;}, tick() {intervals[0]();}, reload() {context.testApi.saveState();return makeApp({time: clock, saved: JSON.parse(stored), file, locale, notificationsGranted});}, setStorageFailure(value) { storageFailure = value; }, persisted() {return JSON.parse(stored);}, key(key, extra = {}) {events.keydown({target: element(), key, code: key === ' ' ? 'Space' : `Key${key.toUpperCase()}`, preventDefault() {}, ...extra});}};
}
module.exports = {makeApp};
