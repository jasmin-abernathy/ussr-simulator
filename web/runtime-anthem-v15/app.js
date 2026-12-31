const APP_VERSION='2026-12-31-cooperation-pace-1';
import { language, t, initializeLanguage, bindLanguageControls, localizeTree } from './i18n.js?v=2026-12-31-cooperation-pace-1';
import { ACTIVITIES, RULES } from './game-data.js?v=2026-12-27-world-balance-1';
import {
  createState, hydrateState, getStats, getActivity, quotePurchase,
  clickProduce, buyActivity, quoteActivityConversion, convertActivity, CONVERSION_TARGETS, getActivityPoliticalOffer, COOPERATIVE_CORRUPTION_PREVENTION, COOPERATIVE_PREVENTION_MAX, getPropagandaOffer, buyPropagandaAgency, getIdeologyInstitutionOffer, buyIdeologyInstitution, advance, startPlan, claimPlan, publicProjectOffers, spendPublicBudget,
  reduceInflation, exportState, getGoals, activityBusinessRate, setTaxPolicy, setCustomTaxRate, TAX_POLICIES, TAX_POLICY_LABELS, getBusinessEconomyForPolicy,
  advanceDiplomacy, getDiplomaticCrises, resolveDiplomaticCrisis, purchaseFunds,
} from './engine.js?v=2026-12-29-economy-balance-2';
import { COUNTRIES, MILESTONES, createWorld, hydrateWorld, ensureWaveCommunismAnchor, chooseCountry, getCooperation, getConfidence, cooperate, rankCountriesByCooperationCost, getWorldStats, getCitizenCount, celebrate, rewardAnthem, getAnthemReward, START_COUNTRIES, USA_COUNTRY_ID, getVisibleCountries, getWorldStage, getCampaignWaves, getUSImportOffer, buyUSImports, convertUSImports, getBureaucracyOffer, buyBureaucracy, getBilateralOffer, buyBilateralAgreement, convertBilateralAgreement } from './world.js?v=2026-12-31-cooperation-pace-1';
import { checkUpdateNotice } from './update-notice.js?v=2026-12-29-native-updates-1';
import { getNativeUpdater, runNativeUpdate } from './native-updater.js?v=2026-12-29-native-updates-1';
import { ANTHEM_END_SECONDS, anthemClipFinished } from './anthem-clip.js?v=2026-11-28-anthem-hidden-penalty-1';

await initializeLanguage();
const locale=language==='en'?'en-GB':'fr-FR';
const SAVE_KEY = 'ussr-simulator:save:v1';
const BACKUP_KEY = 'ussr-simulator:backup:v1';
const WORLD_KEY = 'communist-world:world:v1';
const $ = id => document.getElementById(id);
const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const corruptionNumbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
const formatCorruptionRate = number => corruptionNumbers.format(number);
const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const format = number => number > 0 && number < 0.01 ? (language==='en'?'< 0.01':'< 0,01') : Math.abs(number) >= 1000000 ? compact.format(number) : numbers.format(number);
const money = number => `${format(number)} ₽`;
const communismRewardText = points => t(`+${format(points)} points de communisme`);
const setText = (element, value) => {
  const translated=String(t(value));
  if (element && element.textContent !== translated) element.textContent = translated;
};
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let canWrite = !('locks' in navigator);
let releaseSession;
let sessionRequested = false;
const sessionChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('ussr-simulator-active-tab'):null;
let filter = 'all';
let search = '';
let quantity = 1;
const activityPageSize=()=>window.matchMedia('(max-width: 700px)').matches?8:
  window.matchMedia('(max-width: 1100px)').matches?9:12;
let activityPage=0;
let lastActivityPageSize=activityPageSize();
const specialCards=[];
let worldFilter='all';
let worldOwnershipFilter='all';
let worldDisplayLimit=30;
let lastWorldDisplayStage=0;
let selectedBilateralCountry='';
let diplomaticRequirementsKey = '';
const sectorAlertViews = new Map();
const diplomaticProjects = new Map([
  ['publicServicesLevel', 'services'], ['internationalAidLevel', 'solidarity'],
  ['publicTransportLevel', 'transport'], ['publicHousingLevel', 'housing'],
  ['transparencyHouses', 'transparency'], ['citizensInspectorates', 'inspectorates'],
]);
let toastTimeout;
let installPrompt;
let dirty = false;
let lastAnnouncement = 0;
let rawSave = null;

function storageFailure() {
  const warning = $('storage-warning');
  if (warning) {
    warning.hidden = false;
    setText(warning, 'La sauvegarde automatique est indisponible sur cet appareil. Exporte ta partie depuis les options pour la conserver.');
  }
  setText($('save-status'), 'Sauvegarde indisponible');
}

try { rawSave = localStorage.getItem(SAVE_KEY); } catch { storageFailure(); }
let state = rawSave ? hydrateState(rawSave) : createState();
let world = createWorld();
try { const stored=localStorage.getItem(WORLD_KEY);if(stored)world=hydrateWorld(JSON.parse(stored)); } catch { storageFailure(); }
state.importsOwned=world.usImports;state.usCapitalist=!world.partners.includes(USA_COUNTRY_ID);state.bilateralAgreements=world.bilateral.length;if(!state.worldEconomyEnabled){state.publicBudget=Math.min(RULES.maxNumber,state.publicBudget+state.cash);state.cash=0;}state.worldEconomyEnabled=true;

function notify(message) {
  const toast = $('toast');
  if (!toast) return;
  clearTimeout(toastTimeout);
  setText(toast, message);
  toast.hidden = false;
  toast.classList.add('is-visible');
  toastTimeout = setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.hidden = true;
  }, 4200);
}

