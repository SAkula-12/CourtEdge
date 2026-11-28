import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const port = Number(process.argv[2] ?? 3193);
const origin = 'http://127.0.0.1:' + port;
const debug = 'http://127.0.0.1:' + (port + 6000);
const dir = '.courtedge/evidence/phase-2';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const profile = mkdtempSync(join(tmpdir(), 'ce-phase2-'));
mkdirSync(dir, {recursive:true});
const server = process.env.CE_ALREADY_RUNNING ? null : spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {windowsHide:true, stdio:'inherit'});
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new','--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check','--disable-popup-blocking','--remote-debugging-port='+String(port+6000),'--user-data-dir='+profile,'about:blank'], {windowsHide:true, stdio:'ignore'});
let socket;
const checks = [];
const errors = [];
const external = [];
try {
  for (let i=0;i<80;i++) {
    try { if ((await fetch(origin+'/data')).ok) break; } catch { /* startup */ }
    if (i === 79) throw Error('Server startup timed out');
    await sleep(250);
  }
  let target;
  for (let attempt = 0; attempt < 40 && !target; attempt++) {
    try { [target] = await (await fetch(debug + '/json/list')).json(); } catch { /* Chrome startup */ }
    if (!target) await sleep(100);
  }
  assert.ok(target, 'Chrome debugging target is available');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  const pending=new Map();
  let id=0;
  socket.onmessage=({data})=>{
    const msg=JSON.parse(data);
    const waiter=pending.get(msg.id);
    if(waiter) {
      pending.delete(msg.id);
      if(msg.error) waiter.reject(new Error(msg.error.message));
      else waiter.resolve(msg.result);
    }
    if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
    if(msg.method==='Network.requestWillBeSent') {
      const url = msg.params.request.url;
      if(/^https?:/.test(url) && !url.startsWith(origin+'/')) external.push(new URL(url).origin);
    }
  };
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject});
    socket.send(JSON.stringify({id,method,params}));
  });
  const js=async (expression)=>{
    const r = await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  async function until(expression, description) {
    for(let i=0;i<70;i++) {
      try { if(await js(expression)) return; } catch { /* navigation */ }
      await sleep(75);
    }
    throw Error(description + ' | ' + await js('document.querySelector("main")?.innerText.slice(0, 550)'));
  }
  async function navigate(path) {
    await cdp('Page.navigate',{url:origin+path});
    await until('document.readyState==="complete"&&location.pathname==='+JSON.stringify(path.split('?')[0])+'&&!!document.querySelector("main")', 'Navigation '+path);
  }
  async function capture(name) {
    const {data}=await cdp('Page.captureScreenshot',{format:'png'});
    writeFileSync(join(dir,name+'.png'),Buffer.from(data,'base64'));
  }
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Page.enable');
  await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  await navigate('/data');
  await until('/start a match|no match|record a match/i.test(document.querySelector("main").innerText)','Empty analytics message');
  await capture('empty');
  await navigate('/gametime');
  await until('!!document.querySelector("#player-name")','Scoring setup ready');
  await js('('+async function seed() {
    const database = await new Promise((resolve,reject)=>{
      const req = indexedDB.open('CourtEdgeDB');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result);
    });
    const tx=database.transaction(['matches','sets','games','points','notes'],'readwrite');
    for(let m=1;m<=7;m++){
      const id='phase2-synthetic-'+m;
      const date=new Date(Date.UTC(2026,10,10+m)).toISOString();
      const matchWinner=m%3===0?'OPPONENT':'PLAYER';
      tx.objectStore('matches').put({id,playerName:'Alex Example',opponentName:m%2?'Taylor Example':'Casey Example',date,surface:m%2?'HARD':'CLAY',format:'BEST_OF_1',status:'COMPLETED',synced:0,firstServer:'PLAYER',winner:matchWinner,completionReason:'COMPLETED',targetGames:6});
      tx.objectStore('sets').put({id:id+'-s1',matchId:id,setNumber:1,playerGames:matchWinner==='PLAYER'?6:2,opponentGames:matchWinner==='OPPONENT'?6:2,tiebreak:false,winner:matchWinner});
      for(let g=1;g<=8;g++){
        const gameId=id+'-g'+g;
        const server=g%2?'PLAYER':'OPPONENT';
        const winner=g===2||g===4?(matchWinner==='PLAYER'?'OPPONENT':'PLAYER'):matchWinner;
        tx.objectStore('games').put({id:gameId,matchId:id,setId:id+'-s1',gameNumber:g,server,winner,isTiebreak:false});
        for(let j=1;j<=6;j++){
          const side=j===2||j===4?(winner==='PLAYER'?'OPPONENT':'PLAYER'):winner;
          tx.objectStore('points').put({id:gameId+'-p'+j,matchId:id,gameId,pointNumber:j,server,winner:side,classification:j%3===0?'WINNER':'UNFORCED_ERROR',shotType:j%3===0?'FOREHAND':undefined,note:g===1&&j===1?'Keep the return deep.':undefined,flags:g===1&&j===1?'["IMPORTANT"]':undefined,isCritical:g===1&&j===1?1:0,timestamp:new Date(Date.parse(date)+(g*6+j)*30000).toISOString()});
        }
      }
      tx.objectStore('notes').put({id:id+'-note',matchId:id,scope:'MATCH',text:'Synthetic observation: review the return position.',createdAt:date});
    }
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
    database.close();
    return true;
  }.toString()+')()');
  for(const theme of ['light','dark']){
    await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme},{name:'prefers-reduced-motion',value:'reduce'}]});
    for(const width of [375,390,768,1024,1440]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:width<768?844:1000,deviceScaleFactor:1,mobile:width<768});
      for(const [name,path] of [['overview','/data'],['history','/data?tab=history'],['trends','/data?tab=trends'],['match','/data/phase2-synthetic-7']]){
        await navigate(path);
        await until('!(/loading|opening match|reading match/i.test(document.querySelector("main").innerText.slice(0,100))) && !!document.querySelector("main h1")','Ready '+name);
        if (name === 'match') {
          await until('!!document.querySelector("main table")', 'Rendered match tables');
        } else {
          await until('document.querySelector("[role=tab][aria-selected=true]")?.id==="my-tennis-'+name+'"', 'Activated '+name+' tab');
        }
        const row=await js('({w:document.documentElement.clientWidth,x:document.documentElement.scrollWidth,theme:getComputedStyle(document.documentElement).colorScheme,heading:document.querySelector("main h1")?.innerText,section:document.querySelector("main h2")?.innerText,tables:document.querySelectorAll("main table").length,svgs:document.querySelectorAll("main svg[role=img]").length,keyboard:getComputedStyle(document.querySelector("main")).fontSize})');
        assert.ok(row.x<=row.w, 'Horizontal overflow '+JSON.stringify({name,width,theme,row}));
        assert.equal(row.theme,theme);
        assert.ok(await js('[...document.querySelectorAll("[role=tab]")].every(tab=>tab.getBoundingClientRect().height>=44)'), 'Tabs meet 44px minimum height');
        assert.ok(!/unavailable|not found/i.test(row.heading),'Synthetic record should render');
        assert.ok(await js('!document.querySelector("main").outerHTML.toLowerCase().includes(" example")'), 'Unknown age masks player and opponent family names in rendered markup');
        checks.push({name,width,theme,...row});
        if (width === 390 || width === 1440) await capture(name+'-'+width+'-'+theme);
        if (width === 390 && (name === 'trends' || name === 'match')) {
          await js('[...document.querySelectorAll("main h2")].find(el=>/trajectory|momentum/i.test(el.textContent))?.scrollIntoView({block:"start"})');
          await capture(name+'-chart-'+width+'-'+theme);
        }
      }
    }
  }
  await navigate('/data');
  await until('!!document.querySelector("[role=tab][aria-selected=true]")','Workspace ready for keyboard navigation');
  await js('document.querySelector("[role=tab][aria-selected=true]").focus()');
  for (const type of ['keyDown','keyUp']) {
    await cdp('Input.dispatchKeyEvent',{type,key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  }
  await until('document.activeElement?.id==="my-tennis-history"','Keyboard reaches history tab');
  assert.ok(await js('getComputedStyle(document.activeElement).outlineStyle!=="none"'), 'Keyboard focus is visible');
  await navigate('/data/does-not-exist');
  await until('/not found|cannot find|no match|match is unavailable/i.test(document.querySelector("main").innerText)','Missing match');
  await navigate('/data/phase2-synthetic-7');
  await until('!!document.querySelector("main table")', 'Reloaded match record');
  await js('window.phase2OpenDetail=window.open("/data/phase2-synthetic-7","phase2-open-detail"); Boolean(window.phase2OpenDetail)');
  await until('!!window.phase2OpenDetail?.document.querySelector("main table")','Second tab renders match');
  await js('[...document.querySelectorAll("nav a")].find(a=>a.pathname==="/profile")?.click()');

  await until('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Delete local data")','Local data settings');
  await js('document.querySelector("dialog[open]")?.querySelector("button[aria-label]")?.click()');
  await js('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Delete local data").click()');
  await until('!!document.querySelector("dialog[open]")','Deletion confirmation');
  await js('[...document.querySelectorAll("dialog[open] button")].find(b=>b.textContent.trim()==="Delete data").click()');
  await until('/deleted from this browser/i.test(document.querySelector("main").innerText)','Deletion succeeded');
  await until('!!window.phase2OpenDetail && !window.phase2OpenDetail.document.querySelector("main table")','Open second tab clears stale match data');
  await js('window.phase2OpenDetail.close()');
  await navigate('/data/phase2-synthetic-7');
  await until('/not found|cannot find|no match|match is unavailable/i.test(document.querySelector("main").innerText)','Deleted match is absent');
  await navigate('/data');
  await until('/start a match|no match|record a match/i.test(document.querySelector("main").innerText)','Analytics clear after deletion');
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  assert.ok(await js('document.activeElement!==document.body'),'Keyboard focus reaches a control');
  if (errors.length || external.length) throw Error(JSON.stringify({errors,external}));
  console.log('Verified '+checks.length+' route-state renders, empty, missing and deleted states, keyboard entry and loopback-only requests.');
} finally {
  writeFileSync(join(dir,'browser-results.json'), JSON.stringify({checks,errors,external},null,2)+'\n');
  socket?.close();
  chrome.kill();
  server?.kill();
  rmSync(profile, {recursive:true, force:true});
}
