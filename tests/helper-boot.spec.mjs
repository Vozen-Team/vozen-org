import {test,expect} from '@playwright/test';

for(const route of ['#/config/community.economy','#/activity','#/achievements/1524199248248176751']){
  test(`Helper first paint uses the server picker skeleton before application assets: ${route}`,async({page})=>{
    await page.route('**/panel/helper-tracker/assets/*',request=>request.abort());
    await page.goto(`/panel/helper-tracker/${route}`);
    await expect(page.locator('.helper-boot')).toBeVisible();
    await expect(page.locator('.helper-boot .vp-loading')).toBeVisible();
    await expect(page.locator('.helper-boot .vp-server')).toHaveCount(4);
    await expect(page.locator('.helper-boot button,.helper-boot a')).toHaveCount(0);
    await expect(page.locator('html')).toHaveCSS('background-color','rgb(7, 11, 18)');
  });
}
test('Helper boot indicator respects reduced motion',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/panel/helper-tracker/assets/*',request=>request.abort());
  await page.goto('/panel/helper-tracker/');
  expect(await page.locator('.helper-boot .vp-pulse').first().evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('none');
});
test('Helper replaces its boot indicator when React starts',async({page})=>{
  // The answer is held, because without a session the panel leaves for the account page at once.
  let refuse;
  const held=new Promise(resolve=>{refuse=resolve;});
  await page.route('**/api/**',async route=>{await held;await route.fulfill({status:401,json:{}});});
  await page.goto('/panel/helper-tracker/');
  await expect(page.locator('.helper-boot')).toHaveCount(0);
  await expect(page.locator('#root')).not.toBeEmpty();
  refuse();
  await expect(page).toHaveURL(/\/account\//);
});
test('Helper keeps account guidance available without JavaScript',async({browser})=>{
  const context=await browser.newContext({javaScriptEnabled:false});
  try{
    const page=await context.newPage();
    await page.goto('/panel/helper-tracker/');
    await expect(page.getByRole('heading',{name:'Vozen Helper panel'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Open your Vozen account'})).toBeVisible();
    await expect(page.locator('.helper-boot')).toBeHidden();
  }finally{await context.close();}
});
