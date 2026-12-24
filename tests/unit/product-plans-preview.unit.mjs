import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as parse5 from 'parse5';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

test('product pricing preserves prices, full comparisons and links to the shared checkout',()=>{
  for(const product of ['tts','helper']) {
    const html=readFileSync('site/'+product+'/index.html','utf8');
    const nodes=[];
    const visit=node=>{nodes.push(node);for(const child of node.childNodes||[])visit(child);};
    visit(parse5.parse(html));
    const attrs=node=>Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
    const section=nodes.find(node=>attrs(node).class?.split(' ').includes('plan-preview'));
    assert.ok(section);
    const markup=parse5.serialize(section);
    for(const price of ['€0','€1.99','€18.99','€7.99','€15.99','€37.99','€70.99'])assert.ok(markup.includes(price),product+price);
    assert.match(markup,/Three bots\. One subscription\./);
    assert.match(markup,/TTS, Music and Helper Premium for everyone in your selected servers\./);
    const highlights=nodes.filter(node=>attrs(node).class?.split(' ').includes('price-card__highlights'));
    const listCounts=highlights.map(node=>(node.childNodes||[]).filter(child=>child.tagName==='li').length);
    assert.deepEqual(product==='tts'?listCounts:listCounts.filter((_,i)=>i!==1),product==='tts'?[6,8,9]:[4,6]);
    assert.match(markup,/href="\/premium#plans"/);
    assert.doesNotMatch(markup,/class="plan-scene |Google HD|price\.m\.22/);
    assert.doesNotMatch(markup,/data-billing-plan|data-buy|Most popular|−20%|-20%/);
    if(product==='tts') {
      assert.match(markup,/<details class="plan-full-comparison">/);
      const [free, plus, premium]=highlights.map(list=>parse5.serialize(list));
      assert.match(plus, /price\.liveTranscriptionPlus/);
      assert.match(free,/data-i18n="price\.ttsBotName"/);
      assert.doesNotMatch(free+plus,/data-i18n="price\.ttsBotImages"/);
      assert.match(premium,/data-i18n="price\.ttsBotImages"/);
    }
    else assert.match(html,/<details class="helper-comparison-disclosure">/);
  }
  const english=JSON.parse(readFileSync('tools/i18n-marketing-src/en.json','utf8'));
  assert.doesNotMatch(JSON.stringify(english.faq),/Google HD/);
  assert.doesNotMatch(readFileSync('site/premium.html','utf8'),/data-i18n="price\.m\.22"/);
});

test('the TTS FAQ is concise, consistent across locales and uses registered commands',()=>{
  const registered = new Set(JSON.parse(readFileSync('tests/fixtures/command-registration.json','utf8')).tts.commands.map(command=>command.name));
  for (const locale of ['en','pt','fr','es','de','tr','ar','zh','ru','ko']) {
    const {faq} = JSON.parse(readFileSync(`tools/i18n-marketing-src/${locale}.json`,'utf8'));
    assert.equal(faq.length,7,locale);
    assert.equal(new Set(faq.map(([question])=>question)).size,7,locale);
    assert.doesNotMatch(JSON.stringify(faq),/Google HD|€\d/,locale);
    assert.doesNotMatch(JSON.stringify(faq),/suspendus|suspendidos|pausiert|duraklatıldı|معلّقة|暫停|приостановлены|중단되었습니다/,`${locale}: checkout is open`);
    for (const [question,answer] of faq) {
      assert.ok(question.trim() && answer.trim(),locale);
      for (const [,command] of answer.matchAll(/\/([a-z][a-z-]*)/g)) assert.ok(registered.has(command),command);
    }
  }
  const html=readFileSync('site/tts/index.html','utf8');
  const schema=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1])).find(data=>data['@type']==='FAQPage');
  const english=JSON.parse(readFileSync('tools/i18n-marketing-src/en.json','utf8'));
  assert.deepEqual(schema.mainEntity.map(entry=>[entry.name,entry.acceptedAnswer.text]),english.faq);
});

