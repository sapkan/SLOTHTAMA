const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const failures=[];
const project=process.env.PET_PROJECT || path.resolve(__dirname,'../../..');
app.setAppPath(project);
app.on('browser-window-created', (_event, win) => {
  win.webContents.on('console-message', event => { if(event.level==='error')failures.push(event.message); console.log('renderer:',event.message); });
});
const mockHome=fs.mkdtempSync(path.join(os.tmpdir(),'sloth-electron-qa-'));
app.setPath('userData',mockHome);
process.on('exit',()=>fs.rmSync(mockHome,{force:true,recursive:true}));
const saveFile=mockHome+"/sloth-save.json";
const initTime=Date.now()-5*3600000;
fs.writeFileSync(saveFile,JSON.stringify({version:1,updatedAt:initTime,stats:{energy:95,hunger:20,affection:0,coins:305}}));
require(project+"/save").openSave(saveFile,{now:initTime});
require(project+'/main.js');

async function until(check, ms=12500) {
  for (let end=Date.now()+ms;Date.now()<end;) {
    const result=await check();
    if(result) return result;
    await delay(45);
  }
  throw new Error('Timed out: '+check);
}
const upgraded=fs.existsSync(path.join(project,'recovery-ui.js'));
const started=performance.now();
app.whenReady().then(async()=>{
 const win=await until(()=>BrowserWindow.getAllWindows().find(w=>w.isVisible()));
 const run=code=>win.webContents.executeJavaScript(code);
 await until(()=>run('!!document.querySelector(".care-view canvas")'));
 console.log('startup_ms',Math.round(performance.now()-started));
 await run(`window.frameSamples=[];
  const canvas=document.querySelector("body > canvas");
  const original=CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect=function(...args) {
    if(this.canvas===canvas && frameSamples.length<180) frameSamples.push(performance.now());
    return original.apply(this,args);
  }; void 0;`);
 await delay(4200);
 const samples=await run('frameSamples');
 const gaps=samples.slice(1).map((t,i)=>t-samples[i]).filter(t=>t>4).sort((a,b)=>a-b);
 console.log('frames',gaps.length+1,'fps',1000/gaps[Math.floor(gaps.length/2)],'p95_ms',gaps[Math.floor(gaps.length*.95)]);
 if(upgraded) {
   await run('document.querySelector("#pet-launcher").click()');
   await until(()=>run('document.querySelector("#pet-panel").classList.contains("open")'));
   await run('document.querySelector("#dna-tab").click(); document.querySelector(".recovery-code").open=true');
   await until(()=>run('document.querySelector(".recovery-code code").textContent.length>20'));
   const before=await run('petHost.getData().then(d=>d.save.dna)');
   await run(`const form=document.querySelector(".rename-sloth");form.querySelector("input").value="Almond";form.requestSubmit();`);
   await until(()=>run('document.querySelector(".sloth-name").textContent==="Almond"'));
   const after=await run('petHost.getData().then(d=>d.save.dna)');
   assert.equal(before.slothId,after.slothId);
   assert.ok(fs.readdirSync(saveFile+'.journal').length>=2);
   console.log('certificate, recovery QR, rename, and durable journal verified');
   const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));
   win.webContents.forcefullyCrashRenderer();
   await Promise.race([loaded,delay(7000).then(()=>{throw Error('Renderer did not recover');})]);
   await until(()=>run('!!document.querySelector(".care-view canvas")'));
   assert.equal(await run('petHost.getData().then(d=>d.save.dna.name)'),'Almond');
   console.log('forced renderer crash recovered the renamed sloth');
 }
 const hours=Number(process.env.SLOTH_SOAK_HOURS || 0);
 if(hours>0) {
   const baseline=await run('performance.memory.usedJSHeapSize');
   const until=Date.now()+hours*3600000;
   let peak=baseline;
   while(Date.now()<until) {
     // Exercise the dock with saves in progress and check that JS heap
     // remains bounded after GC cycles during a long session.
     await run('document.querySelector("#pet-launcher").click()');
     const state=await run('petHost.getData().then(data=>data.save.dna.slothId)');
     assert.match(state,/^[a-f0-9-]{36}$/);
     const bytes=await run('performance.memory.usedJSHeapSize');
     peak=Math.max(bytes,peak);
     console.log('heap_bytes',bytes,'peak',peak);
     await delay(Math.min(30000,Math.max(0,until-Date.now())));
   }
   assert.ok(peak-baseline<96*1024*1024,'Heap grew more than 96 MiB');
 }
 assert.deepEqual(failures,[]);
 app.quit();
}).catch(e=>{console.error(e);app.exit(1)});
