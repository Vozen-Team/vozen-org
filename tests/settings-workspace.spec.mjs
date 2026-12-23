import {test,expect} from '@playwright/test';
for(const width of [320,390,768,900,1440])test(`TTS settings workspace preserves fields and save boundary at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});let writes=[];
 const config={autoread:true,readBots:false,textInVoice:false,antispam:true,translationEnabled:false,ttsChannelId:'123456789012345678',defaultVoice:'en_US-amy-medium',xsaid:true,autojoin:true,greetOnJoin:false,stayInCall:false,streakAnnounce:false,soundboard:true,votePromos:false,maxChars:600,ratePerMin:20,locale:'en',priorityRoleId:null,blockedRoleId:null};
 const meta={config,profiles:[],capabilities:{channelProfiles:true,ttsChannelId:true,defaultVoice:true},options:{channels:[{id:'123456789012345678',label:'#tts'}],voices:[{id:'en_US-amy-medium',label:'Amy'}],locales:[{id:'en',label:'English'}],roles:[],voiceChannels:[]}};
 await page.addInitScript(()=>{sessionStorage.setItem('vozen.ecosystem.dtoken','fixture-token');sessionStorage.setItem('vozen.ecosystem.authexp',String(Date.now()+3600000));});
 await page.route('https://api.vozen.org/**',async route=>{const u=new URL(route.request().url());let json={user:{id:'fixture',username:'Fixture'},plus:{active:false},pass:{active:false,servers:[]}};if(u.pathname==='/api/dashboard/guilds')json={guilds:[{id:'999',name:'Vozen community',permissions:'32'}]};else if(u.pathname==='/api/dashboard/guild/999'){if(route.request().method()==='POST'){const patch=route.request().postDataJSON();writes.push(patch);Object.assign(config,patch);}json=meta;}await route.fulfill({json});});
 await page.route('https://static.cloudflareinsights.com/**',r=>r.fulfill({body:''}));await page.route('https://cdn.discordapp.com/**',r=>r.abort());
 await page.goto('/dashboard.html#/quick');
 await page.locator('.dash-server').click();
 await expect(page.locator('[data-tts-view=overview]')).toHaveAttribute('aria-current','page');
 await expect(page.locator('#ttsLeaderboardTitle')).toBeVisible();
 await expect(page.locator('[data-tts-view=quick]')).toHaveCount(0);
 await expect(page.getByRole('button',{name:/continue setup/i})).toHaveCount(0);
 await expect(page.locator('[data-tts-view]')).toHaveCount(3);
 await page.locator('[data-tts-view=settings]').click();
 await expect(page.locator('[data-tts-view=settings]')).toHaveAttribute('aria-current','page');
 await expect(page.locator('[data-tts-view="bot-profile"]')).toBeVisible();
 await expect(page.getByRole('tab')).toHaveCount(4);
 await expect(page.locator('#ttsWorkspace h1:visible')).toHaveCount(1);
 await expect(page.locator('[data-k=ttsChannelId]')).toBeVisible();
 await expect(page.locator('[data-k=defaultVoice]')).toBeVisible();
 if(width===320||width===1440)await page.screenshot({path:`test-results/tts-settings-reading-${width}.png`,fullPage:width===320});
 await page.locator('[data-k=autoread]').uncheck();
 await page.locator('[data-k=readBots]').check();
 await page.getByRole('tab',{name:'Community',exact:true}).click();
 await page.locator('[data-k=soundboard]').uncheck();
 await page.getByRole('tab',{name:'Access & Limits',exact:true}).click();
 await page.locator('[data-k=maxChars]').fill('700');
 await page.getByRole('tab',{name:'Reading & Voice',exact:true}).click();
 await expect(page.locator('[data-k=autoread]')).not.toBeChecked();
 expect(writes).toHaveLength(0);
 await page.locator('#dashSave').click();
 await expect(page.locator('#dashStatus')).toContainText(/saved/i);
 expect(writes).toEqual([{autoread:false,readBots:true,soundboard:false,maxChars:700}]);
 await page.getByRole('tab',{name:'Channel Profiles',exact:true}).click();await expect(page.locator('#dashProfileChannel')).toBeVisible();await expect(page.locator('[data-p]')).toHaveCount(10);await expect(page.locator('[data-p=translationEnabled]')).toHaveAccessibleName('Automatic translation');await expect(page.locator('#dashRoot [data-k]')).toHaveCount(19);await page.evaluate(()=>scrollTo(0,0));
 await expect(page.locator('#ttsServerSelect')).toHaveValue('999');await page.evaluate(()=>document.fonts.ready);expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);for(const control of await page.locator('.workspace-sidebar select').all()){await expect(control).toHaveCSS('align-items','center');await expect(control).toHaveCSS('white-space','nowrap');await expect(control).toHaveCSS('padding-right','12px');}await page.screenshot({path:`test-results/tts-settings-${width}.png`,fullPage:width<900});
 await expect(page.locator('#dashBack')).toHaveCount(0);
 await expect(page.locator('#ttsServerSelect option').last()).toHaveText('Choose another server');
 await page.locator('#ttsServerSelect').selectOption('__choose_server__');
 await expect(page.locator('.dash-server')).toBeVisible();
 expect(writes).toHaveLength(1);
});

async function settingsFixture(page,{profiles=true,settings={},capabilities={},options={}}={}){
 const config={autoread:true,readBots:false,textInVoice:false,antispam:true,translationEnabled:false,ttsChannelId:'123',defaultVoice:'amy',xsaid:true,autojoin:true,greetOnJoin:false,stayInCall:false,streakAnnounce:false,soundboard:true,votePromos:false,maxChars:600,ratePerMin:20,locale:'en',priorityRoleId:null,blockedRoleId:null};
 const meta={config,channelProfiles:[],capabilities:{channelProfiles:profiles,ttsChannelId:true,defaultVoice:true},options:{channels:[{id:'123',label:'#tts'}],voices:[{id:'amy',label:'Amy'}],locales:[{id:'en',label:'English'}],roles:[],voiceChannels:[]}};
 Object.assign(config,settings);Object.assign(meta.capabilities,capabilities);Object.assign(meta.options,options);
 const writes=[];let failNext=false;
 await page.addInitScript(()=>{sessionStorage.setItem('vozen.tts.lastGuild','999');sessionStorage.setItem('vozen.ecosystem.dtoken','fixture-token');sessionStorage.setItem('vozen.ecosystem.authexp',String(Date.now()+3600000));});
 await page.route('https://api.vozen.org/**',async route=>{
  const path=new URL(route.request().url()).pathname,method=route.request().method();
  let json={user:{id:'fixture',username:'Fixture'},plus:{active:false},pass:{active:false,servers:[]}};
  if(path==='/api/dashboard/guilds')json={guilds:[{id:'999',name:'Settings QA'}]};
  if(path==='/api/dashboard/guild/999'){
   if(method==='POST'){
    const patch=route.request().postDataJSON();writes.push(patch);
    if(failNext){failNext=false;await route.fulfill({status:500,json:{error:'unavailable'}});return;}
    Object.assign(config,patch);
   }json=meta;
  }
  if(path==='/api/dashboard/guild/999/profile/123'){
   if(method==='POST'){const patch=route.request().postDataJSON();writes.push({profile:patch});meta.channelProfiles=[{channelId:'123',...patch}];}
   if(method==='DELETE'){writes.push({deletedProfile:'123'});meta.channelProfiles=[];await route.fulfill({status:204});return;}
   json=meta;
  }
  await route.fulfill({json});
 });
 await page.route('https://static.cloudflareinsights.com/**',r=>r.fulfill({body:''}));
 return {writes,meta,fail:()=>{failNext=true;}};
}

test('a pending TTS profile save blocks duplicate actions and unlocks on failure', async ({page}) => {
 const {writes}=await settingsFixture(page);
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 let requests=0;
 await page.route('**/api/dashboard/guild/999/profile/123',async route=>{
  if(route.request().method()!=='POST'||requests++>0)return route.fallback();
  await gate;
  await route.fulfill({status:503,json:{error:'unavailable'}});
 });
 await page.goto('/dashboard.html#/profiles');
 const channel=page.locator('#dashProfileChannel'),save=page.locator('#dashProfileSave');
 const field=page.locator('[data-p=autoRead]');
 await expect(channel).toHaveValue('');
 await expect(save).toBeDisabled();
 await expect(field).toBeDisabled();
 await channel.selectOption('123');
 await field.selectOption('true');
 await save.click();
 try {
  await expect.poll(()=>requests).toBe(1);
  await expect(save).toBeDisabled();
  await expect(channel).toBeDisabled();
  await expect(field).toBeDisabled();
  await expect(page.locator('#dashProfileDelete')).toBeDisabled();
 } finally { release(); }
 await expect(channel).toBeEnabled();
 await expect(field).toHaveValue('true');
 await expect(save).toBeEnabled();
 await save.click();
 await expect(page.locator('#dashProfileStatus')).toContainText(/saved/i);
 expect(requests).toBe(2);
 expect(writes).toHaveLength(1);
});

test('Settings keeps drafts across keyboard, history, profile writes, failed saves and language changes',async({page})=>{
 const {writes,fail}=await settingsFixture(page);
 await page.goto('/dashboard.html#/reading');
 await expect(page.getByRole('tab',{name:'Reading & Voice'})).toHaveAttribute('aria-selected','true');
 await page.locator('[data-k=readBots]').check();
 await page.getByRole('tab',{name:'Community',exact:true}).click();
 await page.keyboard.press('ArrowRight');
 await expect(page.getByRole('tab',{name:'Channel Profiles'})).toBeFocused();
 await page.locator('#dashProfileChannel').selectOption('123');
 await page.locator('[data-p=autoRead]').selectOption('true');
 await page.locator('#dashProfileSave').click();
 await expect(page.locator('#dashProfileStatus')).toContainText(/saved/i);
 expect(writes).toHaveLength(1);expect(writes[0].profile.autoRead).toBe(true);
 await page.goBack();
 await expect(page.getByRole('tab',{name:'Community',exact:true})).toHaveAttribute('aria-selected','true');
 await page.goForward();
 await expect(page.locator('#dashProfileChannel')).toBeVisible();
 await page.locator('[data-p=autoRead]').selectOption('false');
 await page.locator('#dashSave').click();
 await expect(page.locator('#dashStatus')).toContainText(/saved/i);
 expect(writes[1]).toEqual({readBots:true});
 await expect(page.locator('[data-p=autoRead]')).toHaveValue('false');
 await page.getByRole('tab',{name:'Reading & Voice'}).click();
 await expect(page.locator('[data-k=readBots]')).toBeChecked();
 await page.locator('[data-k=autoread]').uncheck();
 fail();await page.locator('#dashSave').click();
 await expect(page.locator('#dashStatus')).toContainText(/couldn.t save/i);
 await expect(page.locator('[data-k=autoread]')).not.toBeChecked();
 await expect(page.locator('#dashSave')).toBeEnabled();
 await page.evaluate(()=>{localStorage.setItem('vozen.lang','pt');dispatchEvent(new Event('vozen:languagechange'));});
 await expect(page.locator('#dashRoot h1')).toHaveText('Definições');
 await expect(page.locator('[data-k=autoread]')).not.toBeChecked();
 await page.locator('#dashDiscard').click();
 await expect(page.locator('[data-k=autoread]')).toBeChecked();
 await page.locator('[data-settings-section=profiles]').click();
 await expect(page.locator('[data-p=autoRead]')).toHaveValue('false');
 await page.locator('#dashProfileDelete').click();
 await expect(page.locator('#dashProfileStatus')).toContainText(/guardad/i);
 await expect(page.locator('#dashProfileDelete')).toBeDisabled();
 expect(writes.at(-1)).toEqual({deletedProfile:'123'});
});

async function holdFirstSave(page,path=''){
 let release;const gate=new Promise(resolve=>{release=resolve;});const held={requests:0,release};
 await page.route('https://api.vozen.org/api/dashboard/guild/999'+path,async route=>{
  if(route.request().method()!=='GET'&&held.requests++===0)await gate;
  return route.fallback();
 });
 return held;
}

test('a change made during a pending settings save stays unsaved',async({page})=>{
 const {writes}=await settingsFixture(page);const held=await holdFirstSave(page);
 await page.goto('/dashboard.html#/reading');
 const save=page.locator('#dashSave'),status=page.locator('#dashStatus');
 await page.locator('[data-k=antispam]').uncheck();
 await save.click();
 await expect.poll(()=>held.requests).toBe(1);
 await page.locator('[data-k=readBots]').check();
 await expect(save).toBeDisabled();
 await expect(save).toHaveText('Saving…');
 await expect(page.locator('#dashDiscard')).toBeDisabled();
 held.release();
 await expect(save).toBeEnabled();
 await expect(page.locator('[data-k=readBots]')).toBeChecked();
 await expect(page.locator('[data-k=antispam]')).not.toBeChecked();
 await expect(status).toHaveText('');
 await save.click();
 await expect(status).toContainText(/saved/i);
 await expect(page.locator('[data-k=readBots]')).toBeChecked();
 expect(writes).toEqual([{antispam:false},{readBots:true}]);
});

test('choosing no channel during a pending settings save keeps both linked fields',async({page})=>{
 const {writes}=await settingsFixture(page);const held=await holdFirstSave(page);
 await page.goto('/dashboard.html#/reading');
 await page.locator('[data-k=antispam]').uncheck();
 await page.locator('#dashSave').click();
 await expect.poll(()=>held.requests).toBe(1);
 await page.locator('[data-k=ttsChannelId]').selectOption('');
 held.release();
 await expect(page.locator('#dashSave')).toHaveText('Save 2 changes');
 await expect(page.locator('[data-k=ttsChannelId]')).toHaveValue('');
 await expect(page.locator('[data-k=autoread]')).not.toBeChecked();
 expect(writes).toEqual([{antispam:false}]);
});

test('leaving Settings during a save still shows the saved settings on return',async({page})=>{
 await settingsFixture(page);const held=await holdFirstSave(page);
 await page.goto('/dashboard.html#/reading');
 await page.locator('[data-k=antispam]').uncheck();
 await page.locator('#dashSave').click();
 await expect.poll(()=>held.requests).toBe(1);
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[data-tts-view=overview]').click();
 await expect(page.locator('.tts-overview')).toBeVisible();
 const saved=page.waitForResponse(response=>response.url().endsWith('/guild/999')&&response.request().method()==='POST');
 held.release();await saved;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await page.locator('[data-tts-view=settings]').click();
 await expect(page.locator('[data-k=antispam]')).not.toBeChecked();
 await expect(page.locator('#dashSave')).toBeDisabled();
});

const twoChannels=[{id:'123',label:'#tts'},{id:'124',label:'#games'}];
for(const place of ['Overview','Settings','Settings with new edits'])test(`${place} opened during a settings save shows the saved channel when the answer arrives`,async({page})=>{
 const {writes}=await settingsFixture(page,{options:{channels:twoChannels}});const held=await holdFirstSave(page);
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/dashboard.html#/reading');
 const channel=page.locator('[data-k=ttsChannelId]'),bots=page.locator('[data-k=readBots]'),save=page.locator('#dashSave'),choices=page.locator('.tts-overview-choices');
 await channel.selectOption('124');
 await save.click();
 await expect.poll(()=>held.requests).toBe(1);
 await page.locator('[data-tts-view=overview]').click();
 await expect(choices).toContainText('#tts · Amy');
 if(place==='Overview'){
  held.release();
  await expect(choices).toContainText('#games · Amy');
  return;
 }
 await page.locator('[data-tts-view=settings]').click();
 await expect(channel).toHaveValue('123');
 if(place==='Settings'){
  held.release();
  await expect(channel).toHaveValue('124');
  await expect(save).toBeDisabled();
  return;
 }
 await bots.check();
 const saved=page.waitForResponse(response=>response.url().endsWith('/guild/999')&&response.request().method()==='POST');
 held.release();await saved;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(bots).toBeChecked();
 await expect(save).toHaveText('Save 1 change');
 await save.click();
 await expect(page.locator('#dashStatus')).toContainText(/saved/i);
 await expect(channel).toHaveValue('124');
 expect(writes).toEqual([{ttsChannelId:'124'},{readBots:true}]);
});

for(const action of ['saved','deleted'])for(const place of ['Overview','Channel Profiles'])test(`a channel override ${action} while ${place} is being opened is up to date there`,async({page})=>{
 const {meta}=await settingsFixture(page);const held=await holdFirstSave(page,'/profile/123');
 if(action==='deleted')meta.channelProfiles=[{channelId:'123',speed:1.5}];
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/dashboard.html#/profiles');
 const channel=page.locator('#dashProfileChannel'),speed=page.locator('[data-p=speed]'),remove=page.locator('#dashProfileDelete'),summary=page.locator('.tts-overview-choices');
 const [before,after]=action==='saved'?['','1.5']:['1.5',''];
 const count=value=>`Configured: ${value?1:0}`;
 await channel.selectOption('123');
 await expect(speed).toHaveValue(before);
 if(action==='saved'){await speed.fill('1.5');await page.locator('#dashProfileSave').click();}
 else await remove.click();
 await expect.poll(()=>held.requests).toBe(1);
 await page.locator('[data-tts-view=overview]').click();
 await expect(summary).toContainText(count(before));
 if(place==='Overview'){
  held.release();
  await expect(summary).toContainText(count(after));
  await page.locator('[data-tts-view=settings]').click();
  await page.getByRole('tab',{name:'Channel Profiles'}).click();
 }else{
  await page.locator('[data-tts-view=settings]').click();
  await page.getByRole('tab',{name:'Channel Profiles'}).click();
  await channel.selectOption('123');
  await expect(speed).toHaveValue(before);
  held.release();
  await expect(channel).toHaveValue('');
 }
 await channel.selectOption('123');
 await expect(speed).toHaveValue(after);
 if(after)await expect(remove).toBeEnabled();else await expect(remove).toBeDisabled();
});

test('a 401 during save keeps the edits and offers the login in another tab',async({page})=>{
 const {writes}=await settingsFixture(page);let expired=true;
 await page.route('https://api.vozen.org/api/dashboard/guild/999',route=>{
  if(route.request().method()!=='POST'||!expired)return route.fallback();
  expired=false;return route.fulfill({status:401,json:{error:'invalid_token'}});
 });
 await page.goto('/dashboard.html#/reading');
 await page.locator('[data-k=readBots]').check();
 await page.locator('#dashSave').click();
 const login=page.locator('#dashStatus').getByRole('link',{name:/login expired/i});
 await expect(login).toHaveAttribute('href','/account/');
 await expect(login).toHaveAttribute('target','_blank');
 await expect(page).toHaveURL(/\/dashboard(?:\.html)?#\/reading$/);
 await expect(page.locator('[data-k=readBots]')).toBeChecked();
 await expect(page.locator('#dashSave')).toHaveText('Save 1 change');
 await page.locator('#dashSave').click();
 await expect(page.locator('#dashStatus')).toContainText(/saved/i);
 expect(writes).toEqual([{readBots:true}]);
});

async function refuseWrites(page,path,...answers){
 await page.route('https://api.vozen.org/api/dashboard/guild/999'+path,route=>{
  if(route.request().method()==='GET'||!answers.length)return route.fallback();
  const [status,json]=answers.shift();return route.fulfill({status,json});
 });
}

test('Auto-read without a channel asks for a channel and sends nothing',async({page})=>{
 const {writes}=await settingsFixture(page,{settings:{ttsChannelId:null,autoread:false}});
 await page.goto('/dashboard.html#/reading');
 const channel=page.locator('[data-k=ttsChannelId]'),status=page.locator('#dashStatus');
 await page.locator('[data-k=autoread]').check();
 await page.getByRole('tab',{name:'Access & Limits'}).click();
 await page.locator('#dashSave').click();
 await expect(status).toHaveText('Choose a text channel first.');
 await expect(page.getByRole('tab',{name:'Reading & Voice'})).toHaveAttribute('aria-selected','true');
 await expect(channel).toBeFocused();
 await expect(page.locator('[data-k=autoread]')).toBeChecked();
 expect(writes).toEqual([]);
 await channel.selectOption('123');
 await page.locator('#dashSave').click();
 await expect(status).toContainText(/saved/i);
 expect(writes).toEqual([{autoread:true,ttsChannelId:'123'}]);
 await channel.selectOption('');
 await page.locator('[data-k=autoread]').check();
 await page.locator('#dashSave').click();
 await expect(status).toHaveText('Choose a text channel first.');
 expect(writes).toHaveLength(1);
});

test('Auto-read turned off by the server is not shown as saved when the channel list is missing',async({page})=>{
 const settings={ttsChannelId:null,autoread:false};
 await settingsFixture(page,{settings,capabilities:{ttsChannelId:false}});
 await refuseWrites(page,'',[200,{config:{...settings,maxChars:600,ratePerMin:20,locale:'en',priorityRoleId:null,blockedRoleId:null},capabilities:{},options:{}}]);
 await page.goto('/dashboard.html#/reading');
 await expect(page.locator('[data-k=ttsChannelId]')).toHaveCount(0);
 await page.locator('[data-k=autoread]').check();
 await page.locator('#dashSave').click();
 await expect(page.locator('#dashStatus')).toHaveText('Choose a text channel first.');
 await expect(page.locator('[data-k=autoread]')).not.toBeChecked();
});

test('equal roles explain the conflict',async({page})=>{
 await settingsFixture(page,{options:{roles:[{id:'1',label:'Helpers'},{id:'2',label:'Guests'}]}});
 const refused=[400,{error:'invalid_setting',field:'blockedRoleId'}];
 await refuseWrites(page,'',refused,refused,[429,{error:'rate_limited'}]);
 await page.goto('/dashboard.html#/limits');
 const save=page.locator('#dashSave'),status=page.locator('#dashStatus'),blocked=page.locator('[data-k=blockedRoleId]');
 await page.locator('[data-k=priorityRoleId]').selectOption('1');
 await blocked.selectOption('1');
 await page.getByRole('tab',{name:'Community',exact:true}).click();
 await save.click();
 await expect(status).toContainText(/must be different/);
 await expect(page.getByRole('tab',{name:'Access & Limits'})).toHaveAttribute('aria-selected','true');
 await expect(blocked).toBeFocused();
 await expect(blocked).toHaveValue('1');
 await blocked.selectOption('2');
 await save.click();
 await expect(status).toHaveText("Couldn't save — try again");
 await save.click();
 await expect(status).toHaveText('Too many requests. Wait a moment and try again.');
 await expect(save).toBeEnabled();
});

test('a saved role outside the list opens without changes and is not erased by another save',async({page})=>{
 const roles=[{id:'8',label:'8',unavailable:true},{id:'7',label:'7',unavailable:true},{id:'1',label:'Helpers'}];
 const {writes}=await settingsFixture(page,{settings:{priorityRoleId:'7',blockedRoleId:'8'},options:{roles}});
 await page.goto('/dashboard.html#/limits');
 const save=page.locator('#dashSave'),priority=page.locator('[data-k=priorityRoleId]'),blocked=page.locator('[data-k=blockedRoleId]');
 await expect(priority).toHaveValue('7');
 await expect(priority.locator('option:checked')).toHaveText('7 (role not available here)');
 await expect(blocked).toHaveValue('8');
 await expect(save).toBeDisabled();
 await priority.selectOption('1');
 await expect(save).toHaveText('Save 1 change');
 await page.locator('#dashDiscard').click();
 await expect(priority).toHaveValue('7');
 await expect(save).toBeDisabled();
 await page.locator('[data-k=maxChars]').fill('700');
 await save.click();
 await expect(page.locator('#dashStatus')).toContainText(/saved/i);
 expect(writes).toEqual([{maxChars:700}]);
 await expect(priority).toHaveValue('7');
 await blocked.selectOption('');
 await save.click();
 await expect.poll(()=>writes).toEqual([{maxChars:700},{blockedRoleId:null}]);
});

const booster={id:'7',label:'7',unavailable:true},helpers={id:'1',label:'Helpers'};
test('a role set in Discord while the page was open is not erased by the next saves',async({page})=>{
 // Two quick clicks after a smooth scroll can land while the page still moves; a person cannot do that.
 await page.emulateMedia({reducedMotion:'reduce'});
 const {writes,meta}=await settingsFixture(page,{options:{roles:[helpers]}});
 await page.goto('/dashboard.html#/limits');
 const save=page.locator('#dashSave'),status=page.locator('#dashStatus'),priority=page.locator('[data-k=priorityRoleId]'),limit=page.locator('[data-k=maxChars]');
 await expect(priority).toHaveValue('');
 meta.config.priorityRoleId='7';meta.options.roles=[booster,helpers];
 await limit.fill('700');
 await save.click();
 await expect(status).toContainText(/saved/i);
 await expect(priority).toHaveValue('7');
 await expect(priority.locator('option:checked')).toHaveText('7 (role not available here)');
 await expect(save).toBeDisabled();
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('vozen:languagechange')));
 await expect(priority).toHaveValue('7');
 await limit.fill('710');
 await save.click();
 await expect.poll(()=>writes).toEqual([{maxChars:700},{maxChars:710}]);
});

test('discarding a role chosen during a save goes back to the one set in Discord',async({page})=>{
 const {writes,meta}=await settingsFixture(page,{options:{roles:[helpers]}});const held=await holdFirstSave(page);
 await page.goto('/dashboard.html#/limits');
 const save=page.locator('#dashSave'),priority=page.locator('[data-k=priorityRoleId]');
 await expect(priority).toHaveValue('');
 meta.config.priorityRoleId='7';meta.options.roles=[booster,helpers];
 await page.locator('[data-k=maxChars]').fill('700');
 await save.click();
 await expect.poll(()=>held.requests).toBe(1);
 await priority.selectOption('1');
 held.release();
 await expect(save).toHaveText('Save 1 change');
 await page.locator('#dashDiscard').click();
 await expect(priority).toHaveValue('7');
 await expect(save).toBeDisabled();
 expect(writes).toEqual([{maxChars:700}]);
});

test('profile limit and expired session are explained',async({page})=>{
 const {writes}=await settingsFixture(page);
 await refuseWrites(page,'/profile/123',[400,{error:'invalid_profile',field:'limit'}],[401,{error:'invalid_token'}],[429,{error:'rate_limited'}],[400,{error:'invalid_profile',field:'speed'}]);
 await page.goto('/dashboard.html#/profiles');
 const save=page.locator('#dashProfileSave'),status=page.locator('#dashProfileStatus');
 await page.locator('#dashProfileChannel').selectOption('123');
 await page.locator('[data-p=autoRead]').selectOption('true');
 await save.click();
 await expect(status).toContainText('already has 25 channel overrides');
 await save.click();
 await expect(status.getByRole('link',{name:/login expired/i})).toHaveAttribute('href','/account/');
 await expect(page).toHaveURL(/#\/profiles$/);
 await save.click();
 await expect(status).toHaveText('Too many requests. Wait a moment and try again.');
 await save.click();
 await expect(status).toHaveText("Couldn't save — try again");
 await expect(page.locator('[data-p=autoRead]')).toHaveValue('true');
 expect(writes).toEqual([]);
 await save.click();
 await expect(status).toContainText(/saved/i);
 await refuseWrites(page,'/profile/123',[401,{error:'invalid_token'}]);
 await page.locator('#dashProfileDelete').click();
 await expect(status.getByRole('link',{name:/login expired/i})).toHaveCount(1);
 expect(writes).toHaveLength(1);
});

test('unsaved channel override asks before changing channel, view or server',async({page})=>{
 const {writes}=await settingsFixture(page,{options:{channels:[{id:'123',label:'#tts'},{id:'124',label:'#games'}]}});
 await page.route('https://api.vozen.org/api/dashboard/guilds',route=>route.fulfill({json:{guilds:[{id:'999',name:'Settings QA'},{id:'998',name:'Second server QA'}]}}));
 await page.goto('/dashboard.html#/profiles');
 const channel=page.locator('#dashProfileChannel'),field=page.locator('[data-p=autoRead]'),server=page.locator('#ttsServerSelect');
 const questions=[];let answer='dismiss';
 page.on('dialog',dialog=>{questions.push(dialog.message());void dialog[answer]();});
 await channel.selectOption('123');
 await field.selectOption('true');
 await expect(page.locator('#dashSave')).toBeDisabled();
 for(const other of ['124','']){
  await channel.selectOption(other);
  await expect(channel).toHaveValue('123');
  await expect(field).toHaveValue('true');
 }
 await page.locator('[data-tts-view=overview]').click();
 await expect(page.locator('[data-tts-view=settings]')).toHaveAttribute('aria-current','page');
 await server.selectOption('998');
 await expect(server).toHaveValue('999');
 expect(questions).toHaveLength(4);
 expect(questions[0]).toMatch(/unsaved changes/);
 await page.getByRole('tab',{name:'Community',exact:true}).click();
 await page.getByRole('tab',{name:'Channel Profiles'}).click();
 await expect(field).toHaveValue('true');
 expect(questions).toHaveLength(4);
 answer='accept';
 await channel.selectOption('124');
 await expect(field).toHaveValue('');
 await expect(channel).toHaveValue('124');
 await page.locator('[data-tts-view=overview]').click();
 await expect(page.locator('.tts-overview')).toBeVisible();
 expect(questions).toHaveLength(5);
 expect(writes).toEqual([]);
});

test('saving the override clears the warning',async({page})=>{
 const {writes}=await settingsFixture(page);
 const questions=[];page.on('dialog',dialog=>{questions.push(dialog.message());void dialog.dismiss();});
 await page.goto('/dashboard.html#/profiles');
 const channel=page.locator('#dashProfileChannel'),field=page.locator('[data-p=autoRead]'),status=page.locator('#dashProfileStatus');
 for(const button of ['#dashProfileSave','#dashProfileDelete']){
  await channel.selectOption('123');
  await field.selectOption(button==='#dashProfileSave'?'true':'false');
  await page.locator(button).click();
  await expect(status).toContainText(/saved/i);
  await page.locator('[data-tts-view=overview]').click();
  await expect(page.locator('.tts-overview')).toBeVisible();
  await page.locator('[data-tts-view=settings]').click();
  await page.getByRole('tab',{name:'Channel Profiles'}).click();
 }
 expect(questions).toEqual([]);
 expect(writes).toHaveLength(2);
});

for (const status of [401, 403, 503, 'network']) {
  test(`TTS settings ignore a late ${status} save failure after changing servers`, async ({ page }) => {
    const {writes} = await settingsFixture(page);
    await page.route('https://api.vozen.org/api/dashboard/guilds', route => route.fulfill({
      json: {guilds: [{id:'999',name:'Settings QA'}, {id:'998',name:'Second server QA'}]},
    }));
    await page.route('https://api.vozen.org/api/dashboard/guild/998', route => route.fulfill({
      json: {config: {maxChars:420,ratePerMin:12,locale:'en',ttsChannelId:null,
        defaultVoice:'',priorityRoleId:null,blockedRoleId:null}, capabilities:{},
        options:{channels:[],voices:[],roles:[]}},
    }));
    let finishSave;
    const pendingSave = new Promise(resolve => { finishSave = resolve; });
    const originalEndpoint = 'https://api.vozen.org/api/dashboard/guild/999';
    await page.route(originalEndpoint, async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      await pendingSave;
      if (status === 'network') return route.abort('failed');
      return route.fulfill({status, json:{error:'fixture failure'}});
    });

    await page.goto('/dashboard.html#/settings/limits');
    const limit = page.locator('[data-k=maxChars]');
    const selector = page.locator('#ttsServerSelect');
    await expect(limit).toHaveValue('600');
    await limit.fill('610');
    const originalWrite = page.waitForRequest(request => request.url() === originalEndpoint && request.method() === 'POST');
    await page.locator('#dashSave').click();
    expect((await originalWrite).postDataJSON()).toEqual({maxChars:610});
    page.once('dialog', dialog => dialog.accept());
    await selector.selectOption('998');
    await expect(limit).toHaveValue('420');

    const completed = status === 'network'
      ? page.waitForEvent('requestfailed', {predicate:request => request.url() === originalEndpoint})
      : page.waitForResponse(response => response.url() === originalEndpoint && response.request().method() === 'POST');
    finishSave();
    await completed;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(selector).toHaveValue('998');
    await expect(limit).toHaveValue('420');
    await expect(page.locator('#dashSave')).toBeDisabled();
    const unexpectedDialogs = [];
    page.on('dialog', dialog => { unexpectedDialogs.push(dialog.type()); void dialog.accept(); });
    await selector.selectOption('999');
    await expect(limit).toHaveValue('600');
    expect(unexpectedDialogs).toEqual([]);
    expect(writes).toEqual([]);
  });
}

for(const section of ['reading','community','profiles','limits'])test(`Legacy ${section} links restore the selected server and section`,async({page})=>{
 const {writes}=await settingsFixture(page);
 await page.goto('/dashboard.html#/'+section);
 await expect(page.locator('[data-settings-section='+section+']')).toHaveAttribute('aria-selected','true');
 await page.reload();
 await expect(page.locator('[data-settings-panel='+section+']')).toBeVisible();
 await expect(page.locator('#ttsServerSelect')).toHaveValue('999');
 expect(writes).toEqual([]);
});

test('Settings hides unsupported channel profiles and preserves the exit guard',async({page})=>{
 await settingsFixture(page,{profiles:false});
 await page.goto('/dashboard.html#/profiles');
 await expect(page.getByRole('tab')).toHaveCount(3);
 await expect(page.locator('[data-settings-panel=reading]')).toBeVisible();
 await page.locator('[data-k=readBots]').check();
 page.once('dialog',dialog=>dialog.dismiss());
 await page.locator('[data-tts-view=overview]').click();
 await expect(page.locator('[data-k=readBots]')).toBeChecked();
 await expect(page.locator('[data-tts-view=settings]')).toHaveAttribute('aria-current','page');
});

test('Rejecting browser Back keeps the edited Settings section and its URL',async({page})=>{
 await settingsFixture(page);
 await page.goto('/dashboard.html');
 await page.locator('[data-tts-view=settings]').click();
 await page.getByRole('tab',{name:'Access & Limits'}).click();
 await page.locator('[data-k=maxChars]').fill('700');
 page.once('dialog',dialog=>dialog.dismiss());
 await page.evaluate(()=>history.go(-2));
 await expect(page).toHaveURL(/#\/settings\/limits$/);
 await expect(page.getByRole('tab',{name:'Access & Limits'})).toHaveAttribute('aria-selected','true');
 await expect(page.locator('[data-k=maxChars]')).toHaveValue('700');
});