test('a refreshed FAQ bundle removes obsolete cached questions',()=>{
  const context={window:{VOZEN_FAQ:Array.from({length:8},()=>[{en:'Old question'},{en:'Old answer'}])}};
  vm.runInNewContext(readFileSync('site/js/i18n-public/en.js','utf8'),context);
  assert.equal(context.window.VOZEN_FAQ.length,7);
  assert.equal(context.window.VOZEN_FAQ[1][0].en,'How do I get Vozen to read my messages?');
});

test('locale cache versions match the shipped translation bundles',()=>{
  const loader=readFileSync('site/js/i18n-public-loader-v1.js','utf8');
  const versions=JSON.parse(loader.match(/var bundleVersions = (\{[^\r\n]*\});/)[1]);
  assert.equal(Object.keys(versions).length,10);
  for (const [locale,version] of Object.entries(versions)) {
    assert.equal(version,createHash('sha256').update(readFileSync(`site/js/i18n-public/${locale}.js`,'utf8').replace(/\r\n?/g,'\n')).digest('hex').slice(0,12));
  }
});

test('rejected pricing illustrations leave no unused motion or Helper dependency',()=>{
  const css=readFileSync('site/css/product-preview-v1.css','utf8');
  const animations=css.match(/animation: plan-[^;]+/g)||[];
  assert.equal(animations.length,0);
  assert.doesNotMatch(readFileSync('site/helper/index.html','utf8'),/src="js\/tts-features-preview-v1\.js"/);
});

test('plan selection exposes the same pressed state as the existing controls',async()=>{
  let selected=0;const handlers=[];const states=[];
  const buttons=[0,1].map(index=>({classList:{contains:()=>selected===index},setAttribute:(key,value)=>states[index]=[key,value],addEventListener:(_,handler)=>handlers[index]=handler}));
  vm.runInNewContext(readFileSync('site/js/product-preview-v1.js','utf8'),{
    window:{addEventListener() {}},document:{documentElement:{dataset:{}},querySelectorAll:selector=>selector==='.plan-preview [role="group"]'?[{querySelectorAll:()=>buttons}]:[]},
  });
  assert.deepEqual(states,[['aria-pressed','true'],['aria-pressed','false']]);
  selected=1;handlers[1]();
  assert.deepEqual(states,[['aria-pressed','false'],['aria-pressed','true']]);
  await new Promise(resolve=>setImmediate(resolve));
});

const locales=['en','pt','fr','es','de','tr','ar','zh','ru','ko'];
const catalogue=locale=>JSON.parse(readFileSync(`tools/i18n-marketing-src/${locale}.json`,'utf8')).messages;
const elements=html=>{const nodes=[];const visit=node=>{if(node.tagName)nodes.push(node);for(const child of node.childNodes||[])visit(child);};visit(parse5.parse(html));return nodes;};
const attr=(node,name)=>node.attrs.find(item=>item.name===name)?.value;
const text=node=>(node.childNodes||[]).map(child=>child.value??text(child)).join('').trim();
// Translation keys of a comparison row, in the order Free, Plus, Premium.
function rowKeys(html,key){
  const header=elements(html).find(node=>node.tagName==='th'&&attr(node,'data-i18n')===key);
  assert.ok(header,key);
  return header.parentNode.childNodes.filter(node=>node.tagName==='td').map(cell=>attr(cell,'data-i18n'));
}
// Messages of the Premium page in every language, after its own script has run.
function premiumMessages(){
  const html=readFileSync('site/premium.html','utf8');
  const nodes=elements(html).filter(node=>attr(node,'data-i18n')?.startsWith('premium.preview.'));
  const VOZEN_I18N=Object.fromEntries(locales.map(locale=>[locale,{}]));
  vm.runInNewContext(readFileSync('site/js/premium-preview-v1.js','utf8'),{window:{VOZEN_I18N},document:{
    querySelectorAll:selector=>selector==='[data-i18n^="premium.preview."]'?nodes.map(node=>({dataset:{i18n:attr(node,'data-i18n')},textContent:text(node)})):[],
  }});
  return {html,messages:VOZEN_I18N};
}

