const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{let html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8'),i=html.lastIndexOf('})();\n</script>');html=html.slice(0,i)+'window.T={C,S,H,loadDoc,refreshAll,setTool,w2s,undo,redo};\n'+html.slice(i);const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://group.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://group.test/');
 await p.evaluate(()=>{
   const {C,S}=T,d=C.mkDoc(),l=d.layers[0];
   d.w=d.h=32;
   const o=C.mkPath([C.rectContour(20,20)],{fill:'#ffffff',stroke:'#000000',sw:0.5},{x:16,y:16});
   l.kfs[0].objs=[o];T.loadDoc(d);T.setTool('select');
   S.sel=[{lid:l.id,id:o.id}];T.refreshAll();
 });
 for(const width of [0.4,0.3,0.2,0.1,0]){
   await p.press('#swValue','ArrowDown',{timeout:2000});
   assert.equal(await p.inputValue('#swValue'),String(width));
   assert.equal(await p.inputValue('#sw'),String(width));
   assert.equal(await p.evaluate(()=>T.S.doc.layers[0].kfs[0].objs[0].sw),width);
 }
 await p.press("#swValue","ArrowUp");
 assert.equal(await p.inputValue("#swValue"),"0.1");
 await p.click("#zVal");
 await p.getByText("9600%",{exact:true}).click({timeout:2000});
 await p.click("#zIn");
 assert.equal(await p.evaluate(()=>T.S.view.z),96);
 assert.deepEqual(errors,[]);
 console.log('PASS 0.1 px stroke steps');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
