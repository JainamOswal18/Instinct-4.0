/** Browser helpers for the journey check. Uses the installed Chrome. */
const pp=require('puppeteer-core');const fs=require('fs');
const env=Object.fromEntries(fs.readFileSync(require('path').join(__dirname,'../apps/api/.env'),'utf8').split('\n').filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const B=process.env.WEB_URL||'http://localhost:3000';const S=require('path').join(__dirname,'shots/');fs.mkdirSync(S,{recursive:true});
exports.PW=env.DEMO_PASSWORD;exports.B=B;
exports.open=async()=>{const b=await pp.launch({channel:'chrome',headless:true,args:['--no-first-run']});return b};
exports.page=async(b,w=1440,h=900)=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:w,height:h});p.setDefaultTimeout(9000);p.errs=[];
 p.on('console',m=>{if(m.type()==='error'&&!/status of 40[0-9]|status of 503/.test(m.text()))p.errs.push(m.text().slice(0,300))});p.on('pageerror',e=>p.errs.push('PAGE '+e.message.slice(0,300)));
 p.go=async u=>{await p.goto(B+u,{waitUntil:'load'});await p.waitForSelector('h1');await new Promise(r=>setTimeout(r,700))};
 p.tap=async(t,exact)=>{await p.waitForFunction((t,x)=>[...document.querySelectorAll('button,a,summary,label')].some(e=>e.offsetParent&&!e.disabled&&(x?e.innerText.trim()===t:e.innerText.trim().startsWith(t))),{},t,exact);
  await p.evaluate((t,x)=>{const d=document.querySelector('dialog[open]')||document;const f=r=>[...r.querySelectorAll('button,a,summary,label')].find(e=>e.offsetParent&&!e.disabled&&(x?e.innerText.trim()===t:e.innerText.trim().startsWith(t)));(f(d)||f(document)).click()},t,exact);await new Promise(r=>setTimeout(r,250))};
 p.put=async(l,v)=>{const h=await p.evaluateHandle(l=>{const d=document.querySelector('dialog[open]')||document;const L=[...d.querySelectorAll('label')].find(e=>e.innerText.trim().startsWith(l));return L&&(L.control||L.querySelector('input,textarea'))},l);const e=h.asElement();if(!e)throw Error('no field '+l);await e.evaluate(x=>{x.focus();x.select&&x.select()});await p.keyboard.press('Backspace');await e.type(v)};
 p.see=t=>p.waitForFunction(t=>document.body.innerText.includes(t),{},t).catch(()=>{throw Error('never saw: '+t)});
 p.shot=(n,full=true)=>p.screenshot({path:S+n+'.png',fullPage:full});
 p.login=async who=>{await p.goto(B+'/login');await p.waitForSelector('input[type=email]');await new Promise(r=>setTimeout(r,500));await p.put('Email',who+'@demo.eaasnexus.in');await p.put('Password',exports.PW);await p.tap('Sign in',true);await p.waitForFunction(()=>!location.pathname.startsWith('/login'));await p.waitForSelector('h1');await new Promise(r=>setTimeout(r,900))};return p};