function openDialog(id) {
  const dialog = $(id);
  if (!dialog || dialog.open) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

function save({ backup = false } = {}) {
  if (!canWrite) return false;
  try {
    if (backup) {
      const previous = localStorage.getItem(SAVE_KEY);
      if (previous) localStorage.setItem(BACKUP_KEY, previous);
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(exportState(state)));
    localStorage.setItem(WORLD_KEY, JSON.stringify(world));
    dirty = false;
    if ($('storage-warning')) $('storage-warning').hidden = true;
    setText($('save-status'), 'Partie sauvegardée sur cet appareil');
    return true;
  } catch { storageFailure(); return false; }
}

bindLanguageControls(()=>save());

function changed() {
  const reached=world.origin?celebrate(world,state.communism):[];
  if(reached.length)notify(reached[reached.length-1].message);
  updateDiplomacy();
  dirty = true;
  render();
  save();
}

function duration(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  if (hours) return `${hours} h ${String(minutes).padStart(2, '0')} min`;
  if (minutes) return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
  return `${seconds} s`;
}

// Small original pictograms: no external font, image service or tracker.
const glyphs = {
  factory: '<path d="M4 27V13l8 5v-5l8 5V6h6v21H4Z"/><path d="M8 22h2m4 0h2m6 0h1M20 10h6"/>',
  shop: '<path d="M5 14h22l-3-8H8l-3 8Z"/><path d="M7 14v13h18V14M12 27v-9h8v9M12 6l-1 8m9-8 1 8"/>',
  radio: '<rect x="4" y="12" width="24" height="15" rx="2"/><path d="m9 12 15-8M8 18h7m-7 4h7"/><circle cx="22" cy="20" r="3"/>',
  culture: '<rect x="5" y="5" width="22" height="22" rx="1"/><path d="m13 11 8 5-8 5V11ZM5 9h3m16 0h3M5 23h3m16 0h3"/>',
  monument: '<path d="M7 27h18M10 23h12v4M12 12h8v11M13 12l-1-4 4-4 4 4-1 4M9 16h14"/>',
  fields: '<path d="M4 27c4-8 12-12 24-12M11 27c3-5 8-8 17-8M19 27c2-2 5-4 9-4M5 18V6m0 7L2 9m3 0 4-4"/><circle cx="23" cy="7" r="3"/>',
};
const glyphFor = id => ['radio', 'dissidence', 'television'].includes(id) ? 'radio'
  : ['gum', 'trading', 'soda', 'grocery', 'black-market'].includes(id) ? 'shop'
    : ['posters', 'censorship', 'cinema'].includes(id) ? 'culture'
      : ['mausoleum', 'lenin'].includes(id) ? 'monument'
        : ['collectivisation', 'corn', 'virgin-lands'].includes(id) ? 'fields' : 'factory';
const cards = new Map();

/** Keep the selector aligned with all activities that the player can buy.
 * Only unlocked destinations are listed; switching from any owned source
 * never requires discarding the original business without compensation.
 */
function refreshConversionTargets(select,sourceId){
 if(!select)return;
 const available=CONVERSION_TARGETS[sourceId]?.filter(id=>{
   const activity=getActivity(state,id);
   return activity?.unlocked&&activity.owned<RULES.maxOwned;
 })||[];
 const signature=available.join(',');
 if(select.dataset.targets===signature)return;
 const previous=select.value;
 const fragment=document.createDocumentFragment();
 for(const id of available){
   const activity=getActivity(state,id);
   const option=document.createElement('option');
   option.value=id;
   const political=getActivityPoliticalOffer(state,id);
   option.textContent=political.corruptionPerMinute>0?t(`${activity.name} · +${formatCorruptionRate(political.communismPerMinute)} communisme/min · +${formatCorruptionRate(political.corruptionPerMinute)} corruption/min`):t(activity.name);
   fragment.append(option);
 }
 select.replaceChildren(fragment);
 select.dataset.targets=signature;
 if(available.includes(previous))select.value=previous;
}
// Sensitive investments share the exact same metric components as the historic
// activity catalogue. All existing IDs and action nodes are preserved.
function politicalBenefitText(offer){
 return `+${formatCorruptionRate(offer.communismOnPurchase)} communisme à l’achat · +${formatCorruptionRate(offer.communismPerMinute)} communisme/min par établissement`;
}
function politicalRiskText(offer){
 return offer.corruptionOnPurchase||offer.corruptionPerMinute
  ? `⚠ Corruption : +${formatCorruptionRate(offer.corruptionOnPurchase)} à l’achat, puis +${formatCorruptionRate(offer.corruptionPerMinute)}/min par établissement.`
  : 'Aucune corruption.';
}
function renderInvestmentPolitics(id,offer){
 setText($(id+'-politics-benefit'),offer?politicalBenefitText(offer):'');
 const risk=$(id+'-risk');
 if(risk){
   risk.classList.toggle('activity-corruption',!!(offer?.corruptionOnPurchase||offer?.corruptionPerMinute));
   risk.classList.toggle('activity-communism',!(offer?.corruptionOnPurchase||offer?.corruptionPerMinute));
   setText(risk,offer?politicalRiskText(offer):'Aucun pays disponible');
 }
}
function addSpecialConversion(actions,id){
 const box=document.createElement('div');
 box.className='activity-conversion';
 box.hidden=true;
 const source=id==='import'?'us-imports':id;
 let agreementSelect=null;
 if(id==='bilateral'){
   const label=document.createElement('label');
   label.className='conversion-label';
   label.textContent=t('Accord à transformer');
   agreementSelect=document.createElement('select');
   agreementSelect.className='conversion-select';
   label.append(agreementSelect);box.append(label);
 }
 const label=document.createElement('label');
 label.className='conversion-label';
 label.textContent=t('Transformer en');
 const select=document.createElement('select');
 select.className='conversion-select';
 label.append(select);
 const button=document.createElement('button');
 button.type='button';button.className='investment-convert-button';
 box.append(label,button);actions.append(box);
 const update=()=>{
   if(agreementSelect){
     const key=world.bilateral.join(',');
     if(agreementSelect.dataset.signature!==key){
       const previous=agreementSelect.value;
       agreementSelect.replaceChildren(...world.bilateral.map(country=>{
         const option=document.createElement('option');option.value=country;
         option.textContent=t(COUNTRIES.find(c=>c.id===country)?.name||country);
         return option;
       }));
       if(world.bilateral.includes(previous))agreementSelect.value=previous;
       agreementSelect.dataset.signature=key;
     }
   }
   const count=id==='bilateral'?world.bilateral.length:
     state[{bureaucracy:'bureaucracyOffices',propaganda:'propagandaAgencies',mobilization:'mobilizationHouses',institute:'ideologyInstitutes'}[id]]||0;
   box.hidden=count===0;
   if(!count)return;
   refreshConversionTargets(select,source);
   const sourceId=id==='bilateral'?'bilateral:'+agreementSelect.value:source;
   const quote=quoteActivityConversion(state,sourceId,select.value);
   button.disabled=!canWrite||!quote.ok||!quote.available;
   setText(button,quote.ok?`Transformer 1 · frais ${money(quote.cost)}`:'Transformation indisponible');
 };
 select.addEventListener('change',update);
 agreementSelect?.addEventListener('change',update);
 button.addEventListener('click',()=>{
   if(!canWrite)return;
   advance(state);
   const result=id==='bilateral'?convertBilateralAgreement(world,state,agreementSelect.value,select.value,convertActivity):
     convertActivity(state,source,select.value);
   if(result.ok){changed();notify(`Transformer 1 · frais ${money(result.cost)}`);}
   else render();
 });
 specialConversionUpdates.push(update);
}
const specialConversionUpdates=[];

function investmentMetric(label,id,extraClass='') {
  const box=document.createElement('span');
  box.className='activity-metric '+extraClass;
  const caption=document.createElement('small');
  caption.textContent=t(label);
  const value=document.createElement('strong');
  value.id=id;
  box.append(caption,value);
  return box;
}
function setInvestmentPurchase(button,label,cost) {
  if(!button)return;
  const heading=document.createElement('span');
  heading.className='activity-buy-label';
  heading.textContent=t(label);
  const price=document.createElement('strong');
  price.className='activity-price';
  price.textContent=cost==null?'':money(cost);
  button.replaceChildren(heading,price);
}
function unifyInvestmentCard(card,id) {
  const details=card.querySelector('.investment-details');
  const stats=details?.querySelector('.investment-stats');
  const owned=details?.querySelector('#'+id+'-owned');
  const buy=card.querySelector('#'+id+'-buy');
  if(!details||!stats||!owned||!buy)return;
  card.classList.add('unified-investment-card');
  details.querySelector('h4')?.classList.add('activity-title');
  details.querySelector('p')?.classList.add('activity-description');
  stats.classList.add('activity-effects');
  const oldRisk=details.querySelector('#'+id+'-risk');
  const risk=document.createElement('span');
  risk.id=id+'-risk';
  risk.className='activity-corruption';
  if(oldRisk)oldRisk.remove();
  // Keep the existing IDs for the runtime, in well-labelled, separate cells.
  // All cards share exactly the same three financial slots, even if an
  // institution has no commercial income. Special effects come afterward.
  const financial=[
    ['CA / s',id==='import'?'import-gross':id+'-gross-zero','activity-metric-gross'],
    ['Taxe',id==='import'?'import-tax':id+'-tax-zero','activity-metric-tax'],
    ['Citoyens / s',id==='import'?'import-net':id+'-net-zero','activity-metric-net'],
  ];
  const additional={
    import:[],
    bureaucracy:[['Agents concernés','bureaucracy-agents'],['Gain fiscal / groupe','bureaucracy-gain','activity-metric-benefit']],
    bilateral:[['Accords conclus','bilateral-count'],['Gain commercial / accord','bilateral-gain','activity-metric-benefit']],
    mobilization:[['Communisme / min','mobilization-benefit','activity-metric-benefit'],['Établissements','mobilization-capacity']],
    institute:[['Communisme / min','institute-benefit','activity-metric-benefit'],['Établissements','institute-capacity']],
  }[id]||[];
  const cells=[...financial,...additional].map(([label,field,cls])=>{
    const cell=investmentMetric(label,field,cls);
    if(field.endsWith('-gross-zero')||field.endsWith('-net-zero'))
      cell.querySelector('strong').textContent='0 ₽';
    else if(field.endsWith('-tax-zero'))
      cell.querySelector('strong').textContent='0 %';
    return cell;
  });
  const benefit=document.createElement('span');
  benefit.id=id+'-politics-benefit';benefit.className='activity-communism';
  stats.replaceChildren(...cells,benefit,risk);
  // Match the historic cards: stock count immediately before the buy button,
  // with the country selector (where relevant) positioned with its action.
  let actions=card.querySelector('.investment-actions');
  if(!actions){
    actions=document.createElement('div');
    actions.className='investment-actions';
    buy.before(actions);
    actions.append(buy);
  }
  owned.remove();
  owned.className='activity-owned';
  actions.insertBefore(owned,buy);
  const partner=details.querySelector('.bilateral-select-label');
  if(partner)actions.insertBefore(partner,buy);
  buy.classList.add('buy-button','special-buy-button');
  if(id!=='import')addSpecialConversion(actions,id);
}
function createActivityCards() {
  const list = $('activity-list');
  const fragment = document.createDocumentFragment();
  for (const definition of ACTIVITIES) {
    const card = document.createElement('article');
    card.className = 'activity-card';
    card.dataset.activityId = definition.id;
    // This template contains only fixed application markup; imported save data
    // and display text are always assigned through textContent below.
    card.innerHTML = `<div class="activity-icon" aria-hidden="true"><svg class="activity-glyph" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${glyphs[glyphFor(definition.id)]}</svg></div><div class="activity-copy"><h3 class="activity-title"></h3><p class="activity-description"></p><div class="activity-meta"><span class="activity-effects"></span><span class="activity-unlock"></span></div></div><div class="activity-purchase"><span class="activity-owned"></span><button class="buy-button" type="button"><span class="activity-buy-label"></span><strong class="activity-price"></strong></button><div class="activity-conversion" hidden><label class="conversion-label">Transformer en <select class="activity-conversion-target conversion-select" aria-label="Nouvelle activité"></select></label><button class="activity-convert-button" type="button">Transformer 1 commerce</button></div></div>`;
    localizeTree(card);
    const refs = Object.fromEntries(['title', 'description', 'owned', 'effects', 'unlock', 'buy-label', 'price'].map(name => [name, card.querySelector(`.activity-${name}`)]));
    refs.button = card.querySelector('.buy-button');
    refs.conversionBox=card.querySelector('.activity-conversion');
    refs.conversionSelect=card.querySelector('.activity-conversion-target');
    refs.convertButton=card.querySelector('.activity-convert-button');
    // Destinations are populated on render as the player unlocks activities.
    refs.card = card;
    setText(refs.title, definition.name);
    setText(refs.description, definition.description);
    refs.button.addEventListener('click', () => {
      if (!canWrite) return;
      advance(state);
      const result = buyActivity(state, definition.id, quantity);
      if (!result.ok) { render(); return; }
      changed();
      notify(`${result.bought} × ${definition.name} · ${money(result.spent)}`);
    });
    refs.conversionSelect?.addEventListener('change',()=>renderActivities());
    refs.convertButton?.addEventListener('click',()=>{
      if(!canWrite)return;
      advance(state);
      const targetId=refs.conversionSelect.value;
      const converted=convertActivity(state,definition.id,targetId);
      if(!converted.ok){render();return;}
      changed();
      const target=ACTIVITIES.find(activity=>activity.id===targetId);
      notify(`Commerce transformé en ${target?.name||targetId} · ${money(converted.cost)} de frais`);
    });
    cards.set(definition.id, refs);
    fragment.append(card);
  }
  list.replaceChildren(fragment);
  // Place sensitive investments among ordinary purchases, never buried below.
  const section=document.querySelector('.investments-section');
  if(section){
    const special=[...section.querySelectorAll('.investment-grid > article')]
      .filter(card=>!card.classList.contains('investment-propaganda'));
    const insertAfter=[2,6,10,14,18];
    for(const [index,card] of special.entries()){
      const id=card.querySelector('button[id$="-buy"]')?.id?.replace(/-buy$/,'');
      if(!id)continue;
      card.classList.add('activity-card','special-activity-card');
      card.dataset.investmentId=id;
      unifyInvestmentCard(card,id);
      const at=Math.min(list.children.length,insertAfter[index]+index+1);
      list.insertBefore(card,list.children[at]||null);
      specialCards.push({id,card});
    }
    // Legacy agencies retain their saved benefits, but new ones are merged
    // into the poster workshop rather than sold as a second purchase.
    section.remove();
    const legacy=document.createElement('article');
    legacy.className='activity-card special-activity-card investment-propaganda';
    legacy.dataset.investmentId='propaganda';
    legacy.innerHTML='<div class="investment-symbol" aria-hidden="true">📣</div><div class="investment-details"><h4>Anciennes agences de propagande</h4><div class="investment-stats"><span id="propaganda-owned"></span><span id="propaganda-risk"></span></div></div><button id="propaganda-buy" type="button" hidden disabled></button>';
    localizeTree(legacy);
    list.append(legacy);unifyInvestmentCard(legacy,'propaganda');
    specialCards.push({id:'propaganda',card:legacy});
  }
}

function effectsText(effects) {
  const result = [];
  if (effects.production) result.push(`+${format(effects.production)} ₽ / clic`);
  if (effects.taxes) result.push(`+${format(effects.taxes)} ₽ / s`);
  if (effects.productionPercent) result.push(`+${format(effects.productionPercent)} % production`);
  if (effects.taxPercent) result.push(`+${format(effects.taxPercent)} % taxes`);
  if (effects.communism) result.push(`+${format(effects.communism)} communisme`);
  return result.map(t).join(' · ');
}

function renderActivities() {
  const list=$('activity-list');
  const normalize=value=>value.toLocaleLowerCase(language).normalize('NFD').replace(/\p{Diacritic}/gu,'');
  const specialOwned=id=>id==='import'?world.usImports||0:
    id==='bureaucracy'?state.bureaucracyOffices||0:
    id==='bilateral'?world.bilateral.length:
    id==='mobilization'?state.mobilizationHouses||0:
    id==='institute'?state.ideologyInstitutes||0:id==='propaganda'?state.propagandaAgencies||0:0;
  const specialUnlocked=id=>id==='import'||id==='institute'?state.communism>=150:
    id==='bureaucracy'?state.communism>=25:
    id==='mobilization'?state.communism>=40:
    id==='bilateral'?!!world.origin:false;
  const eligible=[...list.children].filter(card=>{
    if(card.dataset.activityId){
      const item=getActivity(state,card.dataset.activityId);
      return (!search||normalize(t(item.name)+' '+t(item.description)).includes(search))&&
        (filter==='all'||filter==='available'&&item.unlocked||filter==='owned'&&item.owned>0);
    }
    const id=card.dataset.investmentId;
    if(!id||id==='propaganda'&&!specialOwned(id))return false;
    return (!search||normalize(card.textContent).includes(search))&&
      (filter==='all'||filter==='available'&&specialUnlocked(id)||filter==='owned'&&specialOwned(id)>0);
  });
  const pageSize=activityPageSize();
  const pages=Math.max(1,Math.ceil(eligible.length/pageSize));
  activityPage=Math.min(activityPage,pages-1);
  const showing=new Set(eligible.slice(activityPage*pageSize,(activityPage+1)*pageSize));
  for(const {card} of specialCards)card.hidden=!showing.has(card);
  let visible = 0;
  for (const definition of ACTIVITIES) {
    const item = getActivity(state, definition.id);
    const refs = cards.get(item.id);
    const matchesSearch = !search || `${t(item.name)} ${t(item.description)}`.toLocaleLowerCase(language).normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(search);
    const matchesFilter = filter === 'all' || (filter === 'available' && item.unlocked) || (filter === 'owned' && item.owned > 0);
    refs.card.hidden = !matchesSearch || !matchesFilter || !showing.has(refs.card);
    if (refs.card.hidden) continue;
    visible++;
    const quote = quotePurchase(state, item.id, quantity);
    refs.card.classList.toggle('is-locked', !item.unlocked);
    refs.card.classList.toggle('is-owned', item.owned > 0);
    refs.card.classList.toggle('can-afford', quote.ok);
    setText(refs.owned, `×${integer.format(item.owned)}`);
    refs.owned.setAttribute('aria-label', t(`${integer.format(item.owned)} unité${item.owned > 1 ? 's' : ''} possédée${item.owned > 1 ? 's' : ''}`));
    const rate=activityBusinessRate(state,item.id);
    // Keep financial cards aligned even for non-commercial activities.
    {
      const metric=(label,value,extraClass='')=>{
        const span=document.createElement('span');
        span.className='activity-metric '+extraClass;
        const caption=document.createElement('small');caption.textContent=t(label);
        const number=document.createElement('strong');number.textContent=value;
        span.append(caption,number);
        return span;
      };
      refs.effects.replaceChildren(
        metric('CA / s',money(rate?.grossPerSecond??0),'activity-metric-gross'),
        metric('Taxe',`${rate?.taxRate??0} %`,'activity-metric-tax'),
        metric('Citoyens / s',money(rate?.treasuryPerSecond??0),'activity-metric-net'),
      );
      const political=getActivityPoliticalOffer(state,item.id);
      if(political.communismOnPurchase||political.communismPerMinute){
        const communism=document.createElement('span');
        communism.className='activity-communism';
        communism.textContent=t(politicalBenefitText(political));
        refs.effects.append(communism);
      }
      if(political.corruptionOnPurchase||political.corruptionPerMinute){
        const risk=document.createElement('span');
        risk.className='activity-corruption';
        risk.textContent=t(politicalRiskText(political));
        refs.effects.append(risk);
      }
      if(item.id==='posters'&&(state.propagandaAgencies||0)>0){
        const legacy=document.createElement('span');
        legacy.className='activity-legacy-note';
        legacy.textContent=t('Anciennes agences de propagande');
        refs.effects.append(legacy);
      }
      if(!rate){
        const effects=effectsText(item.effects);
        if(effects){
          const extra=document.createElement('span');
          extra.className='activity-communism';
          extra.textContent=effects;
          refs.effects.append(extra);
        }
      }
    }
    const cooperative=COOPERATIVE_CORRUPTION_PREVENTION[item.id];
    if(cooperative){
      const safeguard=document.createElement('span');
      safeguard.className='activity-cooperative-effect';
      const effectiveCount=Math.min(item.owned,cooperative.maxUnits);
      safeguard.textContent=t(`🛡️ −${format(cooperative.perUnit*100)} % de corruption nouvelle par établissement · protection actuelle : ${format(effectiveCount*cooperative.perUnit*100)} % (jusqu'à ${cooperative.maxUnits} établissements)`);
      refs.effects.append(safeguard);
    }
    refs.unlock.hidden = item.unlocked;
    setText(refs.unlock, `Déblocage à ${format(item.unlock)} de communisme`);
    const convertible=Object.hasOwn(CONVERSION_TARGETS,item.id);
    refs.conversionBox.hidden=!convertible||item.owned===0;
    if(convertible){
      refreshConversionTargets(refs.conversionSelect,item.id);
      const offer=quoteActivityConversion(state,item.id,refs.conversionSelect.value);
      refs.convertButton.disabled=!canWrite||!offer.ok||!offer.available;
      setText(refs.convertButton,offer.ok?
        `Transformer 1 · frais ${money(offer.cost)}`:
        !refs.conversionSelect.options.length?'Aucun autre établissement débloqué':
        offer.reason==='not-owned'?'Aucun commerce à transformer':
        'Transformation indisponible');
    }
    refs.button.disabled = !canWrite || !quote.ok;
    setText(refs['buy-label'], !item.unlocked ? 'Verrouillé' : item.owned >= RULES.maxOwned ? 'Maximum atteint' : `Acheter${quote.quantity > 1 ? ` ×${integer.format(quote.quantity)}` : ''}`);
    const cost = quote.ok ? quote.cost : item.cost;
    setText(refs.price, money(cost));
    refs.button.setAttribute('aria-label', t(!item.unlocked ? `${item.name} : déblocage à ${format(item.unlock)} de communisme` : `Acheter ${quote.quantity || 1} ${item.name}, ${format(cost)} roubles`));
    refs.button.title = t(!item.unlocked ? `Il manque ${format(item.unlock - state.communism)} points de communisme.` : !quote.ok ? 'Produis davantage de roubles pour cet achat.' : 'Les achats par lot utilisent le budget disponible.');
  }
  if ($('activity-empty')) $('activity-empty').hidden = eligible.length > 0;
  setText($('activity-count'),`${eligible.length} achats · page ${activityPage+1}/${pages}`);
  setText($('activity-page-status'),`Page ${activityPage+1} sur ${pages}`);
  const prev=$('activity-page-prev'),next=$('activity-page-next');
  if(prev)prev.disabled=activityPage===0;
  if(next)next.disabled=activityPage>=pages-1;
  $('activity-pagination')?.toggleAttribute('hidden',pages===1);
}

const goalNodes = new Map();
function renderGoals() {
  const list = $('goals-list');
  if (!list) return;
  for (const goal of getGoals(state)) {
    if (!goalNodes.has(goal.id)) {
      const item = document.createElement('li');
      item.className = 'goal-item';
      item.innerHTML = '<span class="goal-marker" aria-hidden="true"></span><div class="goal-copy"><strong class="goal-title"></strong><p class="goal-description"></p><span class="goal-count"></span><progress class="goal-progress" max="1"></progress></div>';
      list.append(item);
      goalNodes.set(goal.id, item);
    }
    const item = goalNodes.get(goal.id);
    item.classList.toggle('is-complete', goal.complete);
    setText(item.querySelector('.goal-marker'), goal.complete ? '✓' : String([...goalNodes.keys()].indexOf(goal.id) + 1).padStart(2, '0'));
    setText(item.querySelector('.goal-title'), goal.title);
    setText(item.querySelector('.goal-description'), goal.description);
    setText(item.querySelector('.goal-count'), goal.complete ? 'Accompli' : `${format(Math.min(goal.current, goal.target))} / ${format(goal.target)}`);
    const progress = item.querySelector('progress');
    progress.value = goal.progress;
    progress.setAttribute('aria-label', t(goal.title));
  }
}

function syncStakhanovPenaltyVisibility() {
  const audio=$('anthem-audio');
  const penalty=document.querySelector('.production-ideology-cost');
  if(penalty)penalty.hidden=Boolean(audio&&!audio.paused&&!audio.ended&&audio.currentTime<ANTHEM_END_SECONDS);
}

function showMeasure({ screen, target, activity }) {
  setScreen(screen);
  let destination = target ? $(target) : null;
  if (activity) {
    const card = cards.get(activity)?.card;
    if (!card) return;
    const list = $('activity-list');
    filter = 'all';
    search = '';
    const searchField = $('activity-search');
    if (searchField) searchField.value = '';
    updateActivityFilter();
    activityPage = Math.floor([...list.querySelectorAll('.activity-card')].indexOf(card) / activityPageSize());
    renderActivities();
    const control = card.querySelector('.buy-button');
    destination = control && !control.disabled && !control.closest('[hidden]') ? control : card;
  }
  if (!destination) return;
  const focusTarget = destination.disabled ? destination.closest('article') ?? destination.parentElement : destination;
  if (focusTarget.tabIndex < 0) focusTarget.tabIndex = -1;
  focusTarget.classList.add('measure-target');
  focusTarget.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  focusTarget.focus({ preventScroll: true });
}

function updateSectorBadge(screen, active) {
  for (const button of document.querySelectorAll(`button[data-screen="${screen}"]`)) {
    button.classList.toggle('needs-attention', active);
    if (active) button.setAttribute('aria-describedby', 'sector-attention-description');
    else button.removeAttribute('aria-describedby');
  }
}

function renderSectorAlerts(screen, alerts) {
  updateSectorBadge(screen, alerts.length > 0);
  const container = $(`attention-${screen}`);
  container.hidden = alerts.length === 0;
  const signature = JSON.stringify(alerts.map(({ id, measures }) => [id, ...measures.map(({ screen, target }) => [screen, target])]));
  let view = sectorAlertViews.get(screen);
  if (signature !== view?.signature) {
    const cards = alerts.map(({ measures }) => {
      const card = document.createElement('article');
      card.className = 'sector-alert';
      const title = document.createElement('h3');
      const summary = document.createElement('p');
      const list = document.createElement('ul');
      const rows = measures.map(measure => {
        const row = document.createElement('li');
        const detail = document.createElement('span');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'measure-link';
        button.addEventListener('click', () => showMeasure(measure));
        row.append(detail, button);
        list.append(row);
        return { detail, button };
      });
      card.append(title, summary, list);
      return { card, title, summary, rows };
    });
    container.replaceChildren(...cards.map(({ card }) => card));
    view = { signature, cards };
    sectorAlertViews.set(screen, view);
  }
  alerts.forEach(({ title, summary, measures }, index) => {
    const card = view.cards[index];
    setText(card.title, title);
    setText(card.summary, summary);
    measures.forEach(({ label, detail }, index) => {
      const row = card.rows[index];
      setText(row.detail, detail);
      setText(row.button, label);
    });
  });
}

function renderAttention(stats) {
  const projects = stats.publicProjects;
  const publicAlerts = [];
  const measure = (project, label, context = '') => {
    const budget = projects[project];
    const missing = Math.max(0, budget.cost - stats.publicBudget);
    const price = missing > 0 ? `Il manque ${money(missing)} en caisse.` : `Coût ${money(budget.cost)}.`;
    return { screen: 'public', target: `public-project-${project}`, label, detail: [context, price].filter(Boolean).map(t).join(' ') };
  };
  if (stats.crisesPending > 0) publicAlerts.push({
    id: 'economic-crises', title: 'Crises économiques', summary: 'Finance les interventions pour rétablir les services et la collecte fiscale.',
    measures: [measure('crisis', 'Ouvrir la gestion des crises', `Interventions restantes ${integer.format(stats.crisesPending)}.`)],
  });
  if (projects.needs.pending > 0) publicAlerts.push({
    id: 'public-needs', title: 'Besoins collectifs en attente', summary: projects.needs.name,
    measures: [measure('needs', 'Ouvrir le financement du besoin', `Demandes restantes ${integer.format(projects.needs.pending)}.`)],
  });
  const infrastructure = stats.business.infrastructure;
  const infrastructureMeasures = [['services', 'Services publics'], ['transport', 'Transports publics'], ['housing', 'Logements coopératifs']]
    .filter(([id]) => infrastructure.missing[id] > 0)
    .map(([id, label]) => measure(id, label, `Niveau ${integer.format(projects[id].level)} sur ${integer.format(infrastructure.required[id])}.`));
  if (infrastructureMeasures.length) publicAlerts.push({
    id: 'infrastructure', title: 'Équipements à renforcer', summary: 'Atteins les niveaux requis pour supprimer les frais d’urgence.',
    measures: infrastructureMeasures,
  });
  renderSectorAlerts('public', publicAlerts);

  updateSectorBadge('world', getDiplomaticCrises(state).length>0);
  renderSectorAlerts('plan', stats.plan.status === 'ready' ? [{
    id: 'plan-reward', title: 'Récompense du plan à recevoir', summary: 'Encaisse la récompense du plan terminé.',
    measures: [{ screen: 'plan', target: 'plan-button', label: 'Aller à la récompense',
      detail: `${money(stats.plan.reward)} · ${communismRewardText(stats.plan.communismReward)}` }],
  }] : []);
}

let corruptionSourcesSignature='';
function renderCorruptionSources(integrity){
 const list=$('corruption-sources');
 if(!list)return;
 setText($('home-corruption-rate'),`+${formatCorruptionRate(integrity.net)} / min`);
 list.hidden=!integrity.sources.length;
 $('corruption-gross-label').hidden=list.hidden;
 $('corruption-no-sources').hidden=!!integrity.sources.length;
 const prevention=$('corruption-prevented');
 prevention.hidden=integrity.cooperativePrevention<=0;
 setText(prevention,`Coopératives : −${formatCorruptionRate(integrity.cooperativeIntercepted)} / min · protection ${format(integrity.cooperativePrevention*100)} %`);
 const civic=$('corruption-civic-prevented');
 civic.hidden=integrity.civicPrevention<=0;
 setText(civic,`Institutions citoyennes : −${formatCorruptionRate(integrity.intercepted)} / min · protection ${format(integrity.civicPrevention*100)} %`);
 const signature=JSON.stringify(integrity.sources);
 if(signature===corruptionSourcesSignature)return;
 corruptionSourcesSignature=signature;
 list.replaceChildren(...integrity.sources.map(source=>{
  const row=document.createElement('li');
  const name=document.createElement('span');
  const value=document.createElement('strong');
  name.textContent=t(source.name);
  value.textContent=`+${formatCorruptionRate(source.rate)} / min`;
  row.append(name,value);
  return row;
 }));
}
let lastDisplayedCrises=state.crisesPending;
let lastDisplayedNeeds=state.publicNeedsPending;
function render() {
  syncStakhanovPenaltyVisibility();
  if(canWrite&&ensureWaveCommunismAnchor(world,state)){dirty=true;save();}
  const stats = getStats(state);
  const economicNotices=[];
  if(stats.crisesPending>lastDisplayedCrises)
    economicNotices.push(t(`Nouvelle crise économique : +${stats.crisesPending-lastDisplayedCrises} corruption · consulte la caisse.`));
  lastDisplayedCrises=stats.crisesPending;
  const pendingNeeds=stats.publicProjects.needs.pendingDetails;
  for(const need of pendingNeeds.slice(lastDisplayedNeeds)){
    economicNotices.push(t(need.corruptionPerMinute>0
      ? `Nouveau besoin : ${need.name} · +${formatCorruptionRate(need.corruptionPerMinute)} corruption/min tant qu’il reste en attente.`
      : `Nouveau besoin : ${need.name} · aucune corruption.`));
  }
  lastDisplayedNeeds=pendingNeeds.length;
  if(economicNotices.length)notify(economicNotices.join(' '));
  const anthemReward=getAnthemReward(state);
  $('anthem-button')?.classList.toggle('has-scaled-reward',anthemReward>10);
  setText($('anthem-status'),`+${format(anthemReward)} points communisme`);
  $('anthem-button')?.setAttribute('aria-label',
    t(`Écouter L’Internationale · +${format(anthemReward)} points de communisme à la fin`));
  $('produce-button').disabled = !canWrite;
  for (const id of ['import-save', 'reset-open', 'reset-confirm']) { if ($(id)) $(id).disabled = !canWrite; }
  setText($('balance'), format(stats.publicBudget));
  setText($('home-balance'),format(stats.publicBudget));
  setText($('home-communism'),format(stats.communism));
  setText($('home-production'),format(stats.publicPerClick));
  setText($('home-taxes'),format(stats.business.taxesCollectedPerSecond));
  setText($('home-commerce'),format(stats.business.businessIncomePerSecond));
  setText($('citizen-count'),integer.format(getCitizenCount(world)));
  setText($('citizen-income'),money(stats.cash));
  setText($('home-corruption'),`${format(stats.corruption)} points`);
  renderCorruptionSources(stats.corruptionBreakdown);
  const worldTrust=getConfidence(state);
  setText($('home-confidence'),`${format(worldTrust*100)} % de confiance`);
  setText($('corruption-value'),format(stats.corruption));
  const offer=getUSImportOffer(world,state);
  setText($('import-owned'),`×${integer.format(offer.count)}`);
  const importRate=activityBusinessRate(state,'us-imports');
  setText($('import-gross'),money(importRate.grossPerSecond));
  setText($('import-tax'),`${importRate.taxRate} %`);
  setText($('import-net'),money(importRate.treasuryPerSecond));
  $('import-risk')?.classList.toggle('activity-communism',!offer.capitalist);
  $('import-risk')?.classList.toggle('activity-corruption',offer.capitalist);
  renderInvestmentPolitics('import',offer);
  if($('import-buy')){
    $('import-buy').disabled=!canWrite||!offer.available;
    setInvestmentPurchase($('import-buy'),state.communism<150?'Verrouillé':'Acheter',offer.cost);
  }
  const importTarget=$('import-conversion-target');
  const importButton=$('import-convert');
  if(importTarget&&importButton){
    importTarget.closest('label').hidden=offer.count===0;importButton.hidden=offer.count===0;
    refreshConversionTargets(importTarget,'us-imports');
    const conversion=quoteActivityConversion(state,'us-imports',importTarget.value);
    importButton.disabled=!canWrite||!conversion.ok||!conversion.available;
    setText(importButton,conversion.ok?
      `Transformer 1 · frais ${money(conversion.cost)}`:
      'Aucune importation à transformer');
  }
  const bureau=getBureaucracyOffer(state);
  renderInvestmentPolitics('bureaucracy',bureau);
  setText($('bureaucracy-agents'),integer.format(bureau.count*5));
  setText($('bureaucracy-gain'),'+2 %');
  setText($('bureaucracy-owned'),`×${integer.format(bureau.count)}`);
  if($('bureaucracy-buy')){
    $('bureaucracy-buy').disabled=!canWrite||!bureau.available;
    setInvestmentPurchase($('bureaucracy-buy'),state.communism<25?'Verrouillé':'Renforcer',bureau.cost);
  }
  const propaganda=getPropagandaOffer(state);
  renderInvestmentPolitics('propaganda',propaganda);
  setText($('propaganda-owned'),`${propaganda.count} agence${propaganda.count>1?'s':''}`);

  for(const id of ['mobilization','institute']){
    const offer=getIdeologyInstitutionOffer(state,id);
    if(!offer)continue;
    setText($(id+'-owned'),`×${integer.format(offer.count)}`);
    setText($(id+'-benefit'),`+${format(offer.communismPerMinute)}`);
    setText($(id+'-capacity'),`${integer.format(offer.count)} / ${integer.format(offer.max)}`);
    renderInvestmentPolitics(id,offer);
    const button=$(id+'-buy');
    if(button){
      button.disabled=!canWrite||!offer.available;
      setInvestmentPurchase(button,offer.count>=offer.max?'Maximum atteint':
        offer.locked?'Verrouillé':'Construire',offer.count>=offer.max?null:offer.cost);
    }
  }
  setText($('bilateral-owned'),`×${integer.format(world.bilateral.length)}`);
  setText($('bilateral-count'),integer.format(world.bilateral.length));
  setText($('bilateral-gain'),'+1 %');
  setText($('investments-corruption'),format(stats.corruption));
  setText($('investments-corruption-rate'),`+${formatCorruptionRate(stats.corruptionPerMinute)} / min`);
  refreshBilateralSelector();
  const bilateralId=$('bilateral-country')?.value;
  const agreement=bilateralId?getBilateralOffer(world,state,bilateralId):null;
  renderInvestmentPolitics('bilateral',agreement);
  for(const update of specialConversionUpdates)update();
  if($('bilateral-buy')){
    $('bilateral-buy').disabled=!canWrite||!agreement?.available;
    setInvestmentPurchase($('bilateral-buy'),!agreement?'Aucun pays disponible':agreement.signed?'Accord déjà conclu':
      state.communism<100?'Verrouillé':'Signer',agreement?.cost??null);
  }
  setText($('production-rate'), format(stats.publicPerClick));
  setText($('tax-rate'), format(stats.business.taxesCollectedPerSecond));
  setText($('communism'), format(stats.communism));
  setText($('communism-per-minute'), `+${format(stats.communismPerMinute)} / min`);
  setText($('home-communism-per-minute'), `+${format(stats.communismPerMinute)} / min`);
  setText($('owned-count'), integer.format(stats.totalOwned));
  setText($('owned-label'), stats.totalOwned > 1 ? ' activités' : ' activité');
  setText($('produce-gain'), `+${money(stats.publicPerClick)} / clic`);
  setText($('finance-gross'),money(stats.business.grossPerSecond));
  setText($('finance-taxes'),money(stats.business.taxesCollectedPerSecond));
  setText($('finance-business-income'),money(stats.business.businessIncomePerSecond));
  setText($('finance-net'),money(stats.business.taxesCollectedPerSecond));
  setText($('finance-countdown'),duration(stats.business.secondsUntilPayout*1000));
  setText($('public-budget'),money(stats.publicBudget));
  const reserveLoss=stats.business.corruptionReserveLossPerSecond;
  const publicNetRate=stats.business.taxesCollectedPerSecond-stats.business.infrastructure.costPerSecond-reserveLoss;
  setText($('public-corruption-loss'),money(stats.business.corruptionLossPerSecond));
  setText($('public-budget-rate'),`${publicNetRate>=0?'+':'−'}${money(Math.abs(publicNetRate))} / s · solde public`);
  setText($('public-collected'),money(stats.publicTaxesCollected));
  setText($('public-cost-index'),`Tarifs publics indexés sur le chiffre d’affaires : ×${format(stats.publicCostScale)} (base : 10 ₽/s).`);
  const infrastructure=stats.business.infrastructure;
  const missingInfrastructure=Object.values(infrastructure.missing).some(count=>count>0);
  const infrastructureStatus=$('public-infrastructure-status');
  if(infrastructureStatus){
    infrastructureStatus.hidden=!missingInfrastructure;
    if(missingInfrastructure){
      const taxes=stats.business.taxesCollectedPerSecond;
      const shortage=Math.max(0,infrastructure.costPerSecond-taxes);
      setText(infrastructureStatus,`⚠ Équipements insuffisants : entretien d’urgence −${money(infrastructure.costPerSecond)}/s sur la caisse publique. ${shortage>0?`Déficit public : ${money(shortage)}/s après épuisement de la caisse.`:'Les recettes fiscales couvrent encore les frais, mais les moyens disponibles pour investir diminuent.'}`);
    }
  }
  setText($('public-crises'),stats.crisesPending?
    `⚠ ${stats.crisesPending} difficulté${stats.crisesPending>1?'s':''} en cours · les services publics ont besoin de soutien.`:
    '✓ Situation stable · aucun incident à gérer pour le moment.');
  $('public-crises')?.classList.toggle('has-crisis',stats.crisesPending>0);
  const integrity=stats.corruptionBreakdown;
  setText($('public-integrity-status'),`🛡️ Prévention : ${format(integrity.cooperativePrevention*100)} % par les coopératives (max ${format(COOPERATIVE_PREVENTION_MAX*100)} %) + ${format(integrity.civicPrevention*100)} % par les institutions (max 10 %) · corruption nouvelle : +${formatCorruptionRate(integrity.net)} /min`);
  $('public-integrity-status')?.classList.toggle('is-improving',integrity.totalPrevention>0);
  const projects=stats.publicProjects;
  const needs=projects.needs;
  if($('public-needs-card'))$('public-needs-card').hidden=!needs.pending;
  setText($('public-needs-title'),needs.name);
  setText($('public-needs-description'),needs.description);
  setText($('public-needs-risk'),needs.corruptionPerMinute>0
    ? `⚠ Ce besoin non financé : +${formatCorruptionRate(needs.corruptionPerMinute)} corruption/min.`
    : 'Ce besoin ne génère aucune corruption.');
  setText($('public-needs-total-risk'),`Tous les besoins en attente : +${formatCorruptionRate(needs.pendingCorruptionPerMinute)} corruption/min (brute).`);
  for(const name of ['services','solidarity','crisis','transport','housing','audit','maintenance','needs','transparency','inspectorates']){
    const offer=projects[name];
    const button=$('public-project-'+name);
    const progress=['transparency','inspectorates'].includes(name)?`${offer.level}/${offer.maxLevel} · Requis pour certains événements diplomatiques · 5 % de prévention par établissement`:
      name==='needs'?`${offer.pending} besoin${offer.pending>1?'s':''} collectif${offer.pending>1?'s':''} en attente · les équipements demandent du soutien`:
      name==='crisis'?`${stats.crisesPending} intervention${stats.crisesPending>1?'s':''} nécessaire${stats.crisesPending>1?'s':''}`:
      name==='audit'?`${offer.charges}/${offer.maxCharges} inspections en réserve · ${offer.charges===offer.maxCharges?'réserve pleine':`prochaine charge dans ${duration(offer.cooldownMs)}`} · −30 % de corruption par inspection`:
      name==='maintenance'?'Mission renouvelable · entretien préventif':
      `Développement ${offer.level}/${offer.maxLevel}${offer.locked&&!offer.fullyDeveloped?' · nouveaux paliers avec la croissance':''}${['services','transport','housing'].includes(name)&&infrastructure.required[name]>0?` · minimum requis ${infrastructure.required[name]}${infrastructure.missing[name]>0?' ⚠ insuffisant':' ✓'}`:''}`;
    setText($('public-project-'+name+'-level'),progress);
    if(button){
      button.disabled=!canWrite||!offer.available;
      setText(button,offer.locked?(name==='crisis'?'Aucune crise':name==='audit'?(offer.cooldownActive?`Disponible dans ${duration(offer.cooldownMs)}`:'Comptes assainis'):name==='needs'?'Aucune demande en attente':name==='maintenance'?'Équipements en état':offer.fullyDeveloped?'Programme achevé':'En attente de développement'):
        `${name==='audit'?`Inspecter (${offer.charges}/${offer.maxCharges})`:name==='transparency'?'Construire':name==='inspectorates'?'Ouvrir':name==='needs'?'Financer':name==='maintenance'?'Entretenir':name==='crisis'?'Intervenir':'Investir'} · ${money(offer.cost)}`);
    }
  }
  for(const button of document.querySelectorAll('[data-tax-policy]')){
    const active=button.dataset.taxPolicy===stats.business.taxPolicy;
    const forecast=getBusinessEconomyForPolicy(state,button.dataset.taxPolicy);
    const preview=button.querySelector('[data-policy-preview]');
    if(preview)setText(preview,`${TAX_POLICIES[button.dataset.taxPolicy]} %`);
    const estimate=button.querySelector('[data-policy-estimate]');
    if(estimate)setText(estimate,`≈ ${money(forecast.taxesCollectedPerSecond)}/s pour la caisse`);
    button.classList.toggle('is-active',active);
    button.setAttribute('aria-pressed',String(active));button.disabled=!canWrite;
  }
  const taxInput=$('custom-tax-rate');
  const taxApply=$('custom-tax-apply');
  if(taxInput){
    if(taxInput.dataset.applied!==String(stats.business.taxRate)){
      taxInput.value=String(stats.business.taxRate);
      taxInput.dataset.applied=String(stats.business.taxRate);
    }
    taxInput.disabled=!canWrite;
  }
  if(taxApply)taxApply.disabled=!canWrite;
  setText($('active-tax-rate'),`${stats.business.taxRate} %`);
  setText($('finance-tip'),stats.business.owned
    ? `${integer.format(stats.business.owned)} entreprise${stats.business.owned>1?'s':''} · les bénéfices sont versés aux citoyens et les taxes financent tes achats chaque seconde.`
    : 'Achète une entreprise pour percevoir des revenus chaque seconde.');
  setText($('session-stats'), `${integer.format(stats.clicks)} clics · ${format(stats.totalEarned)} roubles produits · ${integer.format(stats.plan.completed)} plans terminés`);
  setText($('inflation-value'), `${stats.taxInflation} % inflation · ${format(stats.corruption)} corruption`);
  const { remaining, limit } = stats.cleanupQuota;
  setText($('cleanup-quota'), remaining > 0
    ? `Assainissement · ${remaining}/${limit} utilisations disponibles aujourd’hui.`
    : 'Quota d’assainissement atteint. De nouveau disponible à minuit.');
  const inflationButton = $('inflation-button');
  if(inflationButton){
    inflationButton.disabled=!canWrite||!stats.canReduceInflation;
    setText(inflationButton,stats.corruption>=1&&state.worldEconomyEnabled
      ? `Assainir · ${money(stats.cleanupCost)} de caisse publique`
      : stats.corruption>=1?'Réduire la corruption':'Réduire l’inflation');
  }
  const plan = stats.plan;
  const planButton = $('plan-button');
  const progress = $('plan-progress');
  if (progress) {
    const ratio = plan.unlocked ? plan.status === 'ready' ? 1 : plan.status === 'running' ? Math.max(0, 1 - plan.remainingMs / plan.durationMs) : 0 : Math.min(1, stats.communism / RULES.planUnlock);
    if ('value' in progress) { progress.max = 1; progress.value = ratio; }
    else { progress.style.width = `${ratio * 100}%`; progress.setAttribute('aria-valuenow', String(Math.round(ratio * 100))); }
  }
  if (planButton) {
    planButton.disabled = !canWrite || !plan.unlocked || plan.status === 'running';
    setText(planButton, !plan.unlocked ? 'Plan verrouillé' : plan.status === 'ready' ? 'Recevoir la récompense' : plan.status === 'running' ? 'Plan en cours' : 'Lancer le plan');
  }
  setText($('plan-status'), !plan.unlocked ? `À ${format(RULES.planUnlock)} points de communisme` : plan.status === 'ready' ? 'Objectif atteint. La récompense est prête.' : plan.status === 'running' ? 'La production suit son cours.' : 'Prêt à lancer');
  setText($('plan-reward'), money(plan.reward));
  setText($('plan-communism-reward'), communismRewardText(plan.communismReward));
  setText($('plan-countdown'), !plan.unlocked ? `${format(stats.communism)} / ${format(RULES.planUnlock)}` : plan.status === 'ready' ? 'Terminé' : plan.status === 'running' ? duration(plan.remainingMs) : duration(plan.durationMs));
  renderAttention(stats);
  renderActivities();
  renderGoals();
  renderWorld();
}

function showOffline(info) {
  if (!info || info.earned <= 0 || info.elapsedMs < 60000) return;
  setText($('offline-earned'), format(info.earned));
  setText($('offline-duration'), `${duration(info.creditedMs)} de recettes${info.capped ? ' — absence limitée à 8 heures de gains' : ' pendant ton absence'}.`);
  openDialog('offline-dialog');
}

createActivityCards();
render();

$('produce-button').addEventListener('click', event => {
  if (!canWrite) return;
  advance(state);
  const anthemPlaying=Boolean(anthemAudio&&!anthemAudio.paused&&!anthemAudio.ended&&anthemAudio.currentTime<ANTHEM_END_SECONDS);
  const result = clickProduce(state,{anthemPlaying});
  changed();
  if (!reduceMotion.matches) {
    const button = event.currentTarget;
    button.classList.remove('is-pressed');
    requestAnimationFrame(() => button.classList.add('is-pressed'));
    setTimeout(() => button.classList.remove('is-pressed'), 160);
  }
  // One concise announcement per second avoids flooding screen readers.
  if (Date.now() - lastAnnouncement > 1000) {
    $('produce-button').setAttribute('aria-label', t(anthemPlaying
      ? `Pousser la production : ${numbers.format(result.taxCollected??result.earned)} roubles gagnés`
      : `Pousser la production : ${numbers.format(result.taxCollected??result.earned)} roubles gagnés, ${numbers.format(result.communismLost)} communisme perdu`));
    lastAnnouncement = Date.now();
  }
});

function updateActivityFilter() {
  for (const button of document.querySelectorAll('[data-filter]')) {
    const active = button.dataset.filter === filter;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

for (const button of document.querySelectorAll('[data-filter]')) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    activityPage=0;
    updateActivityFilter();
    renderActivities();
  });
}
$('activity-search')?.addEventListener('input', event => {
  search = event.currentTarget.value.trim().toLocaleLowerCase(language).normalize('NFD').replace(/\p{Diacritic}/gu, '');
  activityPage=0;
  renderActivities();
});
for(const width of ['(max-width: 700px)','(max-width: 1100px)']){
  const media=window.matchMedia(width);
  media.addEventListener('change',()=>{
    const oldPageSize=lastActivityPageSize;
    const nextPageSize=activityPageSize();
    activityPage=Math.floor(activityPage*oldPageSize/nextPageSize);
    lastActivityPageSize=nextPageSize;
    renderActivities();
  });
}
for(const [id,delta] of [['activity-page-prev',-1],['activity-page-next',1]]){
  $(id)?.addEventListener('click',()=>{
    activityPage=Math.max(0,activityPage+delta);
    renderActivities();
    document.querySelector('.activity-toolbar')?.scrollIntoView({block:'start',behavior:reduceMotion.matches?'auto':'smooth'});
  });
}
$('buy-quantity')?.addEventListener('change', event => {
  quantity = event.currentTarget.value === 'max' ? 'max' : Number(event.currentTarget.value);
  renderActivities();
});
$('plan-button')?.addEventListener('click', () => {
  if (!canWrite) return;
  const now = Date.now();
  advance(state, now);
  const ready = state.plan.status === 'ready';
  const result = ready ? claimPlan(state, now) : startPlan(state, now);
  if (result.ok) {
    changed();
    notify(ready ? `Plan accompli · +${money(result.earned)} · ${communismRewardText(result.communism)}` : 'Le plan quinquennal est lancé.');
  }
});
$('inflation-button')?.addEventListener('click', () => {
  if (!canWrite) return;
  const now = Date.now();
  advance(state, now);
  const result = reduceInflation(state, now);
  if(result.ok){
    changed();
    notify(result.corruptionReduced
      ? `Corruption réduite de ${format(result.corruptionReduced)} · ${money(result.spent||0)} de budget public mobilisés`
      : `Inflation des taxes : −1 point · +1 communisme · +${money(result.earned)}`);
  } else if(result.reason==='public-funds'){
    notify('Caisse publique insuffisante pour financer une enquête anticorruption.');
  } else if (result.reason === 'cleanup-quota') {
    render();
  }
});

