'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../src/index.template.html'),'utf8');
test('phone informational footer and equivalent local label',()=>{assert.ok(html.includes('@media (max-width: 620px) { body > footer { display: none; } }'));assert.ok(html.includes("local:'Fully local processing'"));});
test('Help ends with the shared expandable App information and offline MIT license',()=>{
 const h=html.match(/<dialog id="helpDialog"[^]*?<\/dialog>/)[0];
 assert.match(h,/<div id="helpContent"><\/div><details class="build-details" id="appInfo">/);
 assert.match(h,/<summary>[\s\S]*?id="aboutLabel"[\s\S]*?<\/summary>[\s\S]*?<dl class="about-list" id="aboutList">/);
 assert.match(h,/<pre class="license-text" id="appLicenseText">MIT License[\s\S]*?<\/pre>\s*<\/details>\s*<\/details><\/div><\/dialog>$/);
 for(const id of ['buildVersion','buildLicense','builtAt'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.ok(html.includes("$('helpContent').innerHTML=t.help"));
});
test("Help body flexes within the existing clipped dialog",()=>{for(const rule of ["#helpDialog[open]{display:flex;flex-direction:column}","#helpDialog .dialog-header{flex:none}","#helpDialog .dialog-body{min-height:0;flex:1 1 auto}"])assert.ok(html.includes(rule));});
