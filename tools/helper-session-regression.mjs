const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const browser = await chromium.launch();
const base = process.env.HELPER_TEST_URL || 'http://127.0.0.1:5179/panel/helper-tracker/';
try {
  for (const scenario of ['settings-layout-desktop','settings-layout-mobile','signed-out-return','signed-in-new-tab','signed-in-other-account','features-fail-then-recover','quota-fail','installed-second-server','delayed-session', 'remember-server', 'legacy-bearer', 'retry-detail', 'missing-schema', 'stale-detail', 'uncertain-switch', 'free-card', 'retry-resources', 'wrong-guild-resources', 'stale-resources', 'simulation-demo', 'simulation-pt', 'channel-create', 'channel-error', 'channel-wrong-guild', 'channel-switch', 'channel-no-permissions', 'channel-mobile', 'channel-pt', 'channel-one-click', 'multiple-resources', 'multiple-mobile', 'multiple-keyboard', 'fields-visible', 'channel-permission-error', 'autosave-suggestions', 'autosave-rapid', 'autosave-failure', 'autosave-conflict', 'autosave-navigation', 'autosave-guild', 'autosave-validation', 'autosave-discard', 'autosave-history', 'autosave-idle', 'autosave-signed-out', 'uncertain-switch-offline', 'social-test-once', 'social-test-failure']) {
    if (process.env.HELPER_SCENARIO && !scenario.startsWith(process.env.HELPER_SCENARIO)) continue;
    const page = await browser.newPage();
    let ready = false, guild = 'a', earlyReads = 0, detailReads = 0, switches = 0;
    let savedConfig;
    let savedEnabled = true, revision = 1;
    const writes = [];
    let youtubeSubs = [], deliveries = 0;
    let expired = false, exchanges = 0;
    let featureReads = 0, quotaDown = scenario === 'quota-fail';
    const accountToken = 'synthetic-account-token-0000000000000000';
    const signIn = token => localStorage.setItem('vozen.ecosystem.auth.v2',JSON.stringify({version:2,token,expiresAt:Date.now() + 3_600_000}));
    const autosaveScenario = scenario.startsWith('autosave-');
    const saved = async () => page.locator('.header-state').filter({hasText:/Saved automatically|Guardado automaticamente/}).waitFor();
    let contextReads = 0;
    let simulationReads = 0;
    let simulatedConfig;
    let channelCreates = 0;
    const channelScenario = scenario.startsWith('channel-');
    const multipleScenario = scenario.startsWith('multiple-');
    const resourceScenario = scenario.endsWith('resources');
    const simulationScenario = scenario.startsWith('simulation-');
    const starboard = scenario.startsWith('settings-layout') || resourceScenario || simulationScenario || channelScenario || multipleScenario;
    const socialScenario = scenario.startsWith('social-');
    const feature = socialScenario ? {key:'social.youtube',label:'YouTube',category:'social',available:true,enabled:true,premium_required:true,premium_unlocked:true} : {key:autosaveScenario ? 'community.suggestions' : starboard ? 'community.starboard' : 'community.levels',label:autosaveScenario ? 'Suggestions' : starboard ? 'Starboard' : 'Levels & XP',category:'community',available:true,enabled:true};
    if (scenario === 'simulation-pt' || scenario === 'channel-pt' || (scenario === 'free-card' && process.env.HELPER_CARD_LOCALE === 'pt')) await page.addInitScript(() => localStorage.setItem('vozen.lang','pt'));
    if (scenario === 'free-card' && process.env.HELPER_CARD_MOBILE) await page.setViewportSize({width:390,height:844});
    if (scenario === 'settings-layout-mobile' || scenario === 'channel-mobile' || scenario === 'multiple-mobile') await page.setViewportSize({width:390,height:844});
    if (scenario === 'simulation-video') await page.emulateMedia({reducedMotion:'reduce'});
    if (scenario === 'simulation-timeout') await page.addInitScript(() => {
      const original = window.setTimeout;
      window.setTimeout = (callback, delay, ...args) => original(callback, delay === 20000 ? 200 : delay, ...args);
    });
    if (scenario === 'simulation-media-error') await page.route('**/feature-demos/*.gif', route => route.fulfill({status:404,body:''}));
    if (scenario === 'legacy-bearer') await page.addInitScript(() => {
      if (!sessionStorage.getItem('qa-seeded')) {
        sessionStorage.setItem('qa-seeded','1');
        sessionStorage.setItem('vh_session_bearer','legacy-test-session-token-00000000000000');
      }
    });
    if (scenario === 'autosave-idle' || scenario === 'signed-in-new-tab') await page.addInitScript(signIn,accountToken);
    if (scenario === 'signed-in-other-account') await page.addInitScript(token => {
      const profile = username => JSON.stringify({user:{id:'1',username}});
      localStorage.setItem('vozen.ecosystem.auth.v2',JSON.stringify({version:2,token,expiresAt:Date.now() + 3_600_000,nav:profile('New account')}));
      sessionStorage.setItem('vozen.ecosystem.dtoken','synthetic-old-account-token-000000000000');
      sessionStorage.setItem('vozen.navuser',profile('Old account'));
    },accountToken);
    if (scenario.startsWith('signed-')) {
      expired = true;
      await page.route('**/account/', route => route.fulfill({contentType:'text/html',body:'<h1>Account</h1>'}));
    }
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname.replace(/^.*?(?=\/api\/)/, '');
      let value = {};
      if (expired && path !== '/api/session/vozen') { await route.fulfill({status:401,json:{code:'unauthenticated',message:'unauthenticated'}}); return; }
      if ((path === '/api/config/features' && ++featureReads === 1 && scenario === 'features-fail-then-recover') || (path === '/api/quotas' && quotaDown)) {
        await route.fulfill({status:503,json:{code:'temporary_failure'}}); return;
      }
      if (path === '/api/session/vozen') {
        exchanges++;
        assert.deepEqual(route.request().postDataJSON(),{token:accountToken});
        expired = false; guild = 'b'; value = {ok:true}; // A new session starts on another server.
      } else if (path === '/api/me') {
        if (scenario === 'uncertain-switch-offline' && switches > 0) { await route.fulfill({status:503,json:{code:'temporary_failure'}}); return; }
        assert.ok(!(guild === 'b' && route.request().headers().authorization), 'old bearer must not override the rotated cookie');
        ready = false;
        await new Promise(resolve => setTimeout(resolve, 300));
        ready = true; value = {id:'qa-user',guildId:guild,dbOk:true};
      } else if (path === '/api/guilds') value = {guilds:[{id:'a',name:'Alpha',canManage:true},{id:'b',name:'Beta',canManage:true}]};
      else if (path === '/api/guild-context') {
        contextReads++;
        if (scenario === 'retry-resources' && contextReads === 1) {
          await route.fulfill({status:503,json:{code:'temporary_failure'}}); return;
        }
        value = {guildId:scenario === 'wrong-guild-resources' && contextReads === 1 ? 'b' : guild,
          name:'Alpha',permissions:'8',channels:[{id:`${guild}-starboard`,name:'starboard',type:'text'}],roles:[],
          hierarchy:{known:true},capabilities:{channelSelectors:!(scenario === 'stale-resources' && contextReads === 1),roleSelectors:true,permissionPreflight:true},
          stale:scenario === 'stale-resources' && contextReads === 1};
        if (channelScenario) Object.assign(value,{bot:{available:true,permissions:scenario === 'channel-no-permissions' ? '2048' : '8'},roles:[{id:'mod',name:'Moderator',permissions:'8192'},{id:'member',name:'Member',permissions:'2048'}]});
        if (multipleScenario) Object.assign(value,{bot:{available:true,permissions:'8'},
          channels:[{id:'a-starboard',name:'starboard',type:'text'},{id:'first',name:'general',type:'text'},{id:'second',name:'off-topic',type:'text'},{id:'third',name:'photos',type:'text'}],
          roles:[{id:'high',name:'Green',manageable:false},{id:'managed',name:'Muted',managed:true,manageable:false},{id:'low',name:'Member',manageable:true}]});
      }
      else if (path === '/api/starboard/channel') {
        channelCreates++;
        const body = route.request().postDataJSON();
        assert.deepEqual(body,{name:'starboard',moderatorRoleIds:scenario === 'channel-one-click' ? [] : ['mod']});
        assert.equal(route.request().method(),'POST');
        const requestedGuild = guild;
        await new Promise(resolve => setTimeout(resolve, scenario === 'channel-switch' ? 1500 : 350));
        if (scenario === 'channel-error') { await route.fulfill({status:409,json:{code:'starboard_channel_name_exists'}}); return; }
        if (scenario === 'channel-permission-error') { await route.fulfill({status:403,json:{code:'starboard_bot_permissions_required',message:'starboard_bot_permissions_required',requestId:null}}); return; }
        value = {guildId:scenario === 'channel-wrong-guild' ? 'b' : requestedGuild,channel:{id:`${requestedGuild}-created`,name:'starboard',type:0},reused:false};
      }
      else if (path === '/api/session/switch') {
        switches++;
        if (scenario === 'uncertain-switch-offline') { await route.fulfill({status:503,json:{code:'lost_response'}}); return; }
        guild = route.request().postDataJSON().guild_id;
        if (scenario === 'uncertain-switch') { await route.fulfill({status:503,json:{code:'lost_response'}}); return; }
        value = {ok:true,guildId:guild};
      } else if (path === '/api/config/features') value = {guildId:guild,features:[feature,...(scenario === 'free-card' && process.env.HELPER_CARD_PREMIUM ? [{key:'studio.rank_card',premium_unlocked:true}] : [])]};
      else if (path === `/api/config/features/${feature.key}`) {
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          writes.push({guild, ...body});
          if (['autosave-conflict','autosave-discard','autosave-history'].includes(scenario) || (scenario === 'autosave-failure' && writes.length === 1)) {
            await route.fulfill({status:scenario === 'autosave-failure' ? 503 : 409,json:scenario === 'autosave-failure' ? {code:'temporary_failure'} : {code:'feature_revision_conflict',message:'feature_revision_conflict'}}); return;
          }
          assert.equal(body.expected_revision,revision,'each write must use the confirmed revision');
          if (autosaveScenario) await new Promise(resolve => setTimeout(resolve,300));
          savedConfig = body.config; savedEnabled = body.enabled; revision++;
          if (socialScenario) youtubeSubs = [{id:7,sourceChannelId:body.config.sourceChannelId,targetChannelId:body.config.targetChannelId,messageTemplate:body.config.messageTemplate,mention:body.config.mention,enabled:body.enabled,intervalSeconds:body.config.intervalSeconds,nextPollAt:0,failureCount:0}];
        }
        detailReads++;
        const number = detailReads;
        if (!ready) { earlyReads++; await route.fulfill({status:401,json:{code:'session_not_ready'}}); return; }
        if (scenario === 'retry-detail' && detailReads === 1) { await route.fulfill({status:503,json:{code:'temporary_failure'}}); return; }
        if (scenario === 'stale-detail' && number === 1) await new Promise(resolve => setTimeout(resolve, 600));
        value = {...feature,guildId:guild,enabled:savedEnabled,config:savedConfig ?? {bannerEnabled:false,xpMin:(guild === 'b' || (scenario === 'stale-detail' && number > 1)) ? 42 : 15},defaults:{},schema:{sections:[{title:'XP progression',fields:[{key:'xpMin',label:'Minimum XP',kind:'number'}]}]},revision};
        if (starboard) value = {...feature,guildId:guild,enabled:savedEnabled,config:savedConfig ?? {channel:'a-starboard',threshold:3,emoji:'⭐'},defaults:{},schema:{sections:[{title:'Starboard',fields:[{key:'channel',label:'Default channel',kind:'channel'},{key:'threshold',label:'Required reactions',kind:'number',min:1,max:100},{key:'emoji',label:'Highlight emoji',kind:'text'}]}]},revision};
        if (autosaveScenario) value = {...feature,guildId:guild,enabled:savedEnabled,config:savedConfig ?? {channel:'a-starboard',voteMode:'up_down',anonymous:false,cooldownHours:24,requiredRole:'',staffChannel:''},schema:{sections:[{title:'Suggestion intake',fields:[{key:'channel',label:'Suggestion channel',kind:'channel'},{key:'voteMode',label:'Voting mode',kind:'select',options:[['up_down','Support / against'],['up_only','Support only']]},{key:'anonymous',label:'Hide author in the public message',kind:'toggle'}]},{title:'Moderation',fields:[{key:'cooldownHours',label:'Cooldown per member (hours)',kind:'number',min:0,max:720,advanced:true},{key:'requiredRole',label:'Required role (optional)',kind:'role',advanced:true},{key:'staffChannel',label:'Staff notification channel (optional)',kind:'channel',advanced:true}]}]},revision};
        if (socialScenario) value = {...feature,guildId:guild,enabled:savedEnabled,revision,defaults:{},config:savedConfig ?? {sourceChannelId:'',intervalSeconds:300,targetChannelId:'a-starboard',messageTemplate:'New video: {title}',mention:''},schema:{sections:[{title:'YouTube',fields:[{key:'sourceChannelId',label:'YouTube channel ID',kind:'text'},{key:'intervalSeconds',label:'Check interval',kind:'number'},{key:'targetChannelId',label:'Discord channel',kind:'channel'},{key:'messageTemplate',label:'Message',kind:'text'},{key:'mention',label:'Mention',kind:'text'}]}]}};
        if (scenario.startsWith('settings-layout'))value.defaults={channel:'a-starboard',threshold:1,emoji:'⭐'};
        if (multipleScenario) {
          value.config = savedConfig ?? {...value.config,ignoredChannels:[],ignoredRoles:[]};
          value.schema.sections[0].fields.push({key:'allowSelfStar',label:'Allow the author reaction',kind:'toggle',advanced:true},{key:'includeImages',label:'Include images',kind:'toggle',advanced:true},{key:'ignoredChannels',label:'Channels ignored',kind:'channels',advanced:true},{key:'ignoredRoles',label:'Roles ignored',kind:'roles',advanced:true},{key:'autoRole',label:'Initial role',kind:'role',advanced:true});
        }
        if (scenario === 'fields-visible') value.schema.sections[0].fields.push({key:'cooldown',label:'Cooldown',kind:'number',advanced:true});
        if (scenario === 'missing-schema' && number === 1) delete value.schema;
      } else if (path === `/api/config/features/${feature.key}/simulate`) {
        simulationReads++;
        simulatedConfig = route.request().postDataJSON().config;
        assert.equal(route.request().method(),'POST');
        if (scenario === 'simulation-failure' && simulationReads === 1) { await route.fulfill({status:503,json:{code:'unavailable'}}); return; }
        if (scenario === 'simulation-close' || scenario === 'simulation-route-change' || scenario === 'simulation-timeout') await new Promise(resolve => setTimeout(resolve, 700));
        value = {ok:true,key:scenario === 'simulation-mismatch' ? 'community.levels' : feature.key,
          result:{would_apply:scenario !== 'simulation-invalid',effects:['Technical QA effect'],issues:scenario === 'simulation-invalid' ? [{severity:'error',message:'Select a channel'}] : []}};
      } else if (path.endsWith('/preflight')) value = {guildId:guild,ok:scenario !== 'autosave-validation',issues:scenario === 'autosave-validation' ? [{path:'cooldownHours',code:'out_of_range',message:'O valor tem de estar entre 0 e 720.',severity:'error'}] : []};
      else if (path === '/api/stats') value = {guildId:guild,totalCases:0};
      else if (path === '/api/cases') value = {cases:[]};
      else if (path === '/api/audit') value = {events:[]};
      else if (path === '/api/activity') value = {activity:[]};
      else if (path === '/api/quotas') value = {plan:scenario === 'quota-fail' ? 'Plus' : 'Free',limits:{},usage:{}};
      else if (path === '/api/studio/rank-card') value = {guildId:guild,config:{font:'system',primary_color:'#8EE5D2',text_color:'#F4F7FB',background_color:'#101725',overlay_opacity:0.36,background_preset:null,background_url:null,background_data:null,avatar_ring_color:'#8EE5D2',avatar_ring_width:4}};
      else if (path === '/api/config/youtube') value = {guildId:guild,subscriptions:youtubeSubs};
      else if (path === '/api/config/youtube/7/test') {
        assert.equal(route.request().method(),'POST');
        deliveries++;
        await new Promise(resolve => setTimeout(resolve,400));
        if (scenario === 'social-test-failure') { await route.fulfill({status:503,json:{code:'youtube_unavailable',message:'youtube_unavailable'}}); return; }
        value = {provider:'youtube',subscriptionId:7,delivered:true,testedAt:1};
      }
      else { await route.fulfill({status:503,json:{}}); return; }
      await route.fulfill({json:value});
    });
    if (scenario === 'installed-second-server') {
      const saved = () => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('vh_last_guild_')).map(([,value]) => value));
      const server = page.getByRole('combobox',{name:'Current server'});
      await page.goto(base);
      await server.waitFor();
      assert.deepEqual(await saved(),['a']);
      guild = 'b'; // The install callback signs the person in on the new server.
      await page.goto(new URL('/panel/helper-tracker/?installed=1',base).href);
      await page.getByRole('status').filter({hasText:'Helper was added to Beta.'}).waitFor();
      assert.equal(await server.inputValue(),'b');
      assert.equal(switches,0,'the panel stays on the server that was just added');
      assert.deepEqual(await saved(),['b']);
      assert.equal(new URL(page.url()).search,'');
      await page.reload();
      await server.waitFor();
      assert.equal(await page.getByText('Helper was added to Beta.').count(),0,'the notice is shown once');
      console.log(`PASS ${scenario}`); await page.close(); continue;
    }
    if (scenario === 'features-fail-then-recover') {
      await page.goto(`${base}#/features`);
      const cards = page.locator('.feature-grid article');
      await cards.nth(1).waitFor(); // The placeholder lists every feature as unavailable.
      await page.evaluate(() => { window.sameDocument = true; });
      await page.waitForFunction(() => document.querySelectorAll('.feature-grid article').length === 1);
      await cards.getByRole('button',{name:'Configure',exact:true}).waitFor();
      assert.equal(featureReads,2);
      assert.equal(await page.evaluate(() => window.sameDocument),true,'the features recover without reloading the page');
      assert.equal(await page.getByRole('button',{name:'Try again',exact:true}).count(),0);
      console.log(`PASS ${scenario}`); await page.close(); continue;
    }
    if (scenario === 'quota-fail') {
      await page.goto(`${base}#/`);
      const plan = page.locator('.vozen-overview__metrics div').filter({hasText:'Current plan'}).locator('dd');
      const card = page.getByRole('status').filter({hasText:'Some information about this server could not be loaded.'});
      await card.waitFor();
      assert.equal(await plan.innerText(),'Unavailable','an unknown plan is never called Free');
      quotaDown = false;
      await card.getByRole('button',{name:'Try again',exact:true}).click();
      await page.waitForFunction(() => [...document.querySelectorAll('.vozen-overview__metrics dd')].some(value => value.textContent === 'Plus'));
      await card.waitFor({state:'hidden'});
      assert.equal(featureReads,1,'only the failed part is read again');
      console.log(`PASS ${scenario}`); await page.close(); continue;
    }
    await page.goto(`${base}#/config/${feature.key}`);
    if (scenario.startsWith('signed-')) {
      const field = page.getByRole('spinbutton',{name:'XP minimum by message',exact:true});
      if (scenario === 'signed-out-return') {
        await page.getByRole('heading',{name:'Account',exact:true}).waitFor();
        assert.equal(exchanges,0);
        const back = await page.evaluate(() => sessionStorage.getItem('vozen.returnTo'));
        assert.equal(back,'/panel/levels/','the account page knows where to return');
        expired = false;
        await page.goto(new URL(back,base).href);
        await field.waitFor();
      } else {
        await field.waitFor();
        assert.equal(exchanges,1,'a signed-in account opens the panel without a second sign-in');
        assert.ok(!new URL(page.url()).pathname.startsWith('/account'));
        if (scenario === 'signed-in-other-account') {
          await page.locator('.nav__login').filter({hasText:'New account'}).waitFor();
          assert.equal(await page.evaluate(() => sessionStorage.getItem('vozen.ecosystem.dtoken')),null,'the account page must not sign the old account in again');
        }
      }
      console.log(`PASS ${scenario}`); await page.close(); continue;
    }
    if (scenario.startsWith('settings-layout')) {
      await page.getByLabel('Product',{exact:true}).waitFor();
      await page.evaluate(()=>document.fonts.ready);
      for(const control of await page.locator('.workspace-sidebar select').all()){
        assert.equal(await control.evaluate(el=>getComputedStyle(el).alignItems),'center');
        assert.equal(await control.evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
        assert.equal(await control.evaluate(el=>getComputedStyle(el).paddingRight),'12px');
      }
      assert.ok(await page.getByLabel('Product',{exact:true}).evaluate(el=>{const s=getComputedStyle(el),c=document.createElement('canvas').getContext('2d');c.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;return c.measureText(el.selectedOptions[0].text).width+parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+24<=el.clientWidth;}),'Helper product label fits on one line');
      const activation=page.locator('.spam-activation');await activation.getByRole('checkbox').waitFor();
      assert.equal(await page.locator('.detail-intro').count(),0);
      assert.equal(await activation.locator('input[type=checkbox]').isChecked(),true);
      assert.equal(writes.length,0);
      if(scenario.endsWith('mobile')){await page.getByRole('button',{name:'Sections',exact:true}).click();await page.keyboard.press('Escape');assert.equal(await page.getByRole('button',{name:'Sections',exact:true}).getAttribute('aria-expanded'),'false');}
      if(scenario.endsWith('mobile'))assert.ok((await page.locator('.panel-main').boundingBox()).y<=240,'compact mobile navigation');
      page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Restore defaults',exact:true}).click();
      await page.waitForFunction(()=>[...document.querySelectorAll('.header-state')].some(e=>e.textContent.includes('Saved automatically')));
      assert.equal(savedConfig.threshold,1);assert.equal(savedEnabled,true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await mkdir('output/playwright',{recursive:true});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`output/playwright/${scenario}.png`,fullPage:true});
      console.log(`PASS ${scenario}`);await page.close();continue;
    }
    if (socialScenario) {
      await page.getByRole('textbox').first().fill('UC1234567890123456789012');
      const test = page.getByRole('button',{name:'Send a test to Discord',exact:true});
      await saved();
      assert.equal(youtubeSubs.length,1,'the first save creates the subscription');
      await test.dblclick();
      if (scenario === 'social-test-once') {
        await page.getByRole('status').filter({hasText:'Test message sent to the configured Discord channel. The YouTube cursor was not changed.'}).waitFor();
        assert.equal(deliveries,1,'a double click sends one real test');
        // Happy path: once the first test finished, a single click sends exactly one more.
        await test.click();
        for (let i = 0; i < 40 && deliveries < 2; i++) await new Promise(resolve => setTimeout(resolve,100));
        await new Promise(resolve => setTimeout(resolve,500));
        assert.equal(deliveries,2,'a single click sends exactly one test');
      } else {
        await page.getByRole('status').filter({hasText:'Could not send the YouTube test. Check the channel ID and the server credentials.'}).waitFor();
        assert.equal(deliveries,1);
      }
      console.log(`PASS ${scenario}`); await page.close(); continue;
    }
    if (autosaveScenario) {
      const cooldown = page.getByRole('spinbutton',{name:/Cooldown per member/});
      const showTab = async index => { const tab = page.locator('.feature-settings [role=tab]').nth(index); await tab.waitFor(); await tab.click(); };
      await showTab(1);
      await cooldown.waitFor();
      assert.equal(writes.length,0,'loading never saves defaults');
      assert.equal(await page.getByRole('button',{name:'Save changes',exact:true}).count(),0);
      assert.equal(await page.getByRole('button',{name:'Discard',exact:true}).count(),0);
      if (scenario === 'autosave-suggestions') {
        await showTab(0);
        await page.getByRole('combobox',{name:/Voting mode/}).selectOption('up_only');
        await saved();
        assert.equal(savedConfig.voteMode,'up_only');
        await page.getByRole('checkbox',{name:'Hide author in the public message',exact:true}).click();
        await saved();
        assert.equal(savedConfig.anonymous,true);
        const active = page.locator('.spam-activation input[type=checkbox]');
        await active.uncheck(); await saved(); assert.equal(savedEnabled,false);
        await page.reload();
        await showTab(1);
        await cooldown.waitFor();
        assert.equal(await active.isChecked(),false);
        await showTab(0);
        assert.equal(await page.getByRole('combobox',{name:/Voting mode/}).inputValue(),'up_only');
        await mkdir('output/playwright',{recursive:true});
        await page.screenshot({path:'output/playwright/autosave-suggestions.png',fullPage:true});
      } else if (scenario === 'autosave-failure') {
        await cooldown.fill('7');
        await page.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
        assert.equal(await cooldown.inputValue(),'7');
        await new Promise(resolve => setTimeout(resolve,450));
        assert.equal(writes.length,1,'no blind retry loop');
        await Promise.all([page.waitForResponse(response => response.request().method() === 'PUT'),page.getByRole('button',{name:'Try again',exact:true}).click()]);
        await saved(); assert.equal(savedConfig.cooldownHours,7);
        assert.equal(writes[1].expected_revision,1);
      } else if (scenario === 'autosave-conflict') {
        await cooldown.fill('7');
        await page.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
        await new Promise(resolve => setTimeout(resolve,450));
        assert.equal(writes.length,1,'no blind retry loop');
        assert.equal(await page.getByRole('button',{name:'Try again',exact:true}).count(),0,'a conflict cannot succeed by resending');
        await page.getByRole('button',{name:'Reload latest settings',exact:true}).click();
        // The detail remounts on the first tab, like after page.reload() in autosave-suggestions.
        await showTab(1);
        await cooldown.waitFor();
        await page.waitForFunction(() => [...document.querySelectorAll('input[type=number]')].some(input => input.value === '24'));
        assert.equal(await cooldown.inputValue(),'24');
        assert.equal(await page.getByRole('alert').filter({hasText:'Could not save'}).count(),0);
        assert.equal(writes.length,1,'reloading never writes');
      } else if (scenario === 'autosave-discard') {
        await cooldown.fill('7');
        await page.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
        await page.getByRole('button',{name:'← Back to features',exact:true}).click();
        await new Promise(resolve => setTimeout(resolve,500));
        assert.equal(await cooldown.isVisible(),true,'a failed draft blocks navigation');
        await page.getByRole('button',{name:'Discard my changes',exact:true}).click();
        await page.waitForFunction(() => location.pathname === '/panel/features/');
        assert.equal(writes.length,1,'discarding never writes');
      } else if (scenario === 'autosave-history') {
        const detailPath = new URL(page.url()).pathname;
        await page.getByRole('button',{name:'← Back to features',exact:true}).click();
        await page.waitForFunction(() => location.pathname === '/panel/features/');
        await page.goBack();
        await showTab(1);
        await cooldown.fill('7');
        await page.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
        const lengthBefore = await page.evaluate(() => history.length);
        await page.goForward();
        await page.waitForFunction(path => location.pathname === path, detailPath);
        assert.equal(await cooldown.isVisible(),true,'a failed draft keeps the form');
        assert.equal(await page.evaluate(() => history.length),lengthBefore + 1,'the forward entry is kept, not overwritten');
        await page.getByRole('button',{name:'Discard my changes',exact:true}).click();
        await page.waitForFunction(() => location.pathname === '/panel/features/');
      } else if (scenario === 'autosave-idle') {
        for (const [index,hours] of [7,8].entries()) {
          expired = true;
          await Promise.all([page.waitForResponse(response => response.request().method() === 'PUT' && response.ok()),cooldown.fill(String(hours))]);
          await saved();
          assert.equal(savedConfig.cooldownHours,hours);
          assert.equal(exchanges,index + 1,'each expiry is renewed once');
        }
        assert.ok(writes.every(write => write.guild === 'a'),'the session returns to the displayed server before saving');
        assert.equal(await page.getByRole('alert').filter({hasText:'Could not save'}).count(),0);
      } else if (scenario === 'autosave-signed-out') {
        expired = true;
        await cooldown.fill('7');
        await page.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
        assert.equal(exchanges,0,'a signed-out account is not used again');
        assert.equal(await page.getByRole('button',{name:'Try again',exact:true}).count(),0,'resending cannot work before signing in');
        const link = page.getByRole('link',{name:'Sign in again',exact:true});
        assert.equal(await link.getAttribute('target'),'_blank','signing in must not leave the unsaved form');
        await link.evaluate(element => element.addEventListener('click',event => event.preventDefault()));
        await link.click();
        await page.evaluate(signIn,accountToken);
        await page.getByRole('button',{name:'Try again',exact:true}).click();
        await saved();
        assert.equal(await cooldown.inputValue(),'7');
        assert.deepEqual(writes.map(write => [write.guild,write.config.cooldownHours]),[['a',7]]);
      } else if (scenario === 'autosave-validation') {
        await cooldown.fill('7');
        await page.getByRole('alert').filter({hasText:'Could not save'}).waitFor();
        assert.equal(writes.length,0,'preflight refusal must not write');
        const reason = await page.locator('.panel-toast').innerText();
        assert.match(reason,/^Changes not saved\. Cooldown per member.*: Choose a value between 0 and 720\./,'the refused field is named');
        assert.ok(!reason.includes('O valor'),'the text of the API is not shown');
      } else if (scenario === 'autosave-navigation') {
        await cooldown.fill('12');
        await page.getByRole('button',{name:'← Back to features',exact:true}).click();
        await page.waitForFunction(() => window.location.pathname === '/panel/features/' && !window.location.hash);
        await cooldown.waitFor({state:'hidden'});
        assert.equal(savedConfig.cooldownHours,12,'navigation flushes text edits');
      } else if (scenario === 'autosave-guild') {
        await cooldown.fill('9');
        const picker = page.getByRole('combobox',{name:'Current server',exact:true});
        assert.equal(await picker.isDisabled(),true);
        await saved(); await picker.selectOption('b');
        await page.waitForFunction(() => document.querySelector('select[aria-label="Current server"]')?.value === 'b');
        assert.ok(writes.every(write => write.guild === 'a'));
      } else {
        await cooldown.fill('1'); await cooldown.fill('12'); await cooldown.fill('123');
        await page.waitForRequest(request => request.method() === 'PUT');
        await cooldown.fill('4'); await cooldown.fill('45');
        await saved();
        assert.deepEqual(writes.map(write => write.config.cooldownHours),[123,45]);
        assert.equal(await cooldown.inputValue(),'45','earlier response must not erase new input');
        assert.deepEqual(writes.map(write => write.expected_revision),[1,2]);
      }
      console.log(`PASS ${scenario}`); await page.close(); continue;
    }
    if (multipleScenario) {
      const channels = page.getByRole('group',{name:'Channels ignored',exact:true});
      const roles = page.getByRole('group',{name:'Roles ignored',exact:true});
      const rulesTab = page.locator('.feature-settings [role=tab]').nth(1);
      await rulesTab.click();
      await channels.waitFor();
      assert.equal(await page.locator('details.advanced').count(),0);
      assert.equal(await page.getByText('Advanced options',{exact:true}).count(),0);
      if (scenario === 'multiple-keyboard') {
        await channels.getByRole('checkbox',{name:'#general',exact:true}).focus();
        await page.keyboard.press('Space');
        await channels.getByRole('checkbox',{name:'#off-topic',exact:true}).focus();
        await page.keyboard.press('Space');
      } else {
        await channels.getByRole('checkbox',{name:'#general',exact:true}).click();
        await channels.getByRole('checkbox',{name:'#off-topic',exact:true}).click();
      }
      await channels.getByRole('checkbox',{name:'#photos',exact:true}).click();
      await channels.getByRole('checkbox',{name:'#photos',exact:true}).click();
      await roles.getByRole('checkbox',{name:'@Green',exact:true}).click();
      await roles.getByRole('checkbox',{name:'@Muted',exact:true}).click();
      assert.equal(await channels.getByRole('checkbox',{name:'#general',exact:true}).isChecked(),true);
      assert.equal(await channels.getByRole('checkbox',{name:'#off-topic',exact:true}).isChecked(),true);
      assert.equal(await roles.getByRole('checkbox',{name:'@Green',exact:true}).isChecked(),true);
      for (const input of [channels.getByRole('checkbox',{name:'#general',exact:true}),roles.getByRole('checkbox',{name:'@Green',exact:true})]) {
        await input.focus();
        const geometry = await input.evaluate(element => {
          const box = element.getBoundingClientRect();
          return {width:box.width,height:box.height,minHeight:getComputedStyle(element).minHeight};
        });
        assert.equal(geometry.width,18,'checkbox stays 18px wide when focused');
        assert.equal(geometry.height,18,'checkbox must not inherit 44px field height');
        assert.equal(geometry.minHeight,'18px');
      }
      assert.equal(await page.locator('.feature-settings [role=tabpanel]:not([hidden]) .toggle-field input[type=checkbox]').count(),2,'author reaction and image toggles stay on the rules tab');
      await page.keyboard.press('Space');
      await page.keyboard.press('Space');
      assert.equal(await roles.getByRole('checkbox',{name:'@Green',exact:true}).evaluate(element =>
        getComputedStyle(element.closest('label')).outlineWidth),'2px','keyboard focus remains visible on the option row');
      const channelBox = await channels.boundingBox(), roleBox = await roles.boundingBox();
      assert.ok(channelBox && roleBox);
      if (scenario === 'multiple-mobile') assert.ok(roleBox.y > channelBox.y + channelBox.height,'mobile exclusions stack');
      else assert.ok(Math.abs(channelBox.y - roleBox.y) < 2,'desktop exclusions aligned');
      assert.notEqual(await page.getByRole('combobox',{name:/Initial role/}).getByRole('option',{name:'🔒 @Green',exact:true}).getAttribute('disabled'),null,'assignment restrictions must remain');
      if (scenario !== 'multiple-keyboard') {
        await mkdir('output/playwright',{recursive:true});
        await page.screenshot({path:`output/playwright/${scenario}.png`,fullPage:true});
        await roles.locator('label').first().screenshot({path:`output/playwright/${scenario}-focused-option.png`});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      }
      await saved();
      assert.deepEqual(savedConfig.ignoredChannels,['first','second']);
      assert.deepEqual([...savedConfig.ignoredRoles].sort(),['high','managed']);
      await page.reload();
      await rulesTab.click();
      await roles.getByRole('checkbox',{name:'@Green',exact:true}).waitFor();
      assert.equal(await roles.getByRole('checkbox',{name:'@Green',exact:true}).isChecked(),true);
      assert.equal(await channels.getByRole('checkbox',{name:'#off-topic',exact:true}).isChecked(),true);
      console.log(`PASS ${scenario}`);await page.close();continue;
    }
    if (scenario === 'fields-visible') {
      await page.locator('.levels-settings summary').filter({hasText:'Other settings'}).click();
      await page.getByRole('spinbutton',{name:/Cooldown/}).waitFor();
      assert.equal(await page.locator('details.advanced').count(),0);
      console.log(`PASS ${scenario}`);await page.close();continue;
    }
    if (channelScenario) {
      const pt = scenario === 'channel-pt';
      const setup = page.locator('.starboard-channel');
      const create = setup.getByRole('button',{name:pt ? 'Criar canal com permissões' : 'Create channel with permissions',exact:true});
      await create.waitFor();
      assert.equal(await setup.locator('summary').count(),0,'creation must not be hidden');
      const channel = page.getByRole('combobox',{name:pt ? /Canal predefinido/ : /Default channel/});
      if (scenario === 'channel-no-permissions') {
        assert.equal(await create.isDisabled(),true);
        assert.equal(channelCreates,0);
      } else {
        const input = setup.getByRole('textbox',{name:pt ? /Nome do canal/ : /Channel name/});
        if (scenario !== 'channel-one-click') {
          await input.fill('../bad');
          assert.equal(await create.isDisabled(),true);
          await input.fill('starboard');
        } else assert.equal(await input.inputValue(),'starboard');
        if (scenario !== 'channel-one-click') await setup.getByRole('checkbox',{name:'Moderator',exact:true}).click();
        assert.equal(await setup.getByRole('checkbox',{name:'Member',exact:true}).count(),0);
        await create.click();
        assert.equal(await setup.getByRole('button').isDisabled(),true,'prevent duplicate clicks');
        if (scenario === 'channel-switch') {
          await page.getByRole('combobox',{name:'Current server',exact:true}).selectOption('b');
          await page.waitForFunction(() => document.querySelector('select[aria-label="Current server"]')?.value === 'b');
          await new Promise(resolve => setTimeout(resolve,1700));
          assert.equal(await page.locator('option[value="a-created"]').count(),0,'late channel must not enter another guild');
        } else if (scenario === 'channel-error' || scenario === 'channel-permission-error' || scenario === 'channel-wrong-guild') {
          await setup.getByRole('alert').waitFor();
          if (scenario === 'channel-permission-error') {
            assert.ok((await setup.getByRole('alert').innerText()).includes('Administrator is not required'));
            assert.ok(!(await setup.getByRole('alert').innerText()).includes('Creation could not be confirmed'));
          }
          assert.equal(await channel.inputValue(),'a-starboard');
          assert.equal(await create.isDisabled(),false);
        } else {
          await setup.getByRole('status').filter({hasText:pt ? 'está pronto' : 'is ready'}).waitFor();
          assert.equal(await channel.inputValue(),'a-created');
          await saved();
          assert.equal(savedConfig.channel,'a-created','created channel is automatically selected and saved');
          if (scenario === 'channel-mobile' || scenario === 'channel-create') {
            await mkdir('output/playwright',{recursive:true});
            await page.screenshot({path:`output/playwright/${scenario}.png`,fullPage:true});
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),'no horizontal overflow');
          }
          assert.equal(savedConfig.channel,'a-created');
        }
        assert.equal(channelCreates,1);
      }
      console.log(`PASS ${scenario}`);
      await page.close();
      continue;
    }
    if (simulationScenario) {
      // Starboard's toolbar opens a local chat demonstration; it never sends the draft to the API.
      const pt = scenario === 'simulation-pt';
      const threshold = page.getByRole('spinbutton',{name:pt ? 'Reações necessárias' : 'Required reactions',exact:true});
      await threshold.fill('5');
      await saved();
      const writesBeforeDemo = writes.length;
      const demoButton = page.locator('.spam-demo-button');
      await demoButton.click();
      const dialog = page.getByRole('dialog',{name:pt ? 'Mural de estrelas' : 'Starboard',exact:true});
      await dialog.waitFor();
      await dialog.locator('.feature-chat-demo').waitFor();
      assert.equal(await dialog.locator('img.feature-simulation__animation, video').count(),0,'the local demonstration has no media player');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.equal(await demoButton.evaluate(element => element === document.activeElement),true,'focus returns to the demonstration button');
      assert.equal(await threshold.inputValue(),'5','the demonstration preserves the draft');
      assert.equal(writes.length,writesBeforeDemo,'the demonstration does not save the feature');
      assert.equal(simulationReads,0,'the demonstration makes no API simulation call');
      console.log(`PASS ${scenario}`);
      await page.close();
      continue;
    }
    if (resourceScenario) {
      const channel = page.getByRole('combobox',{name:/Default channel/});
      const threshold = page.getByRole('spinbutton',{name:'Required reactions',exact:true});
      await page.getByRole('button',{name:'Reload channels and roles',exact:true}).waitFor();
      assert.equal(await channel.isDisabled(),true,'failed/stale/cross-guild context must not enable selectors');
      await threshold.fill('5');
      await page.getByRole('button',{name:'Reload channels and roles',exact:true}).click();
      await channel.selectOption('a-starboard');
      assert.equal(await threshold.inputValue(),'5','resource retry must retain the unsaved configuration');
      assert.equal(await page.getByRole('button',{name:'Reload channels and roles',exact:true}).count(),0);
      await saved();
      assert.equal(savedConfig.channel,'a-starboard');
      assert.equal(savedConfig.threshold,5);
      assert.equal(savedConfig.emoji,'⭐');
      assert.equal(contextReads,2);
      console.log(`PASS ${scenario}`);
      await page.close();
      continue;
    }
    if (scenario === 'stale-detail') {
      while (!detailReads) await new Promise(resolve => setTimeout(resolve, 10));
      await page.goto(`${base}#/features`);
      await page.getByRole('heading',{name:'Levels & XP',exact:true}).waitFor();
      await page.goto(`${base}#/config/community.levels`);
    }
    if (scenario === 'retry-detail' || scenario === 'missing-schema') await page.getByRole('button',{name:'Retry configuration',exact:true}).click();
    try { await page.getByRole('spinbutton',{name:scenario === 'free-card' && process.env.HELPER_CARD_LOCALE === 'pt' ? 'XP mínimo por mensagem' : 'XP minimum by message',exact:true}).waitFor({timeout:5000}); }
    catch (error) { console.log({scenario,earlyReads,detailReads}); console.log(await page.locator('body').innerText()); throw error; }
    assert.equal(earlyReads,0,'configuration must wait for the session');
    if (scenario === 'delayed-session') {
      await page.getByRole('button',{name:'Simulate configuration',exact:true}).click();
      const dialog = page.getByRole('dialog',{name:'Levels & XP',exact:true});
      await dialog.getByText('The API validated these settings. The simulation did not send messages or change the server.',{exact:true}).waitFor();
      assert.equal(await dialog.locator('video').count(),0,'do not show a Starboard video for another feature');
      const animation = dialog.locator('img.feature-simulation__animation');
      assert.equal(await animation.count(),1,'Levels must show its own demonstration');
      assert.equal(await animation.getAttribute('src'),'/panel/helper-tracker/feature-demos/levels-en.gif','never substitute another feature animation');
      await animation.evaluate(image => image.decode());
      assert.ok(await animation.evaluate(image => image.naturalWidth > 0),'the Levels illustration must load');
      assert.equal(await dialog.getByText('Technical QA effect',{exact:true}).isVisible(),false,'technical effects should be collapsed');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
    }
    if (scenario === 'free-card') {
      const pt = process.env.HELPER_CARD_LOCALE === 'pt';
      const premium = !!process.env.HELPER_CARD_PREMIUM;
      assert.equal(await page.getByRole('checkbox',{name:'Show the banner in the level-up message',exact:true}).count(),0,'mandatory cards have no off switch');
      await page.getByText(pt ? 'Cada mensagem de subida de nível inclui sempre um cartão. O cartão padrão é gratuito; as imagens de fundo e a personalização são exclusivas do Premium.' : 'Every level-up message includes a card. The default card is free; background images and customization require Premium.',{exact:true}).waitFor();
      assert.equal(await page.getByRole('dialog').isVisible(),false);
      if (premium) await page.locator('.levels-customization > summary').click();
      assert.equal(await page.getByRole('combobox',{name:pt ? 'Tipo de letra' : 'Font',exact:true}).count(),premium ? 1 : 0,'only Premium can access customization, even when an old config has bannerEnabled=false');
      assert.equal(writes.length,0,'loading a legacy config must not mutate server settings');
      const cardSection = page.locator('.config-section').filter({has:page.getByRole('heading',{name:pt ? 'Cartão de subida de nível' : 'Level-up banners',exact:true})});
      assert.equal(await cardSection.getByRole('checkbox').count(),0);
      if (!premium) {
        await cardSection.getByRole('button').click();
        await page.getByRole('dialog').waitFor();
        await page.keyboard.press('Escape');
        assert.equal(writes.length,0,'opening customization must not enable Premium or save a style');
      } else {
        await page.getByRole('button',{name:'Banners',exact:true}).click();
        await page.getByRole('button',{name:'Moonlit Village',exact:true}).click();
      }
      await page.getByRole('spinbutton',{name:pt ? 'XP mínimo por mensagem' : 'XP minimum by message',exact:true}).fill('20');
      await saved();
      assert.equal(savedConfig.bannerEnabled,true);
      assert.equal('rankCard' in savedConfig,premium,'free save cannot include customization');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false,'card controls must fit the viewport');
      await mkdir('output/playwright',{recursive:true});
      await cardSection.screenshot({path:`output/playwright/mandatory-card-${pt ? 'pt' : 'en'}-${premium ? 'premium' : 'free'}-${process.env.HELPER_CARD_MOBILE ? 'mobile' : 'desktop'}.png`});
    }
    if (scenario === 'uncertain-switch') {
      await page.getByRole('combobox',{name:'Current server',exact:true}).selectOption('b');
      await page.waitForFunction(() => document.querySelector('select[aria-label="Current server"]')?.value === 'b');
      const xp = page.getByRole('spinbutton',{name:'XP minimum by message',exact:true});
      await xp.waitFor();
      assert.equal(await xp.inputValue(),'42','the switch reached the server, so the panel reloads on guild b');
      assert.ok(!new URL(page.url()).pathname.startsWith('/account'),'an uncertain switch is not a logout');
    }
    if (scenario === 'uncertain-switch-offline') {
      await page.getByRole('combobox',{name:'Current server',exact:true}).selectOption('b');
      await page.getByRole('heading',{name:'Unable to load your servers',exact:true}).waitFor();
      assert.ok(!new URL(page.url()).pathname.startsWith('/account'),'an unknown server state is not a logout');
    }
    if (scenario === 'stale-detail') {
      await new Promise(resolve => setTimeout(resolve, 700));
      assert.equal(await page.getByRole('spinbutton',{name:'XP minimum by message',exact:true}).inputValue(),'42');
    }
    if (scenario === 'remember-server' || scenario === 'legacy-bearer') {
      await page.getByRole('combobox',{name:'Current server',exact:true}).selectOption('b');
      await page.waitForFunction(() => document.querySelector('select[aria-label="Current server"]')?.value === 'b');
      await page.getByRole('spinbutton',{name:'XP minimum by message',exact:true}).waitFor();
      guild = 'a'; // Renewed/shared cookie points elsewhere; remembered selection must win.
      await page.reload();
      await page.waitForFunction(() => document.querySelector('select[aria-label="Current server"]')?.value === 'b');
      assert.equal(await page.getByRole('spinbutton',{name:'XP minimum by message',exact:true}).inputValue(),'42');
      assert.equal(switches,2);
    }
    console.log(`PASS ${scenario}`);
    await page.close();
  }
} finally { await browser.close(); }
