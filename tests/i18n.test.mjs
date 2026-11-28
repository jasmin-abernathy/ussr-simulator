import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveLanguage, translate, COUNTRY_EN } from '../web/runtime-anthem-v15/i18n.js';
import { ACTIVITIES } from '../web/runtime-anthem-v15/game-data.js';
import { COUNTRIES, POLITICAL_DIFFICULTY, MILESTONES } from '../web/runtime-anthem-v15/world.js';

test('native language follows the phone unless explicitly selected',()=>{
  assert.equal(resolveLanguage({native:true,device:'fr-CA'}),'fr');
  assert.equal(resolveLanguage({native:true,device:'en-US'}),'en');
  assert.equal(resolveLanguage({native:true,device:'de-DE'}),null);
  assert.equal(resolveLanguage({native:true,device:'es-ES',saved:'en'}),'en');
  assert.equal(resolveLanguage({native:true,device:'fr-FR',saved:'fr',requested:'en'}),'en');
  assert.equal(resolveLanguage({native:false,device:'en-US'}),'fr');
  assert.equal(resolveLanguage({native:false,requested:'en'}),'en');
});
test('translations cover historic activities, country names, context and milestones without changing data',()=>{
  for (const activity of ACTIVITIES) {
    assert.ok(translate(activity.description)!==activity.description,activity.id+' description');
    assert.ok(translate(activity.name).length>0);
  }
  assert.equal(COUNTRIES.length,195);
  for (const country of COUNTRIES) {
    assert.ok(Object.hasOwn(COUNTRY_EN,country.name),country.name);
    const reason=POLITICAL_DIFFICULTY[country.name].reason;
    assert.notEqual(translate(reason),reason,country.name+' context');
  }
  for(const milestone of MILESTONES) assert.notEqual(translate(milestone.message),milestone.message);
  assert.equal(translate('Allemagne'),'Germany');
  assert.equal(translate('Allumettes'),'Matches');
  assert.equal(translate('Allumettes','fr'),'Allumettes');
  assert.equal(translate('Coopération avec Allemagne : +5 communisme !'),'Cooperation with Germany: +5 communism!');
  assert.equal(translate('Page 2 sur 4'),'Page 2 of 4');
});
test('web and native use the same language controls and suppress download controls natively',async()=>{
  const html=await readFile(new URL('../web/index.html',import.meta.url),'utf8');
  assert.match(html,/data-first-language="fr"/);
  assert.match(html,/data-first-language="en"/);
  assert.match(html,/data-language-select/);
  assert.match(html,/hreflang="en"/);
  assert.match(html,/html\[data-native-app\] \.web-only/);
  const workflow=await readFile(new URL('../.github/workflows/android-debug.yml',import.meta.url),'utf8');
  assert.match(workflow,/Mark the native interface before packaging/);
  assert.match(workflow,/web\/assets\/icon\.svg/);
});
