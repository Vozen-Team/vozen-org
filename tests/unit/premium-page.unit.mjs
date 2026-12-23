import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {parse,serialize} from 'parse5';

test('Premium uses one price row, correct product scopes and shared checkout',()=>{
  const html=readFileSync('site/premium.html','utf8');
  const nodes=[];
  const visit=node=>{nodes.push(node);for(const child of node.childNodes||[])visit(child);};
  visit(parse(html));
  const attrs=node=>Object.fromEntries((node.attrs||[]).map(({name,value})=>[name,value]));
  const hasClass=(node,name)=>attrs(node).class?.split(' ').includes(name);
  const cards=nodes.filter(node=>hasClass(node,'price-card'));
  assert.equal(cards.length,3);
  for(const card of cards){
    const row=card.childNodes.find(node=>hasClass(node,'premium-price-row'));
    assert.ok(row);
    assert.ok(row.childNodes.some(node=>hasClass(node,'price-card__price')));
    if(hasClass(card,'price-card--pro'))assert.ok(row.childNodes.some(node=>hasClass(node,'seat-toggle')));
  }
  assert.match(serialize(cards[1]),/TTS \+ Music\./);
  assert.match(serialize(cards[2]),/Premium for every member of your servers\./);
  for(const price of ['€1.99','€18.99','€7.99','€6.99','€14.99','€37.99','€70.99'])assert.ok(html.includes(price));
  const products=nodes.find(node=>hasClass(node,'premium-products'));
  for(const name of ['Vozen TTS','Vozen Music','Vozen Helper'])assert.ok(serialize(products).includes(name));
  const comparison=nodes.find(node=>hasClass(node,'premium-comparison'));
  assert.equal(comparison.tagName,'details');
  assert.ok(!('open' in attrs(comparison)));
  for(const name of ['Vozen TTS','Vozen Music','Vozen Helper'])assert.ok(serialize(comparison).includes(name));
  const rows=nodes.filter(node=>hasClass(node,'premium-comparison__group'));
  assert.equal(rows.length,3);
  assert.ok(rows.every(row=>row.parentNode.tagName==='tbody'&&attrs(row.childNodes[0]).scope==='rowgroup'));
  const checks=nodes.filter(node=>hasClass(node,'premium-comparison__check'));
  assert.ok(checks.length>10);
  assert.ok(checks.every(check => attrs(check)['aria-hidden'] === 'true'
    && check.parentNode.childNodes.some(node => hasClass(node, 'sr-only') && serialize(node) === 'Included')));
  const matrix=new Map(rows.flatMap(group=>group.parentNode.childNodes.filter(row=>row.tagName==='tr'&&row!==group).map(row=>{
    const [feature,...plans]=row.childNodes.filter(node=>node.tagName);
    return [serialize(feature),plans.map(plan=>hasClass(plan,'premium-comparison__empty')?'—':plan.childNodes.some(cell=>hasClass(cell,'premium-comparison__check'))?'✓':serialize(plan))];
  })));
  assert.deepEqual(matrix.get('Voice effects'),['Robot &amp; Echo','All 8','All 8']);
  assert.deepEqual(matrix.get('Wordle, Word Chain &amp; Chess'),['—','✓','✓']);
  assert.deepEqual(matrix.get('No daily cap on station changes'),['—','✓','✓']);
  assert.deepEqual(matrix.get('Live voice transcription per person per UTC day'),['—','60 min','30 min']);
  const transcriptionNote = nodes.find(node => attrs(node).id === 'liveTranscriptionPlanNote');
  assert.match(serialize(transcriptionNote), /Manage Server.+consent.+60.minutes.+30/);
  assert.deepEqual(matrix.get('Fixed voice channel'),['—','—','✓']);
  assert.deepEqual(matrix.get('Automated workflows'),['3','3','25']);
  assert.deepEqual(matrix.get('Role panels'),['3','3','25']);
  // Records are kept for the same time on every plan, so no row may sell a longer history.
  assert.ok(![...matrix.keys()].some(feature=>/history/i.test(feature)));
  const checkout=nodes.filter(node=>attrs(node)['data-billing-plan']);
  assert.equal(checkout.length,2);
  assert.ok(checkout.every(node=>attrs(node).disabled === undefined && attrs(node)['data-i18n'] === 'price.checkout'));
  assert.doesNotMatch(html,/data-buy|Google HD|Most popular/);
});

