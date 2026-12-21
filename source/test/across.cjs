const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
  let html=fs.readFileSync(path.join(__dirname,mobile?'../../mobile/index.html':'../../oskyn.html'),'utf8'),end=html.lastIndexOf('\n})();');
  html=html.slice(0,end)+'\nwindow.M={C,S,H,loadDoc,setFrame,refreshAll,undo};'+html.slice(end);
  const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile});
  p.setDefaultTimeout(3000);
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await p.route('https://across.test/',r=>r.fulfill({contentType:'text/html',body:html}));
  await p.goto('https://across.test/');
  await p.evaluate(()=>{
    const {C,S}=M,d=C.mkDoc(),l=d.layers[0],shape=()=>C.mkPath([C.rectContour(60,40,0)],{fill:'#7755ff',stroke:'#111111'},{x:140,y:100});
    const o=shape(),other=shape();
    l.kfs=[C.mkKf(0,[o]),C.mkKf(4,[{...o,blur:10}]),C.mkKf(9,[other]),C.mkKf(12,[shape(),shape()])];
    l.kfs[0].tween='motion';
    M.loadDoc(d);M.setFrame(0);S.sel=[{lid:l.id,id:o.id}];M.refreshAll();
  });
  const click=s=>mobile?p.locator(s).tap():p.locator(s).click();
  if(mobile)await click('#mobilePropsToggle');
  const keys=()=>p.evaluate(()=>M.S.doc.layers[0].kfs);
  const orig=await keys();
  assert(await p.locator('#across').evaluate(el=>{const r=el.getBoundingClientRect();return r.width>150&&r.top>=0&&r.bottom<=innerHeight}));
  await click('#across');
  await p.selectOption('#acMode','Relative');
  await p.fill('#ac_blur','5');await click('#acSmart');
  await p.fill('#acFrame','5');
  assert.deepEqual(await keys(),orig);
  await click('#mFoot .primary');
  assert.deepEqual((await keys()).map(k=>k.objs[0].blur),[5,15,5,undefined]);
  await p.evaluate(()=>M.undo());assert.deepEqual(await keys(),orig);
  if(mobile){
    await p.getByRole('button',{name:'Close Properties panel'}).tap();await click('#mobileEdit');
    await p.getByRole('menuitem',{name:/Edit across frames/}).tap();
  }else await click('#across');
  await p.fill('#acTo','4');
  await p.fill('#ac_fill','#ff0000');await p.fill('#ac_stroke','#00ff00');
  await p.fill('#ac_sw','7');await p.fill('#ac_op','40');
  await click('#mFoot .primary');
  Object.assign(orig[0].objs[0],{fill:'#ff0000',stroke:'#00ff00',sw:7,op:.4});
  assert.deepEqual(await keys(),orig);assert.deepEqual(errors,[]);
  console.log('PASS',mobile?'mobile':'desktop');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
