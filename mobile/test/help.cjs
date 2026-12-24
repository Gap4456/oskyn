const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 const press=async b=>mobile?b.tap():b.click();
 async function help(){
   if(mobile){
     if(!await p.locator('#bHelp').isVisible())await p.locator('#mobileMore').tap();
     await press(p.locator('#bHelp'));
   }else await p.keyboard.press('Control+k');
   await p.locator('#helpFind').waitFor();
 }
 await help();
 const box=await p.locator("#modal").boundingBox();
 for(const q of ["s","smart","smart stroke","smart stroke xyzxyz",""]){
   await p.locator("#helpFind").fill(q);
   assert.deepEqual(await p.locator("#modal").boundingBox(),box,q);
 }
 await p.locator('#helpFind').fill('kontura');
 const row=p.locator('#helpList article').filter({hasText:'Smart Stroke'});
 await press(row.getByText('Show me'));
 await p.waitForTimeout(300);
 assert(await p.locator('#bSmart').evaluate(b=>b.style.outline.includes('3px')&&b.getBoundingClientRect().width>0));
 await help();await press(p.locator('#helpTabs').getByText('Tutorials'));
 assert.match(await p.locator('#helpList').innerText(),/Bouncing Ball/);
 await p.locator("#helpFind").fill("laterna");
 assert.equal(await p.locator("#helpList a[download]").getAttribute("download"),"02-swinging-lantern.json");
 await p.locator('#helpFind').fill('F6');assert.match(await p.locator('#helpList').innerText(),/keyframe/);
 await p.locator('#helpFind').fill('āboliņš');
 await press(p.locator('#helpList button').first());await p.waitForTimeout(300);
 assert(await p.locator('[data-tool=star]').isVisible());
 assert.deepEqual(errors,[]);await p.close();console.log('PASS help',mobile);
 }
 }finally{await browser.close();}
})();