test('pricing table lists voice-message limits in every language',()=>{
  const limits=[['VoiceMessage',[60,120,120]]];
  const numbers=(messages,keys)=>keys.map(key=>Number(messages[key].replace(/\D/g,'')));
  const premium=premiumMessages();
  for(const [name,expected] of limits){
    const label=`price.${name[0].toLowerCase()}${name.slice(1)}`,premiumLabel=`premium.preview.table${name}`;
    for(const locale of locales){
      const messages=catalogue(locale);
      for(const page of ['site/tts/index.html','site/tts.html'])assert.deepEqual(numbers(messages,rowKeys(readFileSync(page,'utf8'),label)),expected,`${page} ${locale}`);
      assert.deepEqual(numbers(premium.messages[locale],rowKeys(premium.html,premiumLabel)),expected,`premium ${locale}`);
      for(const value of [messages[label],premium.messages[locale][premiumLabel]]){
        assert.ok(value,`${locale} ${name}`);
        assert.doesNotMatch(value,/daily|per day|por dia/i);
      }
      if(locale!=='en')assert.notEqual(premium.messages[locale][premiumLabel],premium.messages.en[premiumLabel],`${locale} ${name}`);
    }
  }
});

// Production has no translation provider, so /translate answers that it is unavailable.
test('plans and the TTS page do not offer translation',()=>{
  for(const page of ['site/premium.html','site/tts/index.html','site/tts.html',...locales.filter(code=>code!=='en').map(code=>`site/${code}/tts/index.html`)]){
    assert.doesNotMatch(readFileSync(page,'utf8'),/translation(?:Person|Server)|\/translate\b/i,page);
  }
  for(const locale of locales){
    const messages=catalogue(locale);
    assert.deepEqual(Object.keys(messages).filter(key=>/translation(?:Person|Server)/i.test(key)),[],locale);
    assert.doesNotMatch(JSON.stringify(messages),/\/translate\b/,locale);
  }
});

test('the plan cards name chess and the people who are transcribed in the words of each language',()=>{
  for(const locale of locales.filter(code=>code!=='en')){
    const messages=catalogue(locale);
    for(const key of ['price.gamesPlus','price.gamesPremium'])assert.doesNotMatch(messages[key],/Chess/,`${locale} ${key}`);
  }
  assert.match(catalogue('ko')['price.liveTranscriptionRequirements'],/이용 자격이 있고 동의한 참여자/);
  assert.match(catalogue('es')['price.liveTranscriptionRequirements'],/personas que cumplen los requisitos y dan su consentimiento/);
});

test('Music Premium-only controls are listed on the pricing and Music pages',()=>{
  const controls=['MusicAutoJoin','MusicDj','MusicChannelRules','MusicPlayer','MusicProfile'];
  const premium=premiumMessages();
  const music=readFileSync('site/music/index.html','utf8');
  const plans=(html,key)=>{
    const header=elements(html).find(node=>node.tagName==='th'&&attr(node,'data-i18n')===key);
    assert.ok(header,key);
    return header.parentNode.childNodes.filter(node=>node.tagName==='td').map(cell=>text(cell)[0]);
  };
  for(const name of controls){
    const label=`price.${name[0].toLowerCase()}${name.slice(1)}`,premiumLabel=`premium.preview.table${name}`;
    assert.deepEqual(plans(music,label),['—','—','✓'],label);
    assert.deepEqual(plans(premium.html,premiumLabel),['—','—','✓'],premiumLabel);
    for(const locale of locales){
      assert.ok(catalogue(locale)[label],`${locale} ${label}`);
      assert.equal(premium.messages[locale][premiumLabel],catalogue(locale)[label],`${locale} ${premiumLabel}`);
      if(locale!=='en')assert.notEqual(catalogue(locale)[label],catalogue('en')[label],`${locale} ${label}`);
    }
  }
});