function updateNavigation() {
  const selected = location.hash || '#command-panel';
  for (const link of document.querySelectorAll('.mobile-nav a')) {
    const active = link.getAttribute('href') === selected;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', updateNavigation);
updateNavigation();

$('help-button')?.addEventListener('click', () => openDialog('help-dialog'));
$('settings-button')?.addEventListener('click', () => openDialog('settings-dialog'));
for (const button of document.querySelectorAll('[data-open-dialog]')) {
  button.addEventListener('click', () => openDialog(button.dataset.openDialog));
}
for (const button of document.querySelectorAll('[data-close-dialog]')) {
  button.addEventListener('click', () => closeDialog(button.closest('dialog')));
}
$('offline-dismiss')?.addEventListener('click', () => closeDialog($('offline-dialog')));
$('reset-open')?.addEventListener('click', () => { closeDialog($('settings-dialog')); openDialog('reset-dialog'); });
$('reset-confirm')?.addEventListener('click', () => {
  if (!canWrite) return;
  state = createState();
  world = createWorld();
  selectedBilateralCountry='';
  save({ backup: true });
  requestAnimationFrame(showCountryDialog);
  render();
  closeDialog($('reset-dialog'));
  notify('Nouvelle partie. La première fabrique t’attend.');
});

$('export-save')?.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({...exportState(state),world}, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ussr-simulator-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  notify('Sauvegarde exportée. Conserve ce fichier pour retrouver ta partie.');
});
$('import-save')?.addEventListener('change', async event => {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > RULES.maxSaveBytes) throw new Error('Fichier trop volumineux : la limite est de 1 Mo.');
    const raw = JSON.parse(await file.text());
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== RULES.saveVersion || !raw.owned || typeof raw.owned !== 'object' || Array.isArray(raw.owned) || typeof raw.cash !== 'number') {
      throw new Error('Ce fichier n’est pas une sauvegarde compatible de cette version du jeu.');
    }
    if (!canWrite) throw new Error('La partie est active dans un autre onglet. Ferme-le avant de réessayer.');
    const imported = hydrateState(raw);
    state = imported;
    world=hydrateWorld(raw.world);
    state.importsOwned=world.usImports;state.usCapitalist=!world.partners.includes(USA_COUNTRY_ID);state.bilateralAgreements=world.bilateral.length;if(!state.worldEconomyEnabled){state.publicBudget=Math.min(RULES.maxNumber,state.publicBudget+state.cash);state.cash=0;}state.worldEconomyEnabled=true;
    save({ backup: true });
    if(!world.origin)requestAnimationFrame(showCountryDialog);
    render();
    closeDialog($('settings-dialog'));
    notify(imported.recovered ? 'Partie importée. Quelques valeurs invalides ont été corrigées.' : 'Partie importée. Bon retour !');
  } catch (error) {
    notify(error instanceof SyntaxError ? 'Le fichier JSON est illisible. Ta partie actuelle est conservée.' : error.message || 'Import impossible. Ta partie actuelle est conservée.');
  } finally { input.value = ''; }
});

