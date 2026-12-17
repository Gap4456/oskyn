const fs = require('fs'), assert = require('assert/strict'), { chromium } = require('playwright');
(async () => {
  const html = fs.readFileSync(require('path').join(__dirname, '../dist/oskyn.html'), 'utf8');
  const i = html.lastIndexOf('})();\n</script>');
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:1400,height:930},deviceScaleFactor:1.5});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(3000);
    await page.setContent(html.slice(0,i) + 'window.T={S,GRID,gridStep,gridPoint,gridOrigin,invalidate};' + html.slice(i));
    await page.click('#tab-doc');
    await page.click('#dSprite');
    await page.click('[data-side="64"]');
    await page.click('#bGridSnap');
    assert.deepEqual(await page.evaluate(()=>T.gridPoint({x:31,y:34})),{x:32,y:32});
    await page.click('#bGridOptions');
    assert.equal(await page.inputValue('#gridUnit'),'px');
    await page.selectOption('#gridSize','0.25');
    await page.selectOption('#gridOrigin','pivot');
    await page.evaluate(()=>{T.S.doc.spritePivot={x:13.5,y:23.25};T.S.view.z=32;});
    assert.equal(await page.evaluate(()=>T.gridStep()),.25);
    await page.selectOption('#gridSize','4');
    assert.deepEqual(await page.evaluate(()=>T.gridPoint({x:18,y:23})),{x:17.5,y:23.25});
    await page.selectOption('#gridUnit','cm');
    await page.selectOption('#gridOrigin','corner');
    assert.deepEqual(await page.evaluate(()=>T.gridPoint({x:2,y:3})),{x:0,y:0});
    assert.deepEqual(errors,[]);
    console.log('PASS sprite grid');
  } finally { await browser.close(); }
})();
