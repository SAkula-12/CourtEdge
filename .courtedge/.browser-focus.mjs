import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
const [stage='before',port='3109']=process.argv.slice(2);const dir='.courtedge/evidence/interface/'+stage;fs.mkdirSync(dir,{recursive:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ce-chrome-'));
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-features=Translate,OptimizationHints','--no-first-run','--no-default-browser-check','--remote-debugging-port='+String(Number(port)+6000),'--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const host='http://'+(process.env.CE_EXTERNAL==='1'?'localhost':'127.0.0.1')+':'+port;
const server=process.env.CE_EXTERNAL!=='1'?spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',port],{windowsHide:true,stdio:'inherit'}):null;
try{
  for(let i=0;i<50;i++){try{if((await fetch(host)).ok)break}catch{}await pause(200)}
  let targets;for(let i=0;i<40;i++){try{targets=await(await fetch('http://127.0.0.1:'+String(Number(port)+6000)+'/json/list')).json();if(targets.length)break}catch{}await pause(150)}
  const socket=new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  let id=0;const pending=new Map();
  socket.onmessage=({data})=>{const msg=JSON.parse(data);if(msg.id){const [resolve,reject]=pending.get(msg.id);pending.delete(msg.id);if(msg.error){reject(new Error(JSON.stringify(msg.error)))}else{resolve(msg.result)}}};
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,[resolve,reject]);socket.send(JSON.stringify({id:n,method,params}))});
  const js=async expression=>(await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
  await cdp('Page.enable');
  const routes=Object.entries({home:'/',setup:'/gametime',onboarding:'/profile',parent:'/parent-approval',claim:'/claim-match',history:'/data',learn:'/learn',match:'/dashboard/match/preview',spectator:'/live-view/preview',remote:'/live-score/preview'});const notes=[];
  const fixture=(age)=>({state:{profile:{id:'preview-profile',name:'Alex Test',age,division:'Adult',onboardingComplete:true,primaryGoal:'Improve match play',subGoals:[],selfIdentifiedWeaknesses:[]},hasCompletedOnboarding:true},version:2});
  const setInput=async(id,value)=>js('(()=>{const e=document.getElementById('+JSON.stringify(id)+'); if(!e)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+JSON.stringify(value)+');e.dispatchEvent(new Event("input",{bubbles:true}));return true})()');
  const button=async(text)=>js('(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==='+JSON.stringify(text)+');if(!b||b.disabled)return false;b.click();return true})()');
  const nav=async route=>{await cdp('Page.navigate',{url:host+route});for(let i=0;i<80;i++){try{if(await js('location.pathname === '+JSON.stringify(route)+' && document.readyState === "complete" && !!document.querySelector("main")'))return}catch{}await pause(125);}throw new Error('Navigation failed: '+route+' '+await js('document.body?.innerText?.slice(0,200)'))};

  const sizes={375:812,390:844,768:1024,1024:900,1440:1000};
  const issues=[];
  const exceptions=[];
  await cdp('Runtime.enable');
  const onmessage=socket.onmessage;
  socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text);onmessage(e)};
  const keyboard=async key=>{for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:key==='Tab'?9:27});};
  const waitFor=async condition=>{for(let i=0;i<65;i++){if(await js(condition))return true;await pause(60);}return false;};
  const inspect=async(name,w,theme)=> {
    const metric=await js(JSON.stringify(null).replace('null','('+function(){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=1;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const rgb=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
      const lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
      const colors=(e,fg)=>{let bg=[255,255,255,255],layers=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])layers.push(c);if(c[3]===255)break;}for(const c of layers.reverse())bg=c.map((x,i)=>i===3?255:Math.round(x*c[3]/255+bg[i]*(1-c[3]/255)));const l1=lum(fg),l2=lum(bg);return +((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)).toFixed(2);};
      const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility==='visible';
      const controls=[...document.querySelectorAll('main button, nav a, main input, main select, main textarea')].filter(e=>visible(e)&&!e.disabled);
      const primary=[...document.querySelectorAll('main h1, main h2, main button, main p, main label, nav a')].filter(e=>visible(e)&&!e.disabled&&e.textContent.trim()&&e.getBoundingClientRect().width>10&&e.textContent.trim().length<160&&!e.classList.contains('sr-only'));
      return {h1:[...document.querySelectorAll('main h1')].filter(visible).map(e=>e.textContent.trim()),x:document.documentElement.scrollWidth,layout:document.documentElement.clientWidth,y:document.documentElement.scrollHeight,scheme:getComputedStyle(document.documentElement).colorScheme,activeNav:document.querySelector('nav [aria-current]')?.textContent.trim(),minTargets:controls.map(e=>{const b=e.getBoundingClientRect();return [e.getAttribute('aria-label')||e.textContent.trim()||e.getAttribute('id'),Math.round(b.width),Math.round(b.height)]}).filter(([,width,height])=>width>=24&&height>=24&&(width<44||height<44)),contrast:primary.map(e=>{const s=getComputedStyle(e),size=parseFloat(s.fontSize),ratio=colors(e,rgb(s.color));return {text:e.textContent.trim().slice(0,80),ratio,min:size>=24||size>=18.667&&Number(s.fontWeight)>=700?3:4.5};}).filter(x=>x.ratio<x.min)};
    }.toString()+')()'));
    notes.push({name,w,theme,...metric});
    if(metric.x>metric.layout)issues.push({name,w,theme,error:'Horizontal overflow',x:metric.x,layout:metric.layout});
    if(metric.scheme!==theme)issues.push({name,w,theme,error:'Unexpected color scheme',value:metric.scheme});
    if(w===390||w===1440||['home','setup','scoring','onboarding','profile'].includes(name)){
      const {data}=await cdp('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(dir,[name,w,theme].join('-')+'.png'),Buffer.from(data,'base64'));
    }
  };
  await cdp('Page.bringToFront');
  await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  for(const theme of ['dark','light']){
    await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme},{name:'prefers-reduced-motion',value:'reduce'}]});
    for(const w of [390]){
      await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:sizes[w],deviceScaleFactor:1,mobile:true});
      await nav('/');await pause(200);
      await keyboard('Tab');
      const focus=await js('({tag:document.activeElement.tagName,label:document.activeElement===document.body?null:document.activeElement.textContent.trim().slice(0,60),focused:document.activeElement.matches(":focus-visible")})');
      notes.push({name:'keyboard-entry',w,theme,route:'/',focus});
      console.log(theme,JSON.stringify(focus));
      continue;
      await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:sizes[w],deviceScaleFactor:1,mobile:w<=768});
      await cdp('Page.navigate',{url:'about:blank'});await waitFor('location.href==="about:blank"');
      await cdp('Storage.clearDataForOrigin',{origin:host,storageTypes:'local_storage,indexeddb'});
      for(const [name,route] of routes){
        await nav(route);
        if(name==='onboarding')await waitFor('!!document.querySelector("[role=dialog], dialog[open]")');
        else if(name==='setup')await waitFor('!!document.getElementById("opponent-name")');
        else if(name==='home')await waitFor('!document.querySelector("main").innerText.includes("Checking match history")');
        else await pause(100);
        await inspect(name,w,theme);
        if(name==='onboarding'&&w===390){
          const focused=await js('document.activeElement.closest("dialog")!==null');
          await button('Continue');await pause(120);
          const feedback=await js('[...document.querySelectorAll("dialog [role=alert]")].map(x=>x.textContent)');
          await keyboard('Escape');await pause(100);
          const closed=await js('!document.querySelector("dialog[open]")');
          notes.push({name:'onboarding-dialog',w,theme,focused,feedback,closed});
          if(!focused||!closed)issues.push({name:'onboarding-dialog',w,theme,error:'Onboarding dialog did not focus or dismiss'});
        }
      }
      await nav('/gametime');await waitFor('!!document.getElementById("opponent-name")');await pause(250);
      if(w===390){
        const submitted=await button('Start match')||await button('Start Match');
        if(submitted)await pause(175);
        const feedback=await js('[...document.querySelectorAll("[role=alert]")].map(e=>e.textContent)');
        if(!feedback?.length)issues.push({name:'setup',w,theme,error:'Missing inline validation announcements for empty setup'});
      }
      await setInput('player-name','Alex Test');await setInput('opponent-name','Sam Test');
      const started=await button('Start match')||await button('Start Match');
      const atScore=started&&await waitFor('document.querySelector("main").innerText.includes("serving")');
      if(!atScore)throw new Error('Synthetic match failed to start: '+w+' '+theme+' '+await js('document.querySelector("main").innerText.slice(0,500)'));
      await inspect('scoring',w,theme);
      if(w===390){
        const read=()=>js('document.querySelector("[aria-live=polite]")?.textContent');
        const click=async matcher=>js('(()=>{const b=[...document.querySelectorAll("button")].find('+matcher+');if(!b||b.disabled)return false;b.click();return true})()');
        const before=await read();
        const didPoint=await click('b=>/^Alex Test$/.test(b.textContent.trim())||/point.*Alex Test|Alex Test.*point/i.test(b.getAttribute("aria-label")||"")');await pause(200);
        const didClassify=await button('Forced Error');await pause(240);
        const after=await read();
        await nav('/');
        const resumeOnHome=await waitFor('document.querySelector("main").innerText.includes("Resume scoring")');
        await nav('/gametime');
        const recovered=await waitFor('document.querySelector("[aria-live=polite]")?.textContent.includes("Alex Test: 15")');
        const didUndo=await click('b=>/undo last point/i.test((b.textContent+" "+b.getAttribute("aria-label")))');await pause(200);
        const undone=await read();
        notes.push({name:'point-undo',w,theme,didPoint,didClassify,resumeOnHome,recovered,didUndo,before,after,undone});
        if(!didPoint||!didClassify||!resumeOnHome||!recovered||!didUndo||before===after||before!==undone)issues.push({name:'point-undo',w,theme,error:'Did not verify score restoration',before,after,undone});
        const didFinish=await click('b=>/^finish$/i.test(b.textContent.trim())');await pause(160);
        const screenshot=await cdp('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(path.join(dir,['finish-dialog',w,theme].join('-')+'.png'),Buffer.from(screenshot.data,'base64'));
        const modal=await js('({role:!!document.querySelector("[role=dialog],dialog[open]"),text:document.activeElement?.textContent?.trim()?.slice(0,60)})');
        await keyboard('Escape');await pause(100);
        const dismissed=await js('!document.querySelector("[role=dialog],dialog[open]")');
        notes.push({name:'finish-dialog',w,theme,didFinish,modal,dismissed});
        if(!didFinish||!modal.role||!dismissed)issues.push({name:'finish-dialog',w,theme,error:'Finish dialog open, focus, or dismissal incomplete'});
      }
      await nav('/profile');
      await js('localStorage.setItem("courtedge-profile",'+JSON.stringify(JSON.stringify(fixture(24)))+')');
      await nav('/profile');await waitFor('document.querySelector("main").innerText.includes("Alex Test")');
      await inspect('profile',w,theme);
      if(w===390){
        await button('Delete local data');await pause(120);
        const deletionDialog=await js('({showing:!!document.querySelector("dialog[open]"),focus:document.activeElement?.textContent?.trim()})');
        await keyboard('Escape');await pause(120);
        const deletionClosed=await js('!document.querySelector("dialog[open]")');
        notes.push({name:'delete-cancel',w,theme,deletionDialog,deletionClosed});
        if(!deletionDialog.showing||!deletionClosed)issues.push({name:'delete-cancel',w,theme,error:'Delete dialog failed to open or dismiss'});
        await js('document.activeElement.blur()');
        const active=await js('document.activeElement.tagName');
        await keyboard('Tab');
        const focus=await js('({tag:document.activeElement.tagName,label:document.activeElement.textContent.trim(),focused:document.activeElement.matches(":focus-visible")})');
        notes.push({name:'keyboard-entry',w,theme,active,focus});
        const toggled=await js('(()=>{const b=document.querySelector(".ce-theme");if(!b)return false;b.click();return true})()');
        const toggledScheme=await js('getComputedStyle(document.documentElement).colorScheme');
        if(!toggled||toggledScheme===theme)issues.push({name:'theme-switch',w,theme,error:'Theme button did not change scheme'});
      }
      fs.writeFileSync(path.join(dir,'browser-results.json'),JSON.stringify({notes,issues,exceptions},null,2));
      console.log(theme,w,'complete',issues.length,'issues',exceptions.length,'exceptions');
    }
  }
  fs.writeFileSync(path.join(dir,'keyboard-results.json'),JSON.stringify(notes,null,2));
  socket.close();
}finally{chrome.kill();server?.kill();}