// Wall-clock deltas are accounted for by the engine, including a suspended tab.
setInterval(() => {
  if (document.hidden || !canWrite) return;
  const result = advance(state);
  if (result.elapsedMs > 0) dirty = true;
  updateDiplomacy();
  render();
}, 500);
setInterval(() => { if (!document.hidden && dirty) save(); }, 2500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  else if (canWrite) {
    const result = advance(state);
    updateDiplomacy();
    render();
    showOffline(result);
    save();
  }
});
window.addEventListener('pagehide', () => {
  save();
  if (releaseSession) { releaseSession(); releaseSession = null; canWrite = false; sessionRequested = false; }
});
window.addEventListener('pageshow', event => { if (event.persisted) acquireSession(); });
window.addEventListener('storage', event => {
  if (event.key !== SAVE_KEY || !event.newValue) return;
  // Keep multiple open tabs in step instead of repeatedly overwriting one save.
  try { if (localStorage.getItem(SAVE_KEY) !== event.newValue) return; } catch { return; }
  const incoming = hydrateState(event.newValue);
  if (!incoming.recovered) { state = incoming;try { const other=localStorage.getItem(WORLD_KEY);if(other)world=hydrateWorld(JSON.parse(other));state.importsOwned=world.usImports;state.usCapitalist=!world.partners.includes(USA_COUNTRY_ID);state.bilateralAgreements=world.bilateral.length;if(!state.worldEconomyEnabled){state.publicBudget=Math.min(RULES.maxNumber,state.publicBudget+state.cash);state.cash=0;}state.worldEconomyEnabled=true; } catch {} dirty = false; render(); }
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  if ($('install-button')) $('install-button').hidden = false;
});
$('install-button')?.addEventListener('click', async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $('install-button').hidden = true;
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  if ($('install-button')) $('install-button').hidden = true;
  notify('Le jeu est installé sur ton appareil.');
});
// During browser playtesting, no service worker is registered.
// The index page unregisters older workers without altering localStorage.

