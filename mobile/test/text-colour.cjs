const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={startTextEdit,endTextEdit,renderStage,CW,RH,undo,redo,setFrame,frameAction,refreshAll,getPivot,multiTransformState,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 assert.equal(await p.isChecked("#tAuto"),true);
 const colours=await p.evaluate(()=>{
   const {S,C}=M,d=C.mkDoc(),l=d.layers[0];
   const box=C.mkPath([C.rectContour(120,100)],{fill:'#000000'},{x:100,y:100});
   l.kfs[0].objs=[box];M.loadDoc(d);S.layerId=l.id;
   Object.assign(S.view,{px:0,py:0,z:1});M.setTool('text');
   const result=[];
   for(const c of ['#000000','#ff0000','#0000ff','#808080','#eeeeee','#ffffff']){
     S.style.fill=c;S.style.fillOn=true;
     S.doc.layers[0].kfs[0].objs[0].fill=c;M.renderStage();
     M.startTextEdit({x:90,y:90},null);
     const ta=document.querySelector('#textEd');
     result.push([ta.style.color,ta.style.fontWeight,ta.style.fontFamily]);
     ta.value='Test';M.endTextEdit(c==='#ffffff');
   }
   return result;
 });
 console.log(mobile,colours);
 assert.deepEqual(colours.map(c=>c[0]),['rgb(255, 255, 255)','rgb(20, 20, 20)','rgb(210, 210, 210)','rgb(255, 255, 255)','rgb(0, 0, 0)','rgb(0, 0, 0)']);
 assert.ok(colours.every(c=>c[1]==='bold'&&c[2].includes('Arial')));
 const legacy=await p.evaluate(()=>{M.S.sel=[];M.refreshAll();document.querySelector("#tAuto").click();M.S.style.fill="#5544aa";M.S.style.fillOn=true;M.startTextEdit({x:80,y:80},null);const c=document.querySelector("#textEd").style.color;M.endTextEdit(false);document.querySelector("#tAuto").click();const l=M.S.doc.layers[0];M.S.sel=[{lid:l.id,id:l.kfs[0].objs[1].id}];M.refreshAll();return c;});
 assert.equal(legacy,"rgb(85, 68, 170)");
 const manual=await p.evaluate(()=>{
   const input=document.querySelector('#tColour');
   input.value='#557733';input.dispatchEvent(new Event('input',{bubbles:true}));
   const objs=M.S.doc.layers[0].kfs[0].objs;
   M.startTextEdit({x:80,y:80},null);
   return [objs[0].fill,objs[1].runs[0].c,document.querySelector('#textEd').style.color];
 });
 assert.equal(await p.isChecked("#tAuto"),false);
 assert.deepEqual(manual,['#ffffff','#557733','rgb(85, 119, 51)']);
 assert.deepEqual(errors,[]);await p.close();
 }
 }finally{await browser.close();}
})();