test('the plans page and the payment window are translated in every language',()=>{
  const nodes=[];
  const visit=node=>{nodes.push(node);for(const child of node.childNodes||[])visit(child);};
  visit(parse(readFileSync('site/premium.html','utf8')));
  const text=node=>node.nodeName==='#text'?node.value:(node.childNodes||[]).map(text).join('');
  const key=node=>node.attrs?.find(({name})=>name==='data-i18n')?.value;
  const marked=nodes.filter(node=>key(node)?.startsWith('premium.preview.')).map(node=>({dataset:{i18n:key(node)},textContent:text(node)}));
  const window={dispatchEvent(){}};
  const context=vm.createContext({window,CustomEvent:class{},document:{querySelectorAll:selector=>selector==='[data-i18n^="premium.preview."]'?marked:[]}});
  for(const file of ['i18n-v41.js','i18n-v42.js','premium-preview-v1.js'])vm.runInContext(readFileSync(`site/js/${file}`,'utf8'),context);
  const messages=window.VOZEN_I18N;
  const keys=Object.keys(messages.en).filter(name=>/^(?:premium\.preview|billing)\./.test(name));
  assert.ok(keys.includes('premium.preview.yearlyAnnouncement')&&keys.includes('premium.preview.transcriptionRequirements')&&keys.includes('billing.pay'));
  const pageKeys=[...new Set(nodes.map(key).filter(Boolean))];
  // These two are written together with the plan name shown after a payment.
  const afterPayment=['billing.paymentReceived','billing.pending'];
  for(const locale of ['pt','fr','es','de','tr','ar','zh','ru','ko']){
    assert.deepEqual(keys.filter(name=>!messages[locale][name]?.trim()),[],`${locale} misses texts`);
    assert.deepEqual(pageKeys.filter(name=>!messages[locale][name]?.trim()),[],`${locale} misses texts of the page`);
    const english=keys.filter(name=>!afterPayment.includes(name)&&messages.en[name].split(/\s+/).length>=3&&messages[locale][name]===messages.en[name]);
    assert.deepEqual(english,[],`${locale} shows English`);
  }
});

test('the home page does not call Helper unfinished while the plans page sells it',()=>{
  const home=readFileSync('site/index.html','utf8');
  const plans=readFileSync('site/premium.html','utf8');
  assert.match(plans,/Vozen Helper/);
  const badges=[...home.matchAll(/<span class="eco-status ([^"]+)">[\s\S]*?<span data-i18n="([^"]+)">([^<]+)<\/span>/g)].map(([,...badge])=>badge);
  assert.deepEqual(badges,Array(3).fill(['eco-status--live','home.available','Available']));
  assert.doesNotMatch(home,/In development/i);
});

test('no page or translation sells a longer history with Helper Premium',()=>{
  const read=file=>readFileSync(file,'utf8');
  const promise=/(?:longer|extended|more)[^.<"]{0,40}histor|365 days|capacity, history/i;
  for(const file of ['site/premium.html','site/helper.html','site/helper/index.html','site/commands/index.html','site/js/commands-v1.js','site/js/i18n-public/en.js','tools/i18n-marketing-src/en.json']) assert.doesNotMatch(read(file),promise,file);
  const removed=/helper\.landing\.premium(?:Audit|Transcripts)|premium\.proFeature4|premium\.preview\.(?:premiumAudit|helperHistory|table(?:Audit|Analytics|Transcripts|Days30|Days365|Standard|Extended))/;
  const locales=['en','pt','fr','es','de','tr','ar','zh','ru','ko'];
  for(const file of [
    'site/premium.html','site/js/premium-preview-v1.js','site/js/i18n-v42.js',
    ...locales.flatMap(locale=>[`site/${locale==='en'?'':`${locale}/`}helper/index.html`,`site/js/i18n-public/${locale}.js`,`tools/i18n-marketing-src/${locale}.json`]),
  ]) assert.doesNotMatch(read(file),removed,file);
  // The Helper plans intro named history in every language.
  const word={en:/histor/i,pt:/histór/i,fr:/histor/i,es:/histor/i,de:/verlauf|histor/i,tr:/geçmiş/i,ar:/سجل/,zh:/記錄/,ru:/истори/i,ko:/기록/};
  for(const locale of locales) assert.doesNotMatch(JSON.parse(read(`tools/i18n-marketing-src/${locale}.json`)).messages['helper.landing.plansText'],word[locale],locale);
});