if (state.recovered) {
  try { if (rawSave) localStorage.setItem(BACKUP_KEY, rawSave); } catch { /* The visible storage warning covers this case. */ }
  notify('La sauvegarde contenait des valeurs invalides. Une partie récupérée a été chargée.');
}
// A single writer prevents two game tabs from overwriting each other's actions.
// Web Locks are origin-scoped and are automatically released with the page.
function showSessionWarning(){
 let warning=$('other-tab-warning');
 if(!warning){
   warning=document.createElement('div');
   warning.id='other-tab-warning';
   warning.className='storage-warning game-session-warning';
   warning.setAttribute('role','status');
   const message=document.createElement('p');
   message.textContent=t('Une autre page garde la main sur cette partie. Tu peux reprendre les achats ici sans effacer ta sauvegarde.');
   const button=document.createElement('button');
   button.id='takeover-session';
   button.type='button';
   button.textContent=t('Reprendre la partie sur cet onglet');
   button.addEventListener('click',()=>{
     sessionChannel?.postMessage({type:'release-request'});
     acquireSession(true);
   });
   warning.append(message,button);
   // Keep recovery accessible from every screen, even if the settings panel is hidden.
   document.body.append(warning);
 }
 warning.hidden=false;
}
sessionChannel?.addEventListener('message',event=>{
 if(event.data?.type!=='release-request'||!canWrite)return;
 save();
 canWrite=false;
 if(releaseSession){const resolve=releaseSession;releaseSession=null;resolve();}
 showSessionWarning();
 render();
});
function acquireSession(force=false){
 // A forced takeover must not wait behind an obsolete tab's lock.
 // The existing save is reloaded only after this tab obtains ownership.
 if(sessionRequested)return;
 sessionRequested=true;
 if(!('locks' in navigator)){
   canWrite=true;sessionRequested=false;updateDiplomacy();render();showOffline(getStats(state).offline);save();return;
 }
 if(!canWrite)showSessionWarning();
 const options=force?{steal:true}:{ifAvailable:true};
 navigator.locks.request(SAVE_KEY,options,async lock=>{
   if(!lock){sessionRequested=false;showSessionWarning();return;}
   try{
     const current=localStorage.getItem(SAVE_KEY);
     if(current)state=hydrateState(current);
     const other=localStorage.getItem(WORLD_KEY);
     if(other)world=hydrateWorld(JSON.parse(other));
     state.importsOwned=world.usImports;
     state.usCapitalist=!world.partners.includes(USA_COUNTRY_ID);
     state.bilateralAgreements=world.bilateral.length;
     if(!state.worldEconomyEnabled){state.publicBudget=Math.min(RULES.maxNumber,state.publicBudget+state.cash);state.cash=0;}state.worldEconomyEnabled=true;
   }catch{storageFailure();}
   canWrite=true;
   const warning=$('other-tab-warning');if(warning)warning.hidden=true;
   updateDiplomacy();
   render();
   showOffline(getStats(state).offline);
   save();
   await new Promise(resolve=>{releaseSession=resolve;});
   canWrite=false;
   sessionRequested=false;
 }).catch(()=>{
   // Browser APIs may be restricted; retain the ability to play locally.
   sessionRequested=false;
   canWrite=true;
   const warning=$('other-tab-warning');if(warning)warning.hidden=true;
   updateDiplomacy();
   render();
   save();
 });
}
acquireSession();


