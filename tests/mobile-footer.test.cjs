'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../src/index.template.html'),'utf8');
test('phone informational footer and equivalent local label',()=>{assert.ok(html.includes('@media (max-width: 620px) { body > footer { display: none; } }'));assert.ok(html.includes("local:'Fully local processing'"));});
test('Help ends with the shared expandable About this app and offline MIT license',()=>{
 const h=html.match(/<dialog id="helpDialog"[^]*?<\/dialog>/)[0];
 assert.match(h,/<div id="helpContent"><\/div><details data-bk-about class="build-details" id="appInfo">/);
 assert.match(h,/<summary>[\s\S]*?id="aboutLabel"[\s\S]*?<\/summary>[\s\S]*?<dl class="about-list" id="aboutList">/);
 const built=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
 const original=fs.readFileSync(path.join(__dirname,'../LICENSE'),'utf8').trim();
 const license=built.match(/<pre class="license-text" id="appLicenseText">([\s\S]*?)<\/pre>/)[1];
 assert.equal(license.replace(/\r/g,'').replaceAll('&quot;','"').replaceAll('&#39;',"'"), original.replace(/\r/g,''));
 assert.match(h,/<details data-bk-license[\s\S]*?data-bk-copy[\s\S]*?<\/details><\/div><\/dialog>$/);
 for(const id of ['buildVersion','buildLicense','builtAt'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.ok(html.includes("$('helpContent').innerHTML=t.help"));
});
test("Help body flexes within the existing clipped dialog",()=>{for(const rule of ["#helpDialog[open]{display:flex;flex-direction:column}","#helpDialog .dialog-header{flex:none}","#helpDialog .dialog-body{min-height:0;flex:1 1 auto}"])assert.ok(html.includes(rule));});
