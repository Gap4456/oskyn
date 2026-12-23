const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [true,false]){
  const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:320,height:480}:{width:1280,height:800}});
  p.setDefaultTimeout(3000);
  await p.route('https://test.local/**',r=>r.fulfill({path:path.resolve(__dirname,'../../'+(r.request().url().includes('/mobile/')?'mobile/':'')+'index.html'),contentType:'text/html'}));
  const go=m=>p.goto('https://test.local/'+(m?'mobile/':''));
  await go(mobile);
  const check=p.locator('#skipBackupReminder'),button=p.locator('#mFoot .primary');
  assert(await check.isVisible());assert(!await check.isChecked());
  assert(await p.locator('#mBody strong').evaluate(e=>parseInt(getComputedStyle(e).fontWeight)>=600));
  await button.click();assert(await check.isHidden());await p.reload();
  await check.check();await button.click();await p.reload();assert(await check.isHidden());
  await go(!mobile);assert(await check.isHidden());
  for(let launch=5;launch<=20;launch++){
    await go(mobile);
    assert.equal(await check.isVisible(),launch%10===0,'Launch '+launch);
    if(launch%10===0){
      assert(await check.isChecked());
      if(launch===20)await check.uncheck();
      await button.click();
    }
  }
  await p.reload();assert(await check.isVisible());assert(!await check.isChecked());
  console.log('PASS',mobile?'mobile':'desktop');await p.close();
 }
 }finally{await browser.close()}
})();