$('import-buy')?.addEventListener('click',()=>{
  if(!canWrite)return;advance(state);
  const bought=buyUSImports(world,state);if(!bought.ok)return;
  changed();notify(`Importation ouverte : +${format(bought.communismGained)} communisme · +${format(bought.offer.corruptionOnPurchase)} corruption.`);
});
function refreshBilateralSelector(){
  const select=$('bilateral-country');
  if(!select)return;
  const choices=getVisibleCountries(world).filter(c=>c.id!==world.origin&&!world.partners.includes(c.id));
  const signature=JSON.stringify([world.origin,world.partners,world.bilateral,getWorldStage(world)]);
  if(select.dataset.signature!==signature){
    select.dataset.signature=signature;
    const frag=document.createDocumentFragment();
    for(const c of choices){
      const option=document.createElement('option');
      option.value=c.id;
      option.textContent=t(c.name+(world.bilateral.includes(c.id)?' · accord actif':''));
      frag.append(option);
    }
    select.replaceChildren(frag);
    if(choices.some(c=>c.id===selectedBilateralCountry))select.value=selectedBilateralCountry;
    else if(choices.length)select.value=choices.find(c=>!world.bilateral.includes(c.id))?.id||choices[0].id;
  }
}
$('bilateral-country')?.addEventListener('change',()=>{
  selectedBilateralCountry=$('bilateral-country').value;
  render();
});
for(const project of ['services','solidarity','crisis','transport','housing','audit','maintenance','needs','transparency','inspectorates']){
  $('public-project-'+project)?.addEventListener('click',()=>{
    if(!canWrite)return;
    advance(state);
    const result=spendPublicBudget(state,project);
    if(!result.ok){render();return;}
    changed();
    notify(`${publicProjectOffers(state)[project].name} : action réalisée pour ${money(result.spent)}.`);
  });
}
$('import-conversion-target')?.addEventListener('change',()=>render());
$('import-convert')?.addEventListener('click',()=>{
  if(!canWrite)return;advance(state);
  const targetId=$('import-conversion-target')?.value;
  const result=convertUSImports(world,state,targetId,convertActivity);
  if(!result.ok){render();return;}
  changed();
  const target=ACTIVITIES.find(activity=>activity.id===targetId);
  notify(`Importation transformée en ${target?.name||targetId} · frais ${money(result.cost)}`);
});
for(const id of ['mobilization','institute']){
  $(id+'-buy')?.addEventListener('click',()=>{
    if(!canWrite)return;
    advance(state);
    const result=buyIdeologyInstitution(state,id);
    if(!result.ok){render();return;}
    changed();
    notify(`${result.offer.name} : +${format(result.offer.communismPerMinute)} communisme/min · +${format(result.offer.corruptionPerMinute)} corruption/min.`);
  });
}
$('propaganda-buy')?.addEventListener('click',()=>{
  if(!canWrite)return;advance(state);
  const result=buyPropagandaAgency(state);
  if(!result.ok){render();return;}
  changed();notify(`Agence ouverte : +${format(result.communismGained)} communisme · +${format(result.offer.corruptionOnPurchase)} corruption.`);
});
$('bureaucracy-buy')?.addEventListener('click',()=>{
  if(!canWrite)return;
  advance(state);
  const result=buyBureaucracy(state);
  if(!result.ok){render();return;}
  changed();notify(`Cinq agents corrompus : +${format(result.communismGained)} communisme · +${format(result.offer.corruptionOnPurchase)} corruption.`);
});
$('bilateral-buy')?.addEventListener('click',()=>{
  if(!canWrite)return;
  advance(state);
  const id=$('bilateral-country')?.value;
  const result=buyBilateralAgreement(world,state,id);
  if(!result.ok){render();return;}
  selectedBilateralCountry=id;
  changed();notify(`Accord signé avec ${result.country.name} : +${format(result.communismGained)} communisme · +${format(result.country.corruptionOnPurchase)} corruption.`);
});
for(const button of document.querySelectorAll('[data-tax-policy]'))button.addEventListener('click',()=>{
  if(!canWrite)return;advance(state);
  if(setTaxPolicy(state,button.dataset.taxPolicy)){
    changed();notify(`Politique appliquée : ${TAX_POLICY_LABELS[state.taxPolicy]}`);
  }
});
$('custom-tax-rate')?.addEventListener('input',()=>{if($('custom-tax-error'))$('custom-tax-error').hidden=true;});
$('custom-tax-form')?.addEventListener('submit',event=>{
  event.preventDefault();
  if(!canWrite)return;
  const input=$('custom-tax-rate'), value=input?.value??'';
  const rate=Number(value);
  const error=$('custom-tax-error');
  if(!/^\d+$/.test(value)||!Number.isInteger(rate)||rate<0||rate>100){
    if(error)error.hidden=false;
    return;
  }
  advance(state);
  if(setCustomTaxRate(state,rate)){
    if(error)error.hidden=true;
    changed();notify(`Taux personnalisé appliqué : ${rate} %`);
  }
});
const anthemAudio = document.getElementById('anthem-audio');
const anthemButton = document.getElementById('anthem-button');
if (anthemAudio && anthemButton) {
  let rewardedThisListen = false;
  let progressFrame = null;
  const mediaSession = ('mediaSession' in navigator) ? navigator.mediaSession : null;
  const setRing = fraction => anthemButton.style.setProperty(
    '--anthem-progress',
    `${Math.min(100, Math.max(0, fraction * 100))}%`
  );
  setRing(1);

  function stopRing() {
    if (progressFrame !== null) cancelAnimationFrame(progressFrame);
    progressFrame = null;
  }
  function updateRing() {
    setRing(anthemAudio.currentTime / ANTHEM_END_SECONDS);
    // Browsers throttle animation frames in background tabs. Audio playback
    // MUST NOT depend on this loop; the real media clock remains authoritative.
    if (!document.hidden && !anthemAudio.paused && !anthemAudio.ended) {
      progressFrame = requestAnimationFrame(updateRing);
    } else {
      progressFrame = null;
    }
  }
  function updateMediaSession() {
    if (!mediaSession) return;
    mediaSession.playbackState = anthemAudio.paused ? 'paused' : 'playing';
    if (typeof mediaSession.setPositionState === 'function') {
      try {
        mediaSession.setPositionState({
          duration: ANTHEM_END_SECONDS,
          playbackRate: 1,
          position: Math.min(ANTHEM_END_SECONDS, Math.max(0, anthemAudio.currentTime)),
        });
      } catch { /* Older Android browsers may not expose media position. */ }
    }
  }

  function updateAnthem() {
    syncStakhanovPenaltyVisibility();
    const playing = !anthemAudio.paused && !anthemAudio.ended;
    anthemButton.setAttribute('aria-pressed', String(playing));
    anthemButton.classList.toggle('is-playing', playing);
    document.getElementById('anthem-label').textContent = t(playing
      ? 'Mettre en pause L’Internationale' : 'Écouter L’Internationale');
    document.getElementById('anthem-control-symbol').textContent = playing ? 'Ⅱ' : '▶';
    const currentBonus=getAnthemReward(state);
    document.getElementById('anthem-status').textContent = t(`+${format(currentBonus)} points communisme`);
    anthemButton.classList.toggle('has-scaled-reward',currentBonus>2);
    anthemButton.setAttribute('aria-label',
      t(`${playing?'Mettre en pause':'Écouter'} L’Internationale · +${format(currentBonus)} points de communisme à la fin`));
    updateMediaSession();
  }

  function finishAnthem() {
    // Listen through the 135-second excerpt of the French-language performance. The audio element's clock,
    // not timers or document visibility, decides whether playback completed.
    if (rewardedThisListen || !anthemClipFinished(anthemAudio.currentTime)) return;
    rewardedThisListen = true;
    stopRing();
    setRing(1);
    anthemAudio.pause();
    anthemAudio.currentTime = 0;
    if (canWrite) {
      const bonus = rewardAnthem(world, state);
      if (bonus.ok) {
        // changed() persists the reward immediately, even in a hidden tab.
        changed();
        notify(`Camaraderie renforcée : +${format(bonus.points)} communisme !`);
      }
    }
    updateAnthem();
  }

  async function startAnthem() {
    // Ensure the player element itself is not muted after a device or page switch.
    anthemAudio.muted=false;
    anthemAudio.volume=1;
    if (anthemAudio.currentTime === 0) {
      rewardedThisListen = false;
      setRing(0);
    }
    try {
      await anthemAudio.play();
    } catch {
      updateAnthem();
      notify('Lecture impossible : vérifie les réglages audio de ton appareil.');
    }
  }
  function pauseAnthem() { anthemAudio.pause(); }
  function stopAnthem() {
    pauseAnthem();
    anthemAudio.currentTime = 0;
    rewardedThisListen = false;
    setRing(0);
    updateAnthem();
  }

  anthemButton.addEventListener('click', () => {
    if (anthemAudio.paused) startAnthem();
    else pauseAnthem();
  });
  anthemAudio.addEventListener('play', () => {
    stopRing();
    updateRing();
    updateAnthem();
  });
  anthemAudio.addEventListener('pause', () => {
    stopRing();
    // Keep the 100%-green completed state until the next listening session.
    setRing(rewardedThisListen ? 1 : anthemAudio.currentTime / ANTHEM_END_SECONDS);
    updateAnthem();
  });
  anthemAudio.addEventListener('timeupdate', () => {
    setRing(anthemAudio.currentTime / ANTHEM_END_SECONDS);
    finishAnthem();
    updateMediaSession();
  });
  anthemAudio.addEventListener('ended', finishAnthem);
  anthemAudio.addEventListener('error', () => {
    syncStakhanovPenaltyVisibility();
    stopRing();
    setRing(0);
    updateAnthem();
  });
  document.addEventListener('visibilitychange', () => {
    // Do not pause audio on tab switch or when the screen turns off.
    // Synchronize the progress ring on the next foreground visit.
    stopRing();
    if (!document.hidden && !anthemAudio.paused) updateRing();
    updateMediaSession();
  });

  if (mediaSession && 'MediaMetadata' in window) {
    try {
      mediaSession.metadata = new MediaMetadata({
        title: t('L’Internationale'),
        artist: t('L’Internationale — chant français'),
        album: t('Version française · Wikimedia Commons (CC0)'),
        artwork: [
          { src: new URL('./assets/anthem-world.png', location.href).href, sizes: '96x96', type: 'image/png' },
        ],
      });
    } catch { /* Metadata is optional; audio still plays normally. */ }
  }
  if (mediaSession && typeof mediaSession.setActionHandler === 'function') {
    for (const [action, handler] of [
      ['play', startAnthem],
      ['pause', pauseAnthem],
      ['stop', stopAnthem],
    ]) {
      try { mediaSession.setActionHandler(action, handler); }
      catch { /* Some platforms do not offer every media command. */ }
    }
  }
  updateAnthem();
}

