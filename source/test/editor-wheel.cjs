const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),pw=require('playwright');
(async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8');
 const name=process.env.BROWSER||'chromium';
 const browser=await pw[name].launch(name==='chromium'?{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']}:{});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  p.setDefaultTimeout(4000);
  await p.route('https://oskyn.test/',r=>r.fulfill({contentType:'text/html',body:html}));
  await p.goto('https://oskyn.test/');
  await p.waitForFunction(()=>document.querySelector('#zVal').textContent!=='100%');
  await p.evaluate(()=>{
    window.wheelTest=(q,ctrlKey)=>!document.querySelector(q).dispatchEvent(new WheelEvent('wheel',{ctrlKey,bubbles:true,cancelable:true,deltaY:-90}));
  });
  const result=await p.evaluate(()=>{
    const z=()=>document.querySelector('#zVal').textContent;
    const start=z(),ctrl=wheelTest('[data-fr=blank]',true),plain=wheelTest('#tab-doc',false);
    const panel=z(),stage=wheelTest('#stage',true);
    return [ctrl,plain,panel===start,stage,z()!==start];
  });
  assert.deepEqual(result,[true,false,true,true,true]);
  const from=await p.locator('[data-fr=blank]').boundingBox(),to=await p.locator('[data-fr=shape]').boundingBox();
  await p.mouse.move(from.x+2,from.y+10);await p.mouse.down();
  await p.mouse.move(to.x+20,to.y+10,{steps:10});await p.mouse.up();
  assert.equal(await p.evaluate(()=>getSelection().toString()),'');
  await p.click('#tab-doc');await p.fill('#dname','test');await p.press('#dname','Control+a');
  assert.equal(await p.locator('#dname').evaluate(el=>el.selectionEnd-el.selectionStart),4);
  console.log(name,'PASS panel wheel, stage zoom, labels and editable text');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
