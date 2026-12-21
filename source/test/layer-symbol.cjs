const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage();p.setDefaultTimeout(3000);
  const html=fs.readFileSync(__dirname+'/../../oskyn.html','utf8'),i=html.lastIndexOf('\n})();');
  await p.setContent(html.slice(0,i)+'\nwindow.M={C,S,loadDoc,refreshAll,undo,enterSym,exitSym};'+html.slice(i));
  await p.evaluate(()=>{
    const {S,C}=M,d=C.mkDoc();
    d.frames=12;
    d.layers=['Sky','Body','Wings'].map((name,i)=>{
      const l=C.mkLayer(name),o=C.mkPath([C.rectContour(60,40)],{fill:['#ff0000','#00ff00','#0000ff'][i]},{x:60+i*20,y:90+i*20});
      l.kfs=[C.mkKf(0,[o]),C.mkKf(10,[{...o,t:{...o.t,x:120+i*15}}])];
      l.kfs[0].tween='motion';return l;
    });
    M.loadDoc(d);M.refreshAll();
  });
  const frames=()=>p.evaluate(()=>{
    const {S,C}=M,c=document.createElement('canvas'),ctx=c.getContext('2d');
    return [0,5,10,11].map(f=>{ctx.clearRect(0,0,300,150);C.drawUnits(ctx,C.evalDoc(S.doc,f),{});return c.toDataURL();});
  });
  const before=await frames(),rows=p.locator('.lrow .lname');
  await rows.first().click();await rows.last().click({modifiers:['Control']});
  assert.equal(await p.locator('.lrow.picked').count(),2);
  await rows.first().click();await rows.last().click({modifiers:['Shift']});
  assert.equal(await p.locator('.lrow.picked').count(),3);
  await rows.last().click({modifiers:['Control']});
  await rows.first().click({button:'right'});
  await p.getByText('Convert 2 layers to symbol').click();
  await p.fill('#packName','Bird');await p.click('#mFoot .primary');
  assert.deepEqual(await p.evaluate(()=>M.S.doc.layers.map(l=>[l.name,l.kfs.length])),[['Sky',2],['Bird',1]]);
  assert.deepEqual(await frames(),before);
  await p.evaluate(()=>M.enterSym('Bird'));
  assert.deepEqual(await rows.allTextContents(),['Wings','Body']);
  await p.evaluate(()=>{M.exitSym();M.undo()});
  assert.deepEqual(await rows.allTextContents(),['Wings','Body','Sky']);
  await rows.first().click({button:'right'});await p.getByText('Convert layer to symbol').click();
  await p.click('#mFoot .primary');assert.deepEqual(await frames(),before);
  console.log('PASS single, Ctrl, Shift, pack, pixels, symbol edit, undo');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