/* Mobile screens and international cooperation. */
function setScreen(screen) {
  if(!['home','work','public','world','plan'].includes(screen))return;
  document.body.dataset.screen=screen;
  for(const b of document.querySelectorAll('.mobile-nav [data-screen]')){
    const yes=b.dataset.screen===screen;
    b.classList.toggle('is-active',yes);
    if(yes)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  window.scrollTo({top:0,behavior:'instant'});
}
for (const button of document.querySelectorAll('[data-screen]')) {
  button.addEventListener('click', () => {
    const screen = button.dataset.screen;
    if (button.classList.contains('needs-attention') && window.matchMedia('(min-width: 701px)').matches) {
      showMeasure({ screen, target: screen === 'world' ? 'diplomatic-crisis' : `attention-${screen}` });
    } else {
      setScreen(screen);
    }
  });
}
setScreen('home');
const choice=document.getElementById('country-choice');
for(const c of START_COUNTRIES){const option=document.createElement('option');option.value=c.id;option.textContent=t(c.name);choice.append(option);}
function showCountryDialog(){if(!world.origin)openDialog('country-dialog');}
document.getElementById('country-confirm')?.addEventListener('click',()=>{
  if(!canWrite)return;
  const result=chooseCountry(world,choice.value);
  if(!result.ok)return;
  closeDialog(document.getElementById('country-dialog'));
  if(!state.worldEconomyEnabled){state.publicBudget=Math.min(RULES.maxNumber,state.publicBudget+state.cash);state.cash=0;}state.worldEconomyEnabled=true;
  changed();notify(`Bienvenue en ${result.country.name} ! Fais grandir la coopération.`);
});
document.getElementById('world-ownership-filter')?.addEventListener('change',e=>{worldOwnershipFilter=e.currentTarget.value;worldDisplayLimit=30;renderWorld();});
document.getElementById('world-filter')?.addEventListener('change',e=>{worldFilter=e.currentTarget.value;worldDisplayLimit=30;renderWorld();});
document.getElementById('world-more')?.addEventListener('click',()=>{worldDisplayLimit+=30;renderWorld();});

function updateDiplomacy() {
  if (!canWrite) return;
  const partners = world.partners;
  if (advanceDiplomacy(state, partners, partners.length === COUNTRIES.length - 1)) {
    dirty = true;
    const crisis=getDiplomaticCrises(state).at(-1);
    const country=COUNTRIES.find(c=>c.id===crisis.countryId);
    notify(t('Crise diplomatique')+': '+t(country?.name||crisis.name)+' · '+t(crisis.name));
  }
}

function renderDiplomacy() {
  const panel=$('diplomatic-crisis');
  const crises=getDiplomaticCrises(state);
  panel.hidden=!crises.length;
  if(!crises.length){diplomaticRequirementsKey='';return;}
  const key=JSON.stringify([canWrite,...crises.map(crisis=>[crisis.key,...crisis.requirements.map(item=>item.current)])]);
  if(key===diplomaticRequirementsKey)return;
  diplomaticRequirementsKey=key;
  const list=$('diplomatic-crisis-list');
  const make=(tag,copy,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(copy)setText(el,copy);return el;};
  list.replaceChildren(...crises.map(crisis=>{
    const card=make('article',null,'diplomatic-crisis');
    const country=COUNTRIES.find(c=>c.id===crisis.countryId);
    const heading=make('h3');
    heading.textContent=[country?t(country.name):null,t(crisis.name)].filter(Boolean).join(' — ');
    const description=make('p',crisis.description);
    const pressure=make('p',null,'diplomatic-crisis-pressure');
    pressure.textContent=t('Corruption brute par minute')+' +'+formatCorruptionRate(crisis.corruptionPerMinute);
    const requirements=make('ul',null,'diplomatic-crisis-requirements');
    for(const {item,name,current,level} of crisis.requirements){
      const row=make('li'),label=make('span',name),progress=make('strong');
      progress.textContent=integer.format(current)+' / '+integer.format(level);
      row.classList.toggle('is-ready',current>=level);
      row.append(label,progress);
      if(current<level){
        const project=diplomaticProjects.get(item);
        const button=make('button',project?'Ouvrir dans Caisse':'Ouvrir dans Activités','measure-link');
        button.type='button';
        button.addEventListener('click',()=>showMeasure(project?{screen:'public',target:'public-project-'+project}:{screen:'work',activity:item}));
        row.append(button);
      }
      requirements.append(row);
    }
    const resolve=make('button',crisis.ready?'Résoudre la crise':'Niveaux requis incomplets','primary-button');
    resolve.type='button';resolve.disabled=!canWrite||!crisis.ready;
    resolve.addEventListener('click',()=>{
      if(!canWrite)return;
      const now=Date.now();advance(state,now);
      if(resolveDiplomaticCrisis(state,now,Math.random,crisis.key)){changed();notify('Crise diplomatique résolue.');}
    });
    card.append(heading,description,pressure,make('h4','Niveaux requis'),requirements,resolve);
    return card;
  }));
}

function renderWorld(){
  const target=document.getElementById('world-list');if(!target)return;
  renderDiplomacy();
  const stats=getWorldStats(world);
  setText(document.getElementById('world-origin'),stats.origin?.name||'À choisir');
  setText(document.getElementById('world-partners'),stats.partners);
  setText(document.getElementById('world-regions'),stats.regions);
  setText($('world-counter'),stats.stage===0?'Choisis un départ':
    stats.stage>stats.waveCount?'195 / 195 pays':
    `Vague ${stats.waveNumber}/${stats.waveCount} · ${stats.waveJoined}/${stats.waveTotal}`);
  const waveMessages=stats.stage===0
    ? ['Choisis ton pays de départ','La première vague commencera autour de ce pays.']
    : stats.stage>stats.waveCount
      ? ['🏆 Le monde entier coopère !','195 pays réunis : la coopération mondiale est complète !']
      : stats.stage===stats.waveCount
        ? [`🌍 Dernière vague · ${stats.waveTotal} pays`,
           `${stats.waveRemaining} pays à intégrer. Les États-Unis seront débloqués seulement après les 194 autres.`]
        : [`🌍 Vague ${stats.waveNumber} sur ${stats.waveCount} · ${stats.waveTotal} pays`,
           `Depuis ${stats.origin.name}, les voisins passent d’abord, puis les pays du même continent. ${stats.waveRemaining} à intégrer pour débloquer la vague suivante.`];
  setText($('world-stage-title'),waveMessages[0]);
  setText($('world-stage-description'),waveMessages[1]);
  const trust=getConfidence(state);
  setText($('world-confidence'),`Confiance : ${format(trust*100)} % · minimum 85 % pour coopérer`);
  $('world-confidence')?.classList.toggle('is-low-confidence',trust<.85);
  const reached=MILESTONES.filter(m=>m.threshold<=state.communism);
  if(reached.length)setText(document.getElementById('milestone-message'),reached.at(-1).message);
  if(lastWorldDisplayStage!==stats.stage){
    worldDisplayLimit=30;
    lastWorldDisplayStage=stats.stage;
  }
  // Keep the starting country pinned at the top. Sort only the other
  // visible countries by actual cooperation cost (cheapest first).
  // Geographic wave availability and regional filtering stay unchanged.
  const visibleCountries=getVisibleCountries(world);
  const originCountry=worldOwnershipFilter!=='unowned'?visibleCountries.find(c=>c.id===world.origin):null;
  const otherCountries=rankCountriesByCooperationCost(world,state,
    visibleCountries.filter(c=>c.id!==world.origin&&(worldFilter==='all'||c.region===worldFilter)&&
      (worldOwnershipFilter==='all'||(worldOwnershipFilter==='owned')===world.partners.includes(c.id))));
  const countries=originCountry?[originCountry,...otherCountries]:otherCountries;
  const showLimited=stats.stage>=2;
  const items=(showLimited?countries.slice(0,worldDisplayLimit):countries).map(c=>getCooperation(world,state,c.id));
  const remaining=Math.max(0,countries.length-worldDisplayLimit);
  const more=$('world-more');
  if(more){
    more.hidden=!showLimited||remaining===0;
    more.textContent=t(`Afficher ${Math.min(30,remaining)} pays supplémentaires · ${remaining} restants`);
  }
  const signature=JSON.stringify([world.origin,world.partners,world.bilateral,world.waveCommunismAnchors,world.cooperationPace,state.communism,Math.floor(purchaseFunds(state)),Math.floor(state.corruption*100),state.internationalAidLevel,worldFilter,worldOwnershipFilter,'origin-first-cost-v3',stats.stage,worldDisplayLimit,canWrite]);
  if(target.dataset.signature===signature)return;
  target.dataset.signature=signature;
  const frag=document.createDocumentFragment();
  for(const item of items){
    const card=document.createElement('article');card.className='country-card';
    if(item.home)card.classList.add('is-home');if(item.joined)card.classList.add('is-partner');
    const heading=document.createElement('div'),name=document.createElement('strong'),region=document.createElement('small');
    name.textContent=t(item.name);region.textContent=t(item.region);heading.append(name,region);
    const status=document.createElement('p');status.className='country-status';
    status.textContent=t(item.home?'Pays de départ':item.joined?'Coopération active':item.id===USA_COUNTRY_ID?`Objectif final · ${format(item.threshold)} communisme`:`Vague ${item.stage} · ${format(item.threshold)} communisme`);
    const confidence=document.createElement('p');
    confidence.className='country-confidence'+(item.confidenceOk?'':' is-low');
    confidence.textContent=t(`Confiance : ${format(item.confidence*100)} % · minimum 85 %`);
    const context=document.createElement('p');
    context.className='country-context';
    context.textContent=t(item.politicalContext);
    const funding=document.createElement('p');
    funding.className='country-funding';
    funding.textContent=t(item.home||item.joined?'':`Investissement : ${money(item.cost)}`);
    const bonus=document.createElement('p');bonus.className='country-bonus';bonus.textContent=t(`+${format(item.productionBonus)} production · +${format(item.taxesBonus)} taxes · +${format(item.communismBonus)} communisme`);
    const button=document.createElement('button');button.type='button';button.className='country-action';button.disabled=!canWrite||!item.available;
    button.textContent=t(item.home?'Point de départ':item.joined?'Partenaire ✓':state.communism<item.threshold?'À débloquer':!item.confidenceOk?'Corruption trop élevée':purchaseFunds(state)<item.cost?'Financement insuffisant':`Coopérer · ${money(item.cost)}`);
    button.addEventListener('click',()=>{
      if(!canWrite)return;advance(state);const previousStage=getWorldStage(world);const result=cooperate(world,state,item.id);
      if(!result.ok){renderWorld();return;}
      changed();
      const stage=getWorldStage(world);
      const waves=getCampaignWaves(world);
      const message=stage>previousStage ?
        stage>waves.length?'🏆 Victoire mondiale : les 195 pays coopèrent !':
        `🎉 Vague ${stage}/${waves.length} débloquée : ${waves[stage-1].length} pays à découvrir !` :
        `Coopération avec ${item.name} : +${result.country.communismBonus} communisme !`;
      notify(message);
    });
    card.append(heading,status,confidence,context,funding,bonus,button);frag.append(card);
  }
  target.replaceChildren(frag);
  if(!items.length){const empty=document.createElement('p');empty.className='empty-state';empty.textContent=t('Aucun pays dans cette sélection.');target.append(empty);}
}
if(!world.origin)requestAnimationFrame(showCountryDialog);

// Updates are opt-in, limited to foreground play, and validated again by Android.
const nativeInstall=document.documentElement.dataset.nativeApp==='true';
const updater=getNativeUpdater(window.Capacitor,nativeInstall);
const AUTO_UPDATE_KEY='cws:auto-update-enabled';
let autoUpdate=false;
try{autoUpdate=localStorage.getItem(AUTO_UPDATE_KEY)==='1';}catch{}
let checkingUpdate=false, updateRunning=false, currentUpdate=null, autoAttempted=0;
const updateMessages={
 permission:'Autorise les installations dans les paramètres Android, puis réessaie.',
 downloading:'Téléchargement et vérification de la mise à jour…',
 installing:'Partie sauvegardée. Installation de la mise à jour…',
 submitted:'Installation demandée à Android.',
 confirmation:'Confirme la mise à jour dans la fenêtre Android.',
 installed:'Mise à jour installée.',
 failed:'Mise à jour interrompue. Tu peux réessayer ou télécharger l’APK.',
 'save-failed':'Sauvegarde impossible : installation annulée.',
 current:'Aucune mise à jour disponible.',
 deferred:'Installation reportée.',
 busy:'Une mise à jour est déjà en cours.'
};
function updateStatus(status){
 for(const id of ['update-progress','native-update-status']){
  const node=$(id);if(!node)continue;
  node.hidden=!status;
  setText(node,updateMessages[status]??'');
 }
}
function updateButtons(){
 $('update-install').disabled=updateRunning;
 $('update-check-now').disabled=updateRunning;
 $('update-notice-dismiss').disabled=updateRunning;
}
async function refreshPermission(){
 if(!updater)return;
 try{$('update-permission').hidden=(await updater.status()).allowed===true;}catch{}
}
async function installUpdate(automatic=false){
 if(!updater||!currentUpdate||updateRunning||!canWrite||document.hidden)return;
 const versionCode=currentUpdate.versionCode;
 if(automatic&&(!autoUpdate||autoAttempted===versionCode))return;
 updateRunning=true;updateButtons();
 try{
  const result=await runNativeUpdate({plugin:updater,versionCode,automatic,
   canContinue:()=>canWrite&&!document.hidden&&(!automatic||autoUpdate),
   save:()=>save({backup:true}),
   onStatus:status=>{if(automatic&&status==='downloading')autoAttempted=versionCode;updateStatus(status);}
  });
  if(result!=='submitted'){
   updateRunning=false;
   if(result!=='deferred'&&(!automatic||result!=='permission'))updateStatus(result);
   if(result==='permission')await refreshPermission();
   if(result==='current'){$('update-notice').hidden=true;currentUpdate=null;}
  }
 }catch{
  updateRunning=false;updateStatus('failed');$('update-notice-action').hidden=false;
 }finally{updateButtons();}
}
async function refreshUpdateNotice({force=false}={}){
 if(checkingUpdate||document.hidden||updateRunning)return;
 checkingUpdate=true;
 try{
  await refreshPermission();
  const result=await checkUpdateNotice({native:nativeInstall,storage:localStorage,ignoreDismissed:force});
  const panel=$('update-notice');
  if(!result){panel.hidden=true;currentUpdate=null;$('update-notice-action').removeAttribute('href');if(force)updateStatus('current');return;}
  if(currentUpdate?.versionCode!==result.versionCode)updateStatus(null);
  currentUpdate=result;
  setText($('update-notice-title'),'Nouvelle version disponible');
  $('update-notice-message').textContent=(result.message?.[language]||result.message?.fr||t('Une mise à jour du jeu a été publiée sur GitHub.'))+(result.version?' · '+result.version:'');
  const action=$('update-notice-action');
  action.href=result.url;
  setText(action,'Télécharger la mise à jour Android');
  action.hidden=!!updater;
  $('update-install').hidden=!updater;
  $('update-notice-dismiss').onclick=()=>{try{localStorage.setItem('cws:dismissed-update:'+result.id,'1');}catch{}panel.hidden=true;currentUpdate=null;};
  panel.hidden=false;
  if(force)closeDialog($('settings-dialog'));
  if(updater&&autoUpdate&&!force)void installUpdate(true);
 }catch{}finally{checkingUpdate=false;}
}
if(updater){
 $('native-update-settings').hidden=false;
 $('auto-update-enabled').checked=autoUpdate;
 $('auto-update-enabled').addEventListener('change',()=>{
  try{
   autoUpdate=$('auto-update-enabled').checked;
   localStorage.setItem(AUTO_UPDATE_KEY,autoUpdate?'1':'0');
  }catch{autoUpdate=false;$('auto-update-enabled').checked=false;storageFailure();}
  if(autoUpdate){autoAttempted=0;void refreshUpdateNotice();}
 });
 $('update-permission').addEventListener('click',async()=>{
  try{await updater.requestPermission();updateStatus('permission');}catch{updateStatus('failed');}
 });
 $('update-install').addEventListener('click',()=>void installUpdate(false));
 $('update-check-now').addEventListener('click',()=>{void refreshUpdateNotice({force:true});});
 try{await updater.addListener('installStatus',({status})=>{
  updateStatus(status);
  if(status==='confirmation')$('update-notice-action').hidden=false;
  if(status==='failed'||status==='installed'){updateRunning=false;updateButtons();if(status==='failed')$('update-notice-action').hidden=false;}
 });}catch{}
}
void refreshUpdateNotice();
setInterval(()=>void refreshUpdateNotice(),15*60*1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshUpdateNotice();});
