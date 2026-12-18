const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{let html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8'),i=html.lastIndexOf('})();\n</script>');html=html.slice(0,i)+'window.T={C,S,H,loadDoc,refreshAll,setTool,w2s,undo,redo};\n'+html.slice(i);const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://group.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://group.test/');
 p.setDefaultTimeout(3000);
 const frame=p.frameLocator('#prevFrame');
 for(const [w,h] of [[20,20],[64,64],[32,64],[128,32],[1920,1080]]){
   await p.evaluate(([w,h])=>T.loadDoc({...T.C.mkDoc(),w,h}),[w,h]);
   await p.click('#bPreview');
   for(const width of [1200,720]){
     await p.setViewportSize({width,height:800});
     await frame.locator('#cv').waitFor();
     await p.waitForTimeout(120);
     const size=await frame.locator('#cv').evaluate(cv=>{
       const b=cv.getBoundingClientRect();
       return [b.width,b.height,cv.width,innerWidth,innerHeight-document.querySelector('#ctl').offsetHeight];
     });
     const [x,y,pixels,vw,vh]=size,s=Math.min(vw/w,vh/h);
     assert(Math.abs(x-w*s)<1&&Math.abs(y-h*s)<1&&Math.abs(pixels-x)<1,JSON.stringify(size));
     if(width===1200)await p.click('#prevRestart');
   }
   await p.click('#prevClose');
   await p.setViewportSize({width:1400,height:900});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS preview fit and render resolution');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
