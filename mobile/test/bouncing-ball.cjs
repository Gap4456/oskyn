const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const server=require('node:http').createServer((req,res)=>res.end(fs.readFileSync(__dirname+'/../../tutorials/01-bouncing-ball.json')));await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/oskyn/';const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8').replace('https://gap4456.github.io/oskyn/tutorials/',base+'tutorials/'),i=html.lastIndexOf('\n})();');
 await p.route(base,r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto(base);
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,H,singleSel,setTool,w2s,loadDoc,C,renderFrameCanvas};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 const file=__dirname+'/../../tutorials/01-bouncing-ball.json';
 if(mobile){await p.locator('#mobileMore').tap();await p.locator('#bHelp').tap();}
 else await p.keyboard.press('Control+k');
 await p.locator('#helpTabs').getByText('Tutorials').click();
 const pending=p.waitForEvent('download');
 await p.locator('#helpList a[download="01-bouncing-ball.json"]').click();
 const dl=await pending,buffer=fs.readFileSync(await dl.path());
 assert(buffer.equals(fs.readFileSync(file)));
 await p.locator('#mFoot button').click();
 await p.locator('#fileIn').setInputFiles({name:dl.suggestedFilename(),mimeType:'application/json',buffer});
 await p.waitForFunction(()=>M.S.doc.layers.length===2);
 const poses=await p.evaluate(()=>{
   const {S,C,renderFrameCanvas}=M;
   return Array.from({length:S.doc.frames},(_,i)=>{
     const {x,y}=C.evalDoc(S.doc,i)[0].objs[0].t;
     const pixels=renderFrameCanvas(i,1).getContext('2d').getImageData(Math.round(x)-22,Math.round(y)-22,44,44).data;
     if(!pixels.some((v,j)=>j%4===0&&v<100))throw Error('Missing ball '+i);
     return y;
   });
 });
 assert.equal(poses.length,48);assert.deepEqual([1,13,21,29,34,39,48].map(n=>poses[n-1]),[80,300,200,300,260,300,300]);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS download, import, 48 frames',mobile);
 }
 }finally{server.close();await browser.close();}
})();
