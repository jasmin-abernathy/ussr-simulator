import { ACTIVITIES, RULES } from './game-data.js?v=2026-12-27-world-balance-1';

const BY_ID = new Map(ACTIVITIES.map((item, index) => [item.id, { item, index }]));
const MAX_TIME = 8.64e15;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const cap = (value, maximum = RULES.maxNumber) => Math.min(maximum, Math.max(0, value));
const time = value => typeof value === 'number' && Number.isFinite(value)
  ? cap(value, MAX_TIME) : Date.now();
const CLEANUP_DAILY_LIMIT = 2;
const CLEANUP_COST = 15;

function getCleanupQuota(state, now) {
  const date = new Date(time(now));
  const today = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  // A clock adjustment backwards should not grant extra uses.
  const day = Math.max(today, state.cleanupDay ?? 0);
  const used = day === state.cleanupDay ? state.cleanupUses ?? 0 : 0;
  return { day, used, remaining: CLEANUP_DAILY_LIMIT - used, limit: CLEANUP_DAILY_LIMIT };
}

/** An audit charge accrues every thirty minutes and up to six may be saved.
 * Reaching the cap stops the clock, so spending one cannot immediately
 * reclaim another charge accrued while the reserve was full.
 */
export const AUDIT_COOLDOWN_MS=30*60*1000;
export const AUDIT_MAX_CHARGES=6;
export const AUDIT_CORRUPTION_REDUCTION=.30;
export function getAuditCooldown(state,now=Date.now()){
 const current=time(now);
 const stored=Math.min(AUDIT_MAX_CHARGES,Math.max(0,Math.floor(state.auditCharges??1)));
 const anchor=Number.isFinite(state.auditChargeAt)&&state.auditChargeAt>0?state.auditChargeAt:current;
 const elapsed=Math.max(0,current-anchor);
 const added=Math.floor(elapsed/AUDIT_COOLDOWN_MS);
 const charges=Math.min(AUDIT_MAX_CHARGES,stored+added);
 const full=charges===AUDIT_MAX_CHARGES;
 const nextAt=full?null:anchor+(added+1)*AUDIT_COOLDOWN_MS;
 const remainingMs=nextAt===null?0:Math.max(0,nextAt-current);
 return {charges,maxCharges:AUDIT_MAX_CHARGES,remainingMs,ready:charges>0,nextAt,added,full};
}
const emptyOffline = () => ({ elapsedMs: 0, creditedMs: 0, earned: 0, capped: false });
const addMoney = (state, amount) => {
  const credited = Math.min(cap(amount), RULES.maxNumber - state.cash);
  state.cash += credited;
  state.totalEarned = cap(state.totalEarned + credited);
  return credited;
};
// All purchases in the world economy draw on state funds, never private profits.
export const purchaseFunds=state=>state.worldEconomyEnabled?(state.publicBudget||0):state.cash;
export function spendPurchaseFunds(state,cost){
 if(!Number.isFinite(cost)||cost<0||purchaseFunds(state)<cost)return false;
 if(state.worldEconomyEnabled){state.publicBudget=Math.max(0,state.publicBudget-cost);state.publicSpent=cap((state.publicSpent||0)+cost);}
 else state.cash=Math.max(0,state.cash-cost);
 return true;
}
// Corruption may consume at most 15% of public revenue before corruption.
export const MAX_CORRUPTION_REVENUE_LOSS=.15;
export const corruptionTaxLeakage=state=>MAX_CORRUPTION_REVENUE_LOSS*Math.max(0,state.corruption||0)/(150+Math.max(0,state.corruption||0));
// The nominal reserve erosion is additionally limited by the unused revenue-loss allowance.
export const corruptionReserveLossRate=state=>.0015*Math.max(0,state.corruption||0)/(200+Math.max(0,state.corruption||0));
function cappedReserveLoss(state,finances,seconds,budget){
 const allowance=Math.max(0,finances.revenueBeforeCorruptionPerSecond*MAX_CORRUPTION_REVENUE_LOSS-finances.corruptionTaxLossPerSecond)*seconds;
 return Math.min(allowance,Math.max(0,budget)*(-Math.expm1(-corruptionReserveLossRate(state)*seconds/60)));
}
function addPublicMoney(state,amount,countAsTax=false){
 const credited=Math.min(cap(amount),RULES.maxNumber-state.publicBudget);
 state.publicBudget+=credited;
 if(countAsTax)state.publicTaxesCollected=cap(state.publicTaxesCollected+credited);
 return credited;
}

/** Return a new version-1 state. All dates are UTC epoch milliseconds. */
export function createState(now = Date.now()) {
  return {
    version: RULES.saveVersion,
    cash: 0, totalEarned: 0, publicBudget: 0, publicFundingVersion: 1, corruptionLoss: 0, infrastructureCosts: 0, infrastructureCashLoss: 0, publicTaxesCollected: 0, publicSpent: 0, publicServicesLevel: 0, internationalAidLevel: 0, publicTransportLevel: 0, publicHousingLevel: 0, transparencyHouses: 0, citizensInspectorates: 0, publicNeedsPending: 0, publicNeedsGenerated: 0, publicNeedsResolved: 0, publicNeedNextScore: 1, publicNeedLastAt: 0, corruptionAudits: 0, lastAuditAt: 0, auditCharges: 1, auditChargeAt: time(now), crisesPending: 0, crisesGenerated: 0, crisisRemainderMs: 0, clicks: 0, automaticSeconds: 0, communism: 0, corruption: 0, importsOwned: 0, bureaucracyOffices: 0, propagandaAgencies: 0, mobilizationHouses: 0, ideologyInstitutes: 0, bilateralAgreements: 0, usCapitalist: true, worldEconomyEnabled: false, taxPolicy: 'social', taxPresetVersion: 2, customTaxRate: 30, secondRemainderMs: 0, communismRemainderMs: 0, economyTickMode: 'seconds-v1',
    owned: Object.fromEntries(ACTIVITIES.map(item => [item.id, 0])),
    counters: { production: RULES.initialProduction, taxes: 0, productionBonusPercent: 0, taxBonusPercent: 0 },
    productionSteps: 0, taxSteps: 0,
    cleanupDay: 0, cleanupUses: 0,
    lastUpdate: time(now), tickRemainderMs: 0,
    plan: { status: 'idle', remainingMs: 0, durationMs: 0, completed: 0 },
    diplomacy: hydrateDiplomacy(),
    offline: emptyOffline(), recovered: false,
  };
}

/**
 * Parse only known data fields. Invalid/unsupported saves recover to safe values.
 * This prevents invalid arithmetic and object-key injection, not save editing.
 * Loading also credits the elapsed time once, with an eight-hour limit.
 */
export function hydrateState(raw, now = Date.now()) {
  now = time(now);
  const state = createState(now);
  if (typeof raw === 'string') {
    if (new TextEncoder().encode(raw).length > RULES.maxSaveBytes) {
      state.recovered = true;
      return state;
    }
    try { raw = JSON.parse(raw); } catch { state.recovered = true; return state; }
  }
  if (!record(raw) || raw.version !== RULES.saveVersion) {
    state.recovered = raw != null;
    return state;
  }
  const readNumber = (value, fallback, maximum = RULES.maxNumber, integer = false) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      state.recovered = true;
      return fallback;
    }
    const result = integer ? Math.floor(cap(value, maximum)) : cap(value, maximum);
    if (result !== value) state.recovered = true;
    return result;
  };
  const owned = record(raw.owned) ? raw.owned : {};
  const minimum = { production: RULES.initialProduction, taxes: 0, productionBonusPercent: 0, taxBonusPercent: 0, communism: 0 };
  for (const item of ACTIVITIES) {
    const count = readNumber(own(owned, item.id) ? owned[item.id] : undefined, 0, RULES.maxOwned, true);
    state.owned[item.id] = count;
    minimum.production += count * item.effects.production;
    minimum.taxes += count * item.effects.taxes;
    minimum.productionBonusPercent += count * item.effects.productionPercent;
    minimum.taxBonusPercent += count * item.effects.taxPercent;
    minimum.communism += count * item.effects.communism;
  }
  const counters = record(raw.counters) ? raw.counters : {};
  for (const key of Object.keys(state.counters)) {
    const value = readNumber(own(counters, key) ? counters[key] : undefined, minimum[key]);
    state.counters[key] = Math.max(minimum[key], value);
    if (state.counters[key] !== value) state.recovered = true;
  }
  state.corruption=raw.corruption===undefined?0:readNumber(raw.corruption,0,1e6);
  state.importsOwned=raw.importsOwned===undefined?0:readNumber(raw.importsOwned,0,10000,true);
  state.bureaucracyOffices=raw.bureaucracyOffices===undefined?0:readNumber(raw.bureaucracyOffices,0,1000,true);
  state.propagandaAgencies=raw.propagandaAgencies===undefined?0:readNumber(raw.propagandaAgencies,0,1000,true);
  state.mobilizationHouses=raw.mobilizationHouses===undefined?0:readNumber(raw.mobilizationHouses,0,12,true);
  state.ideologyInstitutes=raw.ideologyInstitutes===undefined?0:readNumber(raw.ideologyInstitutes,0,8,true);
  state.bilateralAgreements=raw.bilateralAgreements===undefined?0:readNumber(raw.bilateralAgreements,0,48,true);
  state.usCapitalist=raw.usCapitalist===false?false:true;
  state.worldEconomyEnabled=raw.worldEconomyEnabled===true;
  state.taxPolicy=['social','balanced','solidarity'].includes(raw.taxPolicy)?raw.taxPolicy:'social';
  if(raw.publicFundingVersion!==1){
    state.taxPolicy=raw.taxPolicy==='solidarity'?'custom':'social';
    if(state.taxPolicy==='custom')state.customTaxRate=50;
  }
  if(raw.publicFundingVersion===1&&validCustomTaxRate(raw.customTaxRate)){
    state.customTaxRate=raw.customTaxRate;
    if(raw.taxPolicy==='custom')state.taxPolicy='custom';
  }
  // Preserve the actual rate selected in saves made with the former presets.
  if(raw.publicFundingVersion===1&&raw.taxPresetVersion!==2&&['balanced','solidarity'].includes(raw.taxPolicy)){
    state.taxPolicy='custom';state.customTaxRate=raw.taxPolicy==='balanced'?50:70;
  }
  // Legacy saves used minute-long payout intervals. Preserve fractional
  // progress but do not grant 60 seconds of retroactive income on migration.
  const legacyRemainder=raw.minuteRemainderMs===undefined?0:readNumber(raw.minuteRemainderMs,0,59999.999);
  state.secondRemainderMs=raw.economyTickMode==='seconds-v1'
    ? (raw.secondRemainderMs===undefined?0:readNumber(raw.secondRemainderMs,0,999.999))
    : legacyRemainder%1000;
  state.economyTickMode='seconds-v1';
  // New passive-communism clock starts at zero on older saves; the elapsed
  // offline period is still credited once by advance() after hydration.
  state.communismRemainderMs=raw.communismRemainderMs===undefined
    ? 0 : readNumber(raw.communismRemainderMs,0,59999.999);
  // Existing spendable funds are migrated once into the state budget.
  state.publicBudget=raw.publicBudget===undefined?0:readNumber(raw.publicBudget,0);
  state.publicTaxesCollected=raw.publicTaxesCollected===undefined?0:readNumber(raw.publicTaxesCollected,0);
  state.publicSpent=raw.publicSpent===undefined?0:readNumber(raw.publicSpent,0);
  state.publicServicesLevel=raw.publicServicesLevel===undefined?0:readNumber(raw.publicServicesLevel,0,16,true);
  state.internationalAidLevel=raw.internationalAidLevel===undefined?0:readNumber(raw.internationalAidLevel,0,11,true);
  state.publicTransportLevel=raw.publicTransportLevel===undefined?0:readNumber(raw.publicTransportLevel,0,18,true);
  state.publicHousingLevel=raw.publicHousingLevel===undefined?0:readNumber(raw.publicHousingLevel,0,16,true);
  state.transparencyHouses=raw.transparencyHouses===undefined?0:Math.min(1,readNumber(raw.transparencyHouses,0,9,true));
  state.citizensInspectorates=raw.citizensInspectorates===undefined?0:Math.min(1,readNumber(raw.citizensInspectorates,0,18,true));
  state.corruptionAudits=raw.corruptionAudits===undefined?0:readNumber(raw.corruptionAudits,0,100000,true);
  state.lastAuditAt=raw.lastAuditAt===undefined?0:readNumber(raw.lastAuditAt,0,MAX_TIME,true);
  // Migrate older cooldown saves without erasing any accrued reserve.
  const legacyAnchor=state.lastAuditAt||Math.min(now,typeof raw.lastUpdate==='number'?raw.lastUpdate:now);
  state.auditCharges=raw.auditCharges===undefined?(state.lastAuditAt?0:1):readNumber(raw.auditCharges,1,AUDIT_MAX_CHARGES,true);
  state.auditChargeAt=raw.auditChargeAt===undefined?legacyAnchor:readNumber(raw.auditChargeAt,legacyAnchor,MAX_TIME,true);
  if (raw.cleanupDay !== undefined) state.cleanupDay = readNumber(raw.cleanupDay, 0, Number.MAX_SAFE_INTEGER, true);
  if (raw.cleanupUses !== undefined) state.cleanupUses = readNumber(raw.cleanupUses, 0, CLEANUP_DAILY_LIMIT, true);
  state.crisesPending=raw.crisesPending===undefined?0:readNumber(raw.crisesPending,0,3,true);
  state.crisesGenerated=raw.crisesGenerated===undefined?0:readNumber(raw.crisesGenerated,0,Number.MAX_SAFE_INTEGER,true);
  state.crisisRemainderMs=raw.crisisRemainderMs===undefined?0:readNumber(raw.crisisRemainderMs,0,899999.999);
  state.cash = readNumber(raw.cash, 0);
  state.corruptionLoss=raw.corruptionLoss===undefined?0:readNumber(raw.corruptionLoss,0);
  if(raw.publicFundingVersion!==1&&state.worldEconomyEnabled){state.publicBudget=cap(state.publicBudget+state.cash);state.cash=0;}
  state.totalEarned = Math.max(state.cash, readNumber(raw.totalEarned, state.cash));
  // Political costs may legitimately lower communism below the historical sum
  // of purchase bonuses. Preserve the saved value in world-economy games.
  state.communism = state.worldEconomyEnabled
    ? readNumber(raw.communism,minimum.communism)
    : Math.max(minimum.communism,readNumber(raw.communism,minimum.communism));
  state.clicks = readNumber(raw.clicks, 0, Number.MAX_SAFE_INTEGER, true);
  state.automaticSeconds = readNumber(raw.automaticSeconds, 0, Number.MAX_SAFE_INTEGER, true);
  state.infrastructureCosts=raw.infrastructureCosts===undefined?0:readNumber(raw.infrastructureCosts,0);
  state.infrastructureCashLoss=raw.infrastructureCashLoss===undefined?0:readNumber(raw.infrastructureCashLoss,0);
  state.publicNeedsPending=raw.publicNeedsPending===undefined?0:readNumber(raw.publicNeedsPending,0,3,true);
  state.publicNeedsGenerated=raw.publicNeedsGenerated===undefined?0:readNumber(raw.publicNeedsGenerated,0,Number.MAX_SAFE_INTEGER,true);
  state.publicNeedsResolved=raw.publicNeedsResolved===undefined?0:readNumber(raw.publicNeedsResolved,0,Number.MAX_SAFE_INTEGER,true);
  state.publicNeedLastAt=raw.publicNeedLastAt===undefined?now:readNumber(raw.publicNeedLastAt,now,MAX_TIME,true);
  // Existing saves start from their current level of development, not a backlog.
  state.publicNeedNextScore=raw.publicNeedNextScore===undefined
    ?getPublicNeedScore(state)+1:readNumber(raw.publicNeedNextScore,1,100000000,true);
  state.productionSteps = readNumber(raw.productionSteps, 0, RULES.productionInflationStep * RULES.maxInflation, true);
  state.taxSteps = readNumber(raw.taxSteps, 0, RULES.taxInflationStep * RULES.maxInflation, true);
  state.tickRemainderMs = readNumber(raw.tickRemainderMs, 0, 999.999999);
  const savedTime = readNumber(raw.lastUpdate, now, MAX_TIME);
  state.lastUpdate = Math.min(savedTime, now);
  if (savedTime > now) {
    state.recovered = true;
    state.tickRemainderMs = 0;
  }
  const plan = record(raw.plan) ? raw.plan : {};
  state.plan.completed = readNumber(plan.completed, 0, RULES.maxOwned, true);
  if (['running', 'ready'].includes(plan.status)) {
    state.plan.status = plan.status;
    state.plan.durationMs = Math.max(RULES.minimumPlanDurationMs,
      readNumber(plan.durationMs, RULES.planDurationMs, RULES.planDurationMs));
    state.plan.remainingMs = plan.status === 'ready' ? 0 : readNumber(plan.remainingMs, state.plan.durationMs, state.plan.durationMs);
    if (state.plan.remainingMs === 0) state.plan.status = 'ready';
  } else if (plan.status !== 'idle') {
    state.recovered = true;
  }
  state.diplomacy = hydrateDiplomacy(raw.diplomacy);
  const result = advance(state, now);
  state.offline = { elapsedMs: result.elapsedMs, creditedMs: result.creditedMs, earned: result.earned, capped: result.capped };
  return state;
}

// Each custom rule visits the 22 items in their original order, repeatedly.
const visits = (purchases, index) => Math.floor(purchases / ACTIVITIES.length) + (index < purchases % ACTIVITIES.length ? 1 : 0);
const planDuration = state => Math.max(RULES.minimumPlanDurationMs,
  RULES.planDurationMs - state.owned.beer * RULES.beerReductionMs);
const planReward = state => Math.min(RULES.maxNumber,
  RULES.planReward * RULES.planRewardGrowth ** state.plan.completed);
const inflation = (steps, size) => Math.floor(steps / size);
const grossProduction = state => cap(state.counters.production * (1 + state.counters.productionBonusPercent / 100));
const grossTaxes = state => cap(state.counters.taxes * (1 + state.counters.taxBonusPercent / 100));
// In the world game, a manual action has a modest productivity bonus proportional
// to the actual (pre-tax) turnover of owned normal enterprises. Imports and
// political investments never enhance the manual button.
export function manualProductionBonus(state){
  if(!state.worldEconomyEnabled)return 0;
  let turnover=0;
  for(const [id,count] of Object.entries(state.owned||{})){
    if(!count)continue;
    const activity=activityBusinessRate(state,id);
    if(activity)turnover+=activity.grossPerSecond*Math.min(count,RULES.maxOwned);
  }
  // 25% of one second of factory turnover, rounded to the visible cent.
  return Math.round(Math.min(RULES.maxNumber,turnover*.25)*100)/100;
}
/** Stakhanovism doubles one second of gross commercial turnover once it
 * exceeds 10 roubles per second; below that threshold the existing click
 * calculation applies. The gross action is then taxed at the chosen rate.
 */
export const STAKHANOV_INCOME_THRESHOLD=10;
export const STAKHANOV_INCOME_MULTIPLIER=2;
const production = state => {
  if(!state.worldEconomyEnabled)
    return grossProduction(state)*(1-inflation(state.productionSteps,RULES.productionInflationStep)/100);
  const automaticIncome=getBusinessEconomy(state).grossPerSecond;
  return automaticIncome>STAKHANOV_INCOME_THRESHOLD
    ? cap(automaticIncome*STAKHANOV_INCOME_MULTIPLIER)
    : cap(RULES.initialProduction+manualProductionBonus(state));
};
const taxes = state => grossTaxes(state) * (1-inflation(state.taxSteps,RULES.taxInflationStep)/100)
 * (1-Math.min(15,Math.floor((state.corruption||0)/25))/100);
const commerceRevenuePerSecond = state => state.worldEconomyEnabled?(
  (state.owned.gum||0)*4+(state.owned.beer||0)*8+(state.owned.trading||0)*20+
  (state.owned.soda||0)*25+(state.owned.grocery||0)*35+
  (state.owned['black-market']||0)*70+(state.importsOwned||0)*90):0;
/** Mixed establishments generate legitimate support as well as corruption.
 * Their political gains are larger than the corresponding corruption both
 * at purchase and per minute; the confidence requirement still makes risk matter.
 * These explicit rules are shared by the purchase, simulation and catalogue.
 */
export const MIXED_ACTIVITY_POLITICS=Object.freeze({
 gum:Object.freeze({communismOnPurchase:3,communismPerMinute:.13,corruptionOnPurchase:2}),
 trading:Object.freeze({communismOnPurchase:2,communismPerMinute:.06,corruptionOnPurchase:.5}),
 'black-market':Object.freeze({communismOnPurchase:5,communismPerMinute:.18,corruptionOnPurchase:2}),
 posters:Object.freeze({communismOnPurchase:10,communismPerMinute:.20,corruptionOnPurchase:2})
});
export const CORRUPTION_PURCHASE=Object.freeze(Object.fromEntries(Object.entries(MIXED_ACTIVITY_POLITICS).map(([id,rule])=>[id,rule.corruptionOnPurchase])));
export const STAKHANOV_COMMUNISM_COST=.05;
export const applyCommunismPenalty=(state,points)=>{
 const previous=cap(state.communism);
 const lost=Math.min(previous,Math.max(0,Number(points)||0));
 state.communism=cap(previous-lost);
 return lost;
};
export const PASSIVE_CORRUPTION_RATIO=.05;
/** Corruption only comes from explicit risks and announced diplomatic crises.
 * Ordinary activities and ordinary public needs never contribute hidden penalties. */
export const SENSITIVE_CORRUPTION=Object.freeze({
 imports:Object.freeze({onPurchase:5,perMinute:.15,communismOnPurchase:6,communismPerMinute:.24}),
 bureaucracy:Object.freeze({onPurchase:2,perMinute:.09,communismOnPurchase:3,communismPerMinute:.14}),
 propaganda:Object.freeze({onPurchase:3,perMinute:.12,communismOnPurchase:4,communismPerMinute:.18}),
 bilateral:Object.freeze({onPurchase:4,perMinute:.10,communismOnPurchase:5,communismPerMinute:.16}),
});
export const ECONOMIC_CRISIS_CORRUPTION=1;
export const RESALE_RATE=.40;
export const getActivityCorruptionRate=id=>(CORRUPTION_PURCHASE[id]||0)*PASSIVE_CORRUPTION_RATIO;
export function getActivityPoliticalOffer(state,id){
 const item=BY_ID.get(id)?.item;
 const mixed=state.worldEconomyEnabled?MIXED_ACTIVITY_POLITICS[id]:null;
 const communismOnPurchase=mixed?.communismOnPurchase??item?.effects.communism??0;
 return {communismOnPurchase,communismPerMinute:mixed?.communismPerMinute??communismOnPurchase*.01,
  corruptionOnPurchase:state.worldEconomyEnabled||id!=='gum'?(CORRUPTION_PURCHASE[id]||0):0,
  corruptionPerMinute:state.worldEconomyEnabled?getActivityCorruptionRate(id):0};
}
export function applyCommunismReward(state,points){
 const before=cap(state.communism);
 state.communism=cap(before+Math.max(0,Number(points)||0));
 return state.communism-before;
}
/** The UI and simulation use the same list of gross, active sources. */
export function getCorruptionSources(state){
 const sources=[];
 const add=(id,name,count,perMinute)=>{
  const rate=(count||0)*perMinute;
  if(rate>0)sources.push({id,name,count,perMinute,rate});
 };
 if(state.worldEconomyEnabled){
  for(const id of Object.keys(CORRUPTION_PURCHASE))
   add(id,BY_ID.get(id).item.name,state.owned[id],getActivityCorruptionRate(id));
  for(const [id,rule] of Object.entries(IDEOLOGY_INSTITUTIONS))
   add(id,rule.name,state[rule.field],rule.corruptionPerMinute);
  for(const need of getPendingPublicNeeds(state))
   add('public-need-'+need.index,need.name,1,need.corruptionPerMinute);
  for(const crisis of getDiplomaticCrises(state))add(crisis.key,crisis.name,1,crisis.corruptionPerMinute);
 }
 if(state.usCapitalist!==false)
  add('imports','Importations américaines',state.importsOwned,SENSITIVE_CORRUPTION.imports.perMinute);
 add('bureaucracy','Agents publics corrompus',state.bureaucracyOffices,SENSITIVE_CORRUPTION.bureaucracy.perMinute);
 add('propaganda','Anciennes agences de propagande',state.propagandaAgencies,SENSITIVE_CORRUPTION.propaganda.perMinute);
 add('bilateral','Accords bilatéraux capitalistes',state.bilateralAgreements,SENSITIVE_CORRUPTION.bilateral.perMinute);
 return sources;
}
export const corruptionGrossPerMinute=state=>getCorruptionSources(state).reduce((sum,source)=>sum+source.rate,0);
/** Cooperative businesses mitigate new corruption rather than erasing the
 * historical stock. Diminishing returns cap each category; the three types
 * together cannot prevent more than 50% of new corruption.
 * Existing owned businesses contribute automatically after updating a save.
 */
export const COOPERATIVE_CORRUPTION_PREVENTION=Object.freeze({
 grocery:Object.freeze({perUnit:.02,maxUnits:10}),
 canning:Object.freeze({perUnit:.02,maxUnits:6}),
 collectivisation:Object.freeze({perUnit:.03,maxUnits:6})
});
export const COOPERATIVE_PREVENTION_MAX=.50;
// Each unique civic institution prevents five percentage points of incoming
// corruption; even the combined civic and cooperative protection caps at 60%.
export const CIVIC_PREVENTION_PER_INSTITUTION=.05;
export function getCooperativePrevention(state){
 if(!state.worldEconomyEnabled)return 0;
 return Math.min(COOPERATIVE_PREVENTION_MAX,Object.entries(COOPERATIVE_CORRUPTION_PREVENTION).reduce(
  (sum,[id,rule])=>sum+Math.min(rule.maxUnits,Math.max(0,state.owned?.[id]||0))*rule.perUnit,0));
}
export function getCorruptionBreakdown(state){
 const sources=getCorruptionSources(state);
 const gross=sources.reduce((sum,source)=>sum+source.rate,0);
 const cooperativePrevention=getCooperativePrevention(state);
 const prevention=state.worldEconomyEnabled&&state.transparencyHouses>0?CIVIC_PREVENTION_PER_INSTITUTION:0;
 const inspectorateReduction=state.worldEconomyEnabled&&state.citizensInspectorates>0?CIVIC_PREVENTION_PER_INSTITUTION:0;
 const civicPrevention=prevention+inspectorateReduction;
 const totalPrevention=cooperativePrevention+civicPrevention;
 const cooperativeIntercepted=gross*cooperativePrevention;
 const intercepted=gross*civicPrevention;
 return {sources,gross,prevention,inspectorateReduction,intercepted,cooperativePrevention,
  civicPrevention,totalPrevention,cooperativeIntercepted,recovery:0,net:Math.max(0,gross*(1-totalPrevention))};
}
export const corruptionPerMinute=state=>getCorruptionBreakdown(state).net;

/** Derived values only; querying never changes the state or the clock. */
/** Ordinary industries retain their original 1% passive political benefit;
 * mixed establishments and special investments have their own explicit rates.
 */
export function getCommunismPerMinute(state){
 let total=0;
 for(const item of ACTIVITIES){
  const count=state.owned?.[item.id]||0;
  if(count>0)total=cap(total+cap(count,RULES.maxOwned)*getActivityPoliticalOffer(state,item.id).communismPerMinute);
 }
 if(state.worldEconomyEnabled){
  for(const rule of Object.values(IDEOLOGY_INSTITUTIONS))
   total=cap(total+(state[rule.field]||0)*rule.communismPerMinute);
  for(const [id,field] of Object.entries({imports:'importsOwned',bureaucracy:'bureaucracyOffices',propaganda:'propagandaAgencies',bilateral:'bilateralAgreements'}))
   total=cap(total+(state[field]||0)*SENSITIVE_CORRUPTION[id].communismPerMinute);
 }
 return total;
}

/** Complete listening grants 3 minutes of passive communism below 20/min, then 4 plus one for each additional 20/min, minimum 10 points. */
export const ANTHEM_REWARD_MULTIPLIER=3;
export const ANTHEM_BOOSTED_REWARD_MULTIPLIER=4;
export const ANTHEM_BOOSTED_RATE_THRESHOLD=20;
export const ANTHEM_MIN_REWARD=10;
/** Reward is determined at audio completion, with a baseline +10 communism.
 * The 3x multiplier takes over only when it exceeds that minimum;
 * at 20 communism/minute the multiplier becomes 4x, with +1 per
 * additional complete tranche of 20 communism/minute.
 * Round rewards to the nearest whole point, with halves rounded upwards.
 */
export function getAnthemReward(state){
 const rate=getCommunismPerMinute(state);
 const multiplier=rate>=ANTHEM_BOOSTED_RATE_THRESHOLD
  ?ANTHEM_BOOSTED_REWARD_MULTIPLIER+Math.floor(rate/ANTHEM_BOOSTED_RATE_THRESHOLD)-1
  :ANTHEM_REWARD_MULTIPLIER;
 return Math.max(ANTHEM_MIN_REWARD,Math.round(Math.min(1e100,Number.isFinite(rate)?rate*multiplier:0)));
}
/** Five-year plans pay at least 500 points, or five current anthem bonuses. */
export function getPlanCommunismReward(state){
 return Math.max(RULES.planCommunismReward,cap(5*getAnthemReward(state)));
}

/** Public services face new needs when economic activity and the population of
 * enterprises expand. Milestones are deterministic, with a fifteen-minute
 * minimum separation and no retroactive backlog for existing saves.
 */
export const PUBLIC_NEED_TYPES=Object.freeze([
 Object.freeze({name:'Renforcer les centres de santé',detail:'Les nouveaux quartiers ont besoin de soins accessibles.',corruptionPerMinute:0}),
 Object.freeze({name:'Ouvrir des écoles de quartier',detail:'Le développement des activités demande davantage de places et de personnel.',corruptionPerMinute:0}),
 Object.freeze({name:'Moderniser les réseaux d’eau',detail:'La production croissante sollicite les équipements collectifs. Les marchés d’urgence favorisent les abus.',corruptionPerMinute:.06}),
 Object.freeze({name:'Renforcer les services de proximité',detail:'Les habitants ont besoin d’accéder aux services essentiels. Les contrats d’urgence favorisent les abus.',corruptionPerMinute:.06}),
]);
/** Pending requests are a FIFO queue; derive each type from the number already funded. */
export function getPendingPublicNeeds(state){
 const first=(state.publicNeedsResolved||0)%PUBLIC_NEED_TYPES.length;
 return Array.from({length:Math.min(3,state.publicNeedsPending||0)},(_,i)=>{
  const index=(first+i)%PUBLIC_NEED_TYPES.length;
  return {index,...PUBLIC_NEED_TYPES[index]};
 });
}
export const PUBLIC_NEED_COOLDOWN_MS=15*60*1000;
export function getPublicNeedScore(state){
 const finances=getBusinessEconomy(state);
 return Math.floor(finances.owned/12)+
   Math.floor(Math.log2(1+finances.taxesPerSecond/20))+
   Math.floor((state.automaticSeconds||0)/3600);
}
export function generatePublicNeed(state,now=Date.now()){
 if(!state.worldEconomyEnabled||state.automaticSeconds<900||
    (state.publicNeedsPending||0)>=3)return false;
 const score=getPublicNeedScore(state);
 if(score<(state.publicNeedNextScore||1))return false;
 if(now-(state.publicNeedLastAt||0)<PUBLIC_NEED_COOLDOWN_MS)return false;
 state.publicNeedsPending=Math.min(3,(state.publicNeedsPending||0)+1);
 state.publicNeedsGenerated=Math.min(Number.MAX_SAFE_INTEGER,(state.publicNeedsGenerated||0)+1);
 state.publicNeedLastAt=time(now);
 state.publicNeedNextScore=Math.max((state.publicNeedNextScore||1)+1,score+1);
 return true;
}
/** Ring-fenced tax budget. Projects never spend the business treasury. */
export const PUBLIC_PROJECTS=Object.freeze({
 services:Object.freeze({name:'Services publics',description:'Renforce progressivement la collecte fiscale, selon le développement du pays.'}),
 solidarity:Object.freeze({name:'Solidarité internationale',description:'Facilite les coopérations, avec de nouvelles possibilités au fil du développement.'}),
 crisis:Object.freeze({name:'Résoudre la crise',description:'Répare une crise économique : restaure la collecte fiscale et réduit la pression de corruption.'}),
 transport:Object.freeze({name:'Développer les transports publics',description:'Améliore durablement les revenus des activités grâce à une meilleure desserte.'}),
 housing:Object.freeze({name:'Construire des logements coopératifs',description:'Protège progressivement les recettes publiques pendant les crises.'}),
 audit:Object.freeze({name:'Contrôle des comptes',description:'Une inspection réduit de 30 % la corruption existante. Une charge revient toutes les 30 minutes et six peuvent être mises en réserve.'}),
 transparency:Object.freeze({name:'Maisons de la transparence',description:'Une seule maison, utile pour résoudre certains événements diplomatiques. Réduit de 5 % la corruption générée par minute.'}),
 inspectorates:Object.freeze({name:'Inspections citoyennes',description:'Une seule institution, utile pour résoudre certains événements diplomatiques. Réduit de 5 % la corruption générée par minute.'}),
 maintenance:Object.freeze({name:'Entretenir les infrastructures',description:'Remet les équipements en état et soulage les tensions économiques.'}),
 needs:Object.freeze({name:'Répondre aux besoins collectifs',description:'Finance les nouveaux besoins issus du développement du pays.'}),
});
/** Public-program capacity grows with economic milestones; benefits above the
 * original cap are deliberately smaller. Reached levels are never taken away.
 */
export const PUBLIC_PROGRAM_CAPS=Object.freeze({
 services:Object.freeze({base:10,step:2,hard:16}),
 solidarity:Object.freeze({base:8,step:1,hard:11}),
 transport:Object.freeze({base:12,step:2,hard:18}),
 housing:Object.freeze({base:10,step:2,hard:16}),
});
/** Minimum collective capacity rises with commercial activity, rather than
 * arbitrarily expiring. Housing, transport and core services are necessary;
 * international solidarity remains a voluntary diplomatic investment.
 * The figures are computed from gross activity to avoid feedback loops.
 */
export const MAX_INFRASTRUCTURE_PRESSURE=.45;
export function getInfrastructureNeeds(state,grossPerSecond,owned){
 if(!state.worldEconomyEnabled||grossPerSecond<=0||owned<=0)
   return {active:false,required:{services:0,transport:0,housing:0},missing:{services:0,transport:0,housing:0},costPerSecond:0,pressure:0};
 const stage=Math.max(0,Math.floor(Math.log2(1+grossPerSecond/20)),Math.floor(Math.log2(1+owned/16)));
 const required={
  services:Math.min(16,Math.ceil(stage*1.6)),
  transport:Math.min(18,Math.ceil(stage*1.8)),
  housing:Math.min(16,Math.ceil(stage*1.5))
 };
 const missing={
  services:Math.max(0,required.services-(state.publicServicesLevel||0)),
  transport:Math.max(0,required.transport-(state.publicTransportLevel||0)),
  housing:Math.max(0,required.housing-(state.publicHousingLevel||0))
 };
 const pressure=Math.min(MAX_INFRASTRUCTURE_PRESSURE,missing.services*.12+missing.transport*.10+missing.housing*.10);
 return {active:stage>0,required,missing,pressure,costPerSecond:cap(grossPerSecond*pressure)};
}
export function getPublicProgramCaps(state){
 const score=getPublicNeedScore(state);
 const stages=[5,10,16].filter(threshold=>score>=threshold).length;
 const levels={services:state.publicServicesLevel||0,solidarity:state.internationalAidLevel||0,transport:state.publicTransportLevel||0,housing:state.publicHousingLevel||0};
 const business=getBusinessEconomy(state);
 const required=business.infrastructure.required;
 return Object.fromEntries(Object.entries(PUBLIC_PROGRAM_CAPS).map(([id,rule])=>[
  id,Math.max(levels[id],Math.min(rule.hard,rule.base+rule.step*stages),required[id]||0)
 ]));
}
/** Diplomatic institutions are unique, regardless of economic growth. */
export function getIntegrityInstitutionCaps(){
 return {transparency:1,inspectorates:1};
}
export const PUBLIC_COST_REFERENCE_GROSS=10;
/** The nominal base tariff is preserved for a small economy. Above the reference
 * turnover, every public price is proportional to gross receipts (not cash
 * holdings, taxation choice, current crisis or accumulated corruption).
 */
export function getPublicCostScale(state){
 return state.worldEconomyEnabled?Math.max(1,getBusinessEconomy(state).grossPerSecond/PUBLIC_COST_REFERENCE_GROSS):1;
}
const scaledPublicCost=(base,scale)=>Math.ceil(cap(base*scale));
export const getCleanupCost=state=>state.worldEconomyEnabled?scaledPublicCost(CLEANUP_COST,getPublicCostScale(state)):0;
/** Keep initial level increments, temper endgame level compounding now that
 * the entire schedule also rises linearly with economic output. */
const publicLevelBase=(base,growth,level)=>base*growth**Math.min(4,level)*1.12**Math.max(0,level-4);
export function publicProjectOffers(state,now=Date.now()){
 const caps=getPublicProgramCaps(state);
 const costScale=getPublicCostScale(state);
 const price=base=>scaledPublicCost(base,costScale);
 const auditCooldown=getAuditCooldown(state,now);
 const integrityCaps=getIntegrityInstitutionCaps(state);
 const services=state.publicServicesLevel||0;
 const aid=state.internationalAidLevel||0;
 const pending=state.crisesPending||0;
 const budget=state.publicBudget||0;
 const needs=state.publicNeedsPending||0;
 const pendingNeeds=getPendingPublicNeeds(state);
 const needType=PUBLIC_NEED_TYPES[(state.publicNeedsResolved||0)%PUBLIC_NEED_TYPES.length];
 const offers={
  services:{...PUBLIC_PROJECTS.services,level:services,cost:price(publicLevelBase(25,1.6,services)),maxLevel:caps.services,locked:services>=caps.services,fullyDeveloped:caps.services===PUBLIC_PROGRAM_CAPS.services.hard},
  solidarity:{...PUBLIC_PROJECTS.solidarity,level:aid,cost:price(publicLevelBase(40,1.7,aid)),maxLevel:caps.solidarity,locked:aid>=caps.solidarity,fullyDeveloped:caps.solidarity===PUBLIC_PROGRAM_CAPS.solidarity.hard},
  crisis:{...PUBLIC_PROJECTS.crisis,level:pending,cost:price((90+30*pending)*(1+.04*Math.min(25,Math.max(0,(state.crisesGenerated||0)-pending)))),locked:pending===0},
  transport:{...PUBLIC_PROJECTS.transport,level:state.publicTransportLevel||0,cost:price(publicLevelBase(180,1.55,state.publicTransportLevel||0)),maxLevel:caps.transport,locked:(state.publicTransportLevel||0)>=caps.transport,fullyDeveloped:caps.transport===PUBLIC_PROGRAM_CAPS.transport.hard},
  housing:{...PUBLIC_PROJECTS.housing,level:state.publicHousingLevel||0,cost:price(publicLevelBase(220,1.65,state.publicHousingLevel||0)),maxLevel:caps.housing,locked:(state.publicHousingLevel||0)>=caps.housing,fullyDeveloped:caps.housing===PUBLIC_PROGRAM_CAPS.housing.hard},
  audit:{...PUBLIC_PROJECTS.audit,cost:price(600*(1+.38*Math.min(24,state.corruptionAudits||0))+Math.min(300,(state.corruption||0)*3)),locked:(state.corruption||0)<.01||!auditCooldown.ready,cooldownMs:auditCooldown.remainingMs,cooldownActive:!auditCooldown.ready,charges:auditCooldown.charges,maxCharges:auditCooldown.maxCharges,nextChargeAt:auditCooldown.nextAt},
  transparency:{...PUBLIC_PROJECTS.transparency,level:Math.min(1,state.transparencyHouses||0),maxLevel:integrityCaps.transparency,cost:price(480),locked:(state.transparencyHouses||0)>=integrityCaps.transparency,fullyDeveloped:true},
  inspectorates:{...PUBLIC_PROJECTS.inspectorates,level:Math.min(1,state.citizensInspectorates||0),maxLevel:integrityCaps.inspectorates,cost:price(700),locked:(state.citizensInspectorates||0)>=integrityCaps.inspectorates,fullyDeveloped:true},
  maintenance:{...PUBLIC_PROJECTS.maintenance,cost:price(160+Math.min(900,(state.taxSteps||0)/30+(state.productionSteps||0)/40)),locked:(state.taxSteps||0)<250&&(state.productionSteps||0)<250},
  needs:{...PUBLIC_PROJECTS.needs,name:needType.name,description:needType.detail,pending:needs,corruptionPerMinute:needType.corruptionPerMinute,pendingDetails:pendingNeeds,pendingCorruptionPerMinute:pendingNeeds.reduce((sum,need)=>sum+need.corruptionPerMinute,0),
   cost:price(150+Math.min(5000,((state.publicNeedsResolved||0)+1)*65+getPublicNeedScore({...state,taxPolicy:"balanced"})*25)),locked:needs===0},
 };
 for(const offer of Object.values(offers))offer.available=!offer.locked&&budget>=offer.cost;
 return offers;
}
export function spendPublicBudget(state,project,now=Date.now()){
 if(!state.worldEconomyEnabled)return {ok:false,reason:'unavailable'};
 const offer=publicProjectOffers(state,now)[project];
 if(!offer)return {ok:false,reason:'invalid-project'};
 if(offer.locked)return {ok:false,reason:project==='audit'&&offer.cooldownActive?'cooldown':'locked'};
 if(!offer.available)return {ok:false,reason:'funds'};
 state.publicBudget=Math.max(0,state.publicBudget-offer.cost);
 state.publicSpent=cap((state.publicSpent||0)+offer.cost);
 if(project==='services')state.publicServicesLevel++;
 if(project==='solidarity')state.internationalAidLevel++;
 if(project==='transport')state.publicTransportLevel++;
 if(project==='housing')state.publicHousingLevel++;
 if(project==='transparency')state.transparencyHouses++;
 if(project==='inspectorates')state.citizensInspectorates++;
 if(project==='audit'){
  const clock=getAuditCooldown(state,now);
  state.auditCharges=clock.charges-1;
  // At a full reserve, begin a new earning interval only when spent.
  // Otherwise preserve elapsed fractional progress toward the next charge.
  state.auditChargeAt=clock.full?time(now):Math.min(time(now),state.auditChargeAt||time(now))+clock.added*AUDIT_COOLDOWN_MS;
  state.lastAuditAt=time(now);
  state.corruption=Math.max(0,(state.corruption||0)*(1-AUDIT_CORRUPTION_REDUCTION));
  state.corruptionAudits=Math.min(100000,(state.corruptionAudits||0)+1);
 }
 if(project==='needs'){
  state.publicNeedsPending=Math.max(0,(state.publicNeedsPending||0)-1);
  state.publicNeedsResolved=Math.min(Number.MAX_SAFE_INTEGER,(state.publicNeedsResolved||0)+1);
 }
 if(project==='maintenance'){
  state.taxSteps=Math.max(0,(state.taxSteps||0)-1500);
  state.productionSteps=Math.max(0,(state.productionSteps||0)-750);
 }
 if(project==='crisis'){
  state.crisesPending=Math.max(0,state.crisesPending-1);
  state.corruption=Math.max(0,(state.corruption||0)-ECONOMIC_CRISIS_CORRUPTION);
 }
 return {ok:true,spent:offer.cost,project};
}
export function getStats(state, now = Date.now()) {
  const cleanupQuota = getCleanupQuota(state, now);
  const cleanupCost=getCleanupCost(state);
  const canReduceInflation = (state.corruption || 0) >= 1
    ? cleanupQuota.remaining > 0 && (!state.worldEconomyEnabled || (state.publicBudget || 0) >= cleanupCost)
    : state.taxSteps >= RULES.taxInflationStep;
  return {
    cash: state.cash, totalEarned: state.totalEarned, publicBudget:state.publicBudget||0, publicTaxesCollected:state.publicTaxesCollected||0, publicSpent:state.publicSpent||0, publicProjects:publicProjectOffers(state), crisesPending:state.crisesPending||0, communism: state.communism, communismPerMinute: getCommunismPerMinute(state), corruption: state.corruption||0, corruptionPerMinute:corruptionPerMinute(state), corruptionBreakdown:getCorruptionBreakdown(state), commerceRevenuePerSecond:commerceRevenuePerSecond(state), clicks: state.clicks,
    productionPerClick: production(state), publicPerClick:state.worldEconomyEnabled?production(state)*getTaxRate(state)/100*(1-corruptionTaxLeakage(state)):0, corruptionLoss:state.corruptionLoss||0, manualProductionBonus: manualProductionBonus(state), taxesPerSecond: state.worldEconomyEnabled?0:taxes(state),
    business: getBusinessEconomy(state),
    totalOwned: Object.values(state.owned).reduce((total, count) => total + count, 0),
    unlockedCount: ACTIVITIES.filter(item => item.unlock <= state.communism).length,
    productionBase: state.counters.production, taxBase: state.counters.taxes,
    productionBonusPercent: state.counters.productionBonusPercent, taxBonusPercent: state.counters.taxBonusPercent,
    productionInflation: inflation(state.productionSteps, RULES.productionInflationStep),
    taxInflation: inflation(state.taxSteps, RULES.taxInflationStep),
    cleanupQuota, cleanupCost, publicCostScale:getPublicCostScale(state), canReduceInflation,
    plan: { unlocked: state.plan.status !== 'idle' || state.communism >= RULES.planUnlock, status: state.plan.status,
      remainingMs: state.plan.remainingMs,
      durationMs: state.plan.status === 'idle' ? planDuration(state) : state.plan.durationMs,
      nextDurationMs: planDuration(state),
      reward: planReward(state), communismReward: getPlanCommunismReward(state), completed: state.plan.completed },
    offline: { ...state.offline },
  };
}

// World economy prices are funded by tax receipts, not by the full turnover.
export const WORLD_ACTIVITY_PRICE_FACTOR=.5;
export const WORLD_ACTIVITY_TARGET_SECONDS=3600;
const WORLD_ACTIVITY_TARGET_TAX=.9;
function worldActivityBasePrice(item,index){
  const reduced=item.initialPrice*WORLD_ACTIVITY_PRICE_FACTOR;
  if(index===0)return reduced;
  // A first purchase of the next tier should be financeable with the proceeds
  // of a single established business from an earlier tier, at 90% taxation,
  // even with maximum infrastructure pressure and corruption losses (before
  // additional crises). Prices never depend on the player's chosen rate.
  const priorGross=Math.max(...ACTIVITIES.slice(0,index).map(a=>BUSINESS_TYPES[a.id][0]*BUSINESS_REBALANCE/60));
  const netShare=WORLD_ACTIVITY_TARGET_TAX*(1-MAX_CORRUPTION_REVENUE_LOSS)-MAX_INFRASTRUCTURE_PRESSURE;
  return Math.min(reduced,Math.floor(priorGross*netShare*WORLD_ACTIVITY_TARGET_SECONDS));
}
function priceFor(item, index, owned, radioCount, worldEconomyEnabled=false) {
  const basePrice=worldEconomyEnabled?worldActivityBasePrice(item,index):item.initialPrice;
  const discounts = visits(radioCount, index);
  const direct = basePrice * RULES.priceGrowth ** owned / 3 ** discounts;
  if (Number.isFinite(direct) && direct > 0) {
    return Math.max(RULES.minimumPrice, Math.min(RULES.maxNumber, direct));
  }
  const logPrice = Math.log(basePrice) + owned * Math.log(RULES.priceGrowth)
    - discounts * Math.log(3);
  return Math.max(RULES.minimumPrice, Math.min(RULES.maxNumber, Math.exp(logPrice)));
}

/** The effects shown are those of the NEXT purchase, including dissident boosts. */
export function getActivity(state, id) {
  const entry = BY_ID.get(id);
  if (!entry) return null;
  const { item, index } = entry;
  const multiplier = Math.min(RULES.maxNumber, 2 ** visits(state.owned.dissidence, index));
  const political=getActivityPoliticalOffer(state,id);
  const effects = Object.fromEntries(Object.entries(item.effects).map(([key, value]) =>
    [key, key === 'communism' ? political.communismOnPurchase : cap(value * multiplier)]));
  const cost = priceFor(item, index, state.owned[id], state.owned.radio,state.worldEconomyEnabled);
  const unlocked = state.communism >= item.unlock;
  return { ...item, effects, owned: state.owned[id], cost, unlocked,
    canBuy: unlocked && purchaseFunds(state) >= cost && state.owned[id] < RULES.maxOwned };
}

/**
 * Quote up to quantity affordable units; 'max' is limited to 1,000 per action.
 * Numeric batches may also be partial. Costs include the radio's self-discount.
 */
export function quotePurchase(state, id, quantity = 1) {
  const entry = BY_ID.get(id);
  if (!entry) return { ok: false, reason: 'unknown-activity', quantity: 0, cost: 0, requested: 0, maxReached: false };
  if (quantity !== 'max' && (!Number.isSafeInteger(quantity) || quantity < 1)) {
    return { ok: false, reason: 'invalid-quantity', quantity: 0, cost: 0, requested: 0, maxReached: false };
  }
  const requested = quantity === 'max' ? RULES.maxBatch : Math.min(RULES.maxBatch, quantity);
  const result = { ok: false, quantity: 0, cost: 0, requested, maxReached: false };
  if (state.communism < entry.item.unlock) return { ...result, reason: 'locked' };
  const available = Math.min(requested, RULES.maxOwned - state.owned[id]);
  if (available <= 0) return { ...result, reason: 'ownership-limit', maxReached: true };
  for (let count = 0; count < available; count += 1) {
    const cost = priceFor(entry.item, entry.index, state.owned[id] + count,
      state.owned.radio + (id === 'radio' ? count : 0),state.worldEconomyEnabled);
    if (cost > purchaseFunds(state) - result.cost) break;
    result.cost += cost;
    result.quantity += 1;
  }
  result.ok = result.quantity > 0;
  result.maxReached = result.quantity === RULES.maxBatch || state.owned[id] + result.quantity === RULES.maxOwned;
  if (!result.ok) result.reason = 'insufficient-funds';
  return result;
}

/** Mutates state; a failed purchase leaves it unchanged. */
export function buyActivity(state, id, quantity = 1) {
  const quote = quotePurchase(state, id, quantity);
  if (!quote.ok) return { ok: false, reason: quote.reason, bought: 0, spent: 0 };
  spendPurchaseFunds(state,quote.cost);
  for (let count = 0; count < quote.quantity; count += 1) {
    const { effects } = getActivity(state, id);
    state.counters.production = cap(state.counters.production + effects.production);
    state.counters.taxes = cap(state.counters.taxes + effects.taxes);
    state.counters.productionBonusPercent = cap(state.counters.productionBonusPercent + effects.productionPercent);
    state.counters.taxBonusPercent = cap(state.counters.taxBonusPercent + effects.taxPercent);
    applyCommunismReward(state,effects.communism);
    const risk=getActivityPoliticalOffer(state,id).corruptionOnPurchase;
    if(risk)
      state.corruption=Math.min(1e6,(state.corruption||0)+risk);
    // Increment AFTER applying effects: a doubling never alters already-owned items.
    state.owned[id] += 1;
  }
  return { ok: true, bought: quote.quantity, spent: quote.cost };
}

/** A converted commerce stays in service and changes its business type.
 * Its trade-in value offsets the new structure, without cashing out.
 */
/** Every owned business can become any other purchasable, unlocked activity.
 * An establishment is never sold outright, and the same type is excluded.
 * US imports may also be converted into any standard activity.
 */
export const CONVERSION_TARGETS=Object.freeze(Object.fromEntries([
 ...ACTIVITIES.map(source=>[source.id,Object.freeze(ACTIVITIES.filter(target=>target.id!==source.id).map(target=>target.id))]),
 ...['us-imports','bureaucracy','propaganda','mobilization','institute','bilateral'].map(id=>[id,Object.freeze(ACTIVITIES.map(target=>target.id))]),
]));
export const CONVERSION_TRADE_IN_RATE=.40;
const conversionSourceType=id=>id?.startsWith('bilateral:')?'bilateral':id;
const specialConversionFields={
 'us-imports':'importsOwned',bureaucracy:'bureaucracyOffices',propaganda:'propagandaAgencies',
 mobilization:'mobilizationHouses',institute:'ideologyInstitutes',bilateral:'bilateralAgreements'
};
function conversionSourcePrice(sourceId,count,state){
 const type=conversionSourceType(sourceId);
 if(type==='us-imports')return Math.round(35000*1.18**(count-1));
 if(type==='bureaucracy')return Math.round(1200*1.32**(count-1));
 if(type==='propaganda')return Math.round(2500*1.35**(count-1));
 if(type==='bilateral'){
  const id=sourceId.slice('bilateral:'.length);
  return /^\d+$/.test(id)&&Number(id)<195?4500+Number(id)*350:NaN;
 }
 if(IDEOLOGY_INSTITUTIONS[type]){
  const rule=IDEOLOGY_INSTITUTIONS[type];
  return Math.ceil(rule.baseCost*rule.growth**(count-1));
 }
 const entry=BY_ID.get(type);
 return priceFor(entry.item,entry.index,count-1,state.owned.radio,state.worldEconomyEnabled);
}
export function quoteActivityConversion(state,sourceId,targetId){
 if(!state.worldEconomyEnabled)return {ok:false,reason:'unavailable'};
 const type=conversionSourceType(sourceId);
 const options=CONVERSION_TARGETS[type];
 if(!Object.hasOwn(CONVERSION_TARGETS,type))return {ok:false,reason:'not-convertible'};
 if(!options.includes(targetId))return {ok:false,reason:'invalid-target'};
 const field=specialConversionFields[type];
 const count=field?(state[field]||0):(state.owned?.[sourceId]||0);
 if(!Number.isSafeInteger(count)||count<1)return {ok:false,reason:'not-owned'};
 const target=getActivity(state,targetId);
 if(!target||!target.unlocked)return {ok:false,reason:'locked'};
 if(target.owned>=RULES.maxOwned)return {ok:false,reason:'ownership-limit'};
 const lastPrice=conversionSourcePrice(sourceId,count,state);
 if(Number.isNaN(lastPrice))return {ok:false,reason:'invalid-source'};
 const tradeInValue=Math.round(lastPrice*CONVERSION_TRADE_IN_RATE*100)/100;
 // Only a positive difference is payable; no cash is ever refunded.
 const cost=Math.max(0,Math.round((target.cost-tradeInValue)*100)/100);
 return {ok:true,sourceId,targetId,cost,tradeInValue,targetPrice:target.cost,
   available:purchaseFunds(state)>=cost,sourceCount:count,targetCount:target.owned};
}
export function convertActivity(state,sourceId,targetId){
 const quote=quoteActivityConversion(state,sourceId,targetId);
 if(!quote.ok)return quote;
 if(!quote.available)return {ok:false,reason:'funds',cost:quote.cost};
 spendPurchaseFunds(state,quote.cost);
 const field=specialConversionFields[conversionSourceType(sourceId)];
 if(field)state[field]--;
 else state.owned[sourceId]--;
 state.owned[targetId]++;
 // The prior one-time awards remain, with no new free purchase award.
 // Passive income/communism/corruption derive from the replacement business.
 return {ok:true,sourceId,targetId,cost:quote.cost,tradeInValue:quote.tradeInValue,targetPrice:quote.targetPrice};
}

/** Ideological establishments generate support, but each also causes ongoing
 * corruption; they are financed by the public budget.
 * Limited quantities and increasing costs prevent buying unlimited passive gain.
 */
export const IDEOLOGY_INSTITUTIONS=Object.freeze({
 mobilization:Object.freeze({
  name:'Maisons de mobilisation',field:'mobilizationHouses',baseCost:6000,growth:1.55,
  max:12,unlock:40,communismOnPurchase:2,communismPerMinute:.25,corruptionPerMinute:.18,corruptionOnPurchase:1
 }),
 institute:Object.freeze({
  name:'Instituts idéologiques',field:'ideologyInstitutes',baseCost:24000,growth:1.75,
  max:8,unlock:150,communismOnPurchase:4,communismPerMinute:.55,corruptionPerMinute:.42,corruptionOnPurchase:3
 })
});
export function getIdeologyInstitutionOffer(state,id){
 const definition=IDEOLOGY_INSTITUTIONS[id];
 if(!definition)return null;
 const count=Math.max(0,Math.min(definition.max,state[definition.field]||0));
 const cost=Math.ceil(definition.baseCost*definition.growth**count);
 const locked=!state.worldEconomyEnabled||state.communism<definition.unlock;
 return {...definition,count,cost,locked,available:!locked&&count<definition.max&&purchaseFunds(state)>=cost};
}
export function buyIdeologyInstitution(state,id){
 const offer=getIdeologyInstitutionOffer(state,id);
 if(!offer)return {ok:false,reason:'invalid-institution'};
 if(!state.worldEconomyEnabled)return {ok:false,reason:'unavailable'};
 if(offer.count>=offer.max)return {ok:false,reason:'limit'};
 if(offer.locked)return {ok:false,reason:'locked'};
 if(!offer.available)return {ok:false,reason:'funds'};
 spendPurchaseFunds(state,offer.cost);
 state[offer.field]=offer.count+1;
 state.corruption=Math.min(1e6,(state.corruption||0)+offer.corruptionOnPurchase);
 const communismGained=applyCommunismReward(state,offer.communismOnPurchase);
 return {ok:true,id,spent:offer.cost,offer,communismGained};
}

/** Dubious propaganda purchase, distinct from legitimate public services. */
export function getPropagandaOffer(state){
 const count=state.propagandaAgencies||0;
 const cost=Math.round(2500*Math.pow(1.35,count));
 return {count,cost,corruptionOnPurchase:SENSITIVE_CORRUPTION.propaganda.onPurchase,corruptionPerMinute:SENSITIVE_CORRUPTION.propaganda.perMinute,communismOnPurchase:SENSITIVE_CORRUPTION.propaganda.communismOnPurchase,
   communismPerMinute:SENSITIVE_CORRUPTION.propaganda.communismPerMinute,available:state.worldEconomyEnabled&&count<1000&&state.communism>=40&&purchaseFunds(state)>=cost};
}
export function buyPropagandaAgency(state){
 const offer=getPropagandaOffer(state);
 if(!offer.available)return {ok:false,reason:state.communism<40?'locked':'funds'};
 spendPurchaseFunds(state,offer.cost);
 state.propagandaAgencies++;
 state.corruption=Math.min(1e6,(state.corruption||0)+offer.corruptionOnPurchase);
 const communismGained=applyCommunismReward(state,offer.communismOnPurchase);
 return {ok:true,spent:offer.cost,offer,communismGained};
}

/** Mutates state. The clock is advanced separately by the UI.
 * Secret interaction: active anthem playback shields a manual production click
 * from the communism penalty. Audio playback is verified by the UI, never saved.
 */
export function clickProduce(state,{anthemPlaying=false}={}) {
  const gross=production(state);
  let earned, taxCollected=0;
  if(state.worldEconomyEnabled){
    const tax=gross*getTaxRate(state)/100;
    const corruptionLoss=tax*corruptionTaxLeakage(state);
    taxCollected=addPublicMoney(state,tax-corruptionLoss,true);
    state.corruptionLoss=cap((state.corruptionLoss||0)+corruptionLoss);
    earned=addMoney(state,gross-tax)+taxCollected;
    state.totalEarned=cap(state.totalEarned+taxCollected);
  }else earned=addMoney(state,gross);
  const communismLost=state.worldEconomyEnabled&&!anthemPlaying?applyCommunismPenalty(state,STAKHANOV_COMMUNISM_COST):0;
  state.clicks = cap(state.clicks + 1, Number.MAX_SAFE_INTEGER);
  if(!state.worldEconomyEnabled)state.productionSteps = Math.min(RULES.productionInflationStep * RULES.maxInflation, state.productionSteps + 1);
  return { ok: true, earned, taxCollected, gross, communismLost };
}

/** Sum historical per-second income, crossing at most 100 inflation boundaries. */
function collectTaxes(state, seconds) {
  let remaining = seconds;
  let earned = 0;
  const base = grossTaxes(state)*(1-Math.min(15,Math.floor((state.corruption||0)/25))/100);
  while (remaining > 0 && state.taxSteps < RULES.taxInflationStep * RULES.maxInflation) {
    const rate = inflation(state.taxSteps, RULES.taxInflationStep);
    const segment = Math.min(remaining, RULES.taxInflationStep - state.taxSteps % RULES.taxInflationStep);
    earned += base * (1 - rate / 100) * segment;
    state.taxSteps += segment;
    remaining -= segment;
  }
  const addedCorruption=corruptionPerMinute(state)*seconds/60;
  if(addedCorruption!==0)state.corruption=Math.max(0,Math.min(1e6,(state.corruption||0)+addedCorruption));
  state.productionSteps = Math.max(0, state.productionSteps - seconds);
  state.automaticSeconds = cap(state.automaticSeconds + seconds, Number.MAX_SAFE_INTEGER);
  return addMoney(state, earned+seconds*commerceRevenuePerSecond(state));
}

/**
 * Mutates state once per time interval. Fractional seconds are carried forward.
 * Backward clocks earn nothing; the previous watermark prevents double credit.
 */
export function advance(state, now = Date.now()) {
  now = time(now);
  const elapsedMs = Math.max(0, now - state.lastUpdate);
  const creditedMs = Math.min(elapsedMs, RULES.offlineCapMs);
  const result = { ok: true, earned: 0, communismEarned: 0, taxesEarned: 0, crisesCreated: 0, elapsedMs, creditedMs, capped: elapsedMs > creditedMs };
  if (elapsedMs === 0) return result;
  state.lastUpdate = now; // Discard time over the cap, rather than banking it.
  if(state.worldEconomyEnabled){
    const elapsed=state.secondRemainderMs+creditedMs;
    const seconds=Math.floor(elapsed/1000);
    state.secondRemainderMs=elapsed-seconds*1000;
    const communismElapsed=(state.communismRemainderMs||0)+creditedMs;
    const fullMinutes=Math.floor(communismElapsed/60000);
    state.communismRemainderMs=communismElapsed-fullMinutes*60000;
    if(fullMinutes>0){
      const rate=getCommunismPerMinute(state);
      result.communismEarned=Math.min(cap(rate*fullMinutes),RULES.maxNumber-state.communism);
      state.communism=cap(state.communism+result.communismEarned);
    }
    if(seconds>0){
      // A new crisis appears every 15 minutes of business activity (max 3).
      // Splitting at crisis boundaries avoids losing accuracy after long returns.
      let remaining=seconds;
      while(remaining>0){
        const finances=getBusinessEconomy(state);
        const runningBusiness=finances.owned>0;
        const untilCrisis=900-Math.floor((state.crisisRemainderMs||0)/1000);
        const segment=Math.min(remaining,60,runningBusiness?Math.max(1,untilCrisis):remaining);
        result.earned+=addMoney(state,finances.netToTreasuryPerSecond*segment);
        const available=Math.max(0,RULES.maxNumber-state.publicBudget);
        const taxes=Math.min(cap(finances.taxesCollectedPerSecond*segment),available);
        state.publicBudget=cap(state.publicBudget+taxes);
        state.publicTaxesCollected=cap(state.publicTaxesCollected+taxes);
        result.taxesEarned+=taxes;
        state.totalEarned=cap(state.totalEarned+taxes);
        const leakage=cappedReserveLoss(state,finances,segment,state.publicBudget);
        const taxLeakage=finances.corruptionTaxLossPerSecond*segment;
        state.publicBudget=Math.max(0,state.publicBudget-leakage);
        state.corruptionLoss=cap((state.corruptionLoss||0)+leakage+taxLeakage);
        result.corruptionLoss=(result.corruptionLoss||0)+leakage+taxLeakage;
        // A public infrastructure bill never confiscates money already distributed to citizens.
        const infrastructureCost=cap(finances.infrastructure.costPerSecond*segment);
        const publicPaid=Math.min(state.publicBudget,infrastructureCost);
        state.publicBudget=Math.max(0,state.publicBudget-publicPaid);
        result.infrastructureCost=(result.infrastructureCost||0)+publicPaid;
        result.infrastructureShortfall=(result.infrastructureShortfall||0)+Math.max(0,infrastructureCost-publicPaid);
        state.infrastructureCosts=cap((state.infrastructureCosts||0)+publicPaid);
        state.automaticSeconds=cap(state.automaticSeconds+segment,Number.MAX_SAFE_INTEGER);
        const addedCorruption=corruptionPerMinute(state)*segment/60;
        if(addedCorruption!==0)state.corruption=Math.max(0,Math.min(1e6,(state.corruption||0)+addedCorruption));
        remaining-=segment;
        if(runningBusiness){
          state.crisisRemainderMs+=segment*1000;
          if(state.crisisRemainderMs>=900000){
            state.crisisRemainderMs-=900000;
            state.crisesGenerated=cap((state.crisesGenerated||0)+1,Number.MAX_SAFE_INTEGER);
            if(state.crisesPending<3){
              state.crisesPending++;
              state.corruption=Math.min(1e6,(state.corruption||0)+ECONOMIC_CRISIS_CORRUPTION);
              result.crisesCreated++;
            }
          }
        }
      }
    }
    if(seconds>0&&generatePublicNeed(state,now))result.publicNeedsCreated=1;
    if(state.plan.status==='running'){
      state.plan.remainingMs=Math.max(0,state.plan.remainingMs-creditedMs);
      if(state.plan.remainingMs===0)state.plan.status='ready';
    }
    return result;
  }
  const tickMs = state.tickRemainderMs + creditedMs;
  const seconds = Math.floor(tickMs / 1000);
  state.tickRemainderMs = tickMs - seconds * 1000;
  if (seconds > 0) result.earned = collectTaxes(state, seconds);
  if (state.plan.status === 'running') {
    state.plan.remainingMs = Math.max(0, state.plan.remainingMs - creditedMs);
    if (state.plan.remainingMs === 0) state.plan.status = 'ready';
  }
  return result;
}

/** Begin one plan. The duration is fixed when it starts. */
export function startPlan(state, now = Date.now()) {
  advance(state, now);
  if (state.communism < RULES.planUnlock) return { ok: false, reason: 'locked' };
  if (state.plan.status !== 'idle') return { ok: false, reason: 'plan-active' };
  state.plan.status = 'running';
  state.plan.remainingMs = planDuration(state);
  state.plan.durationMs = state.plan.remainingMs;
  return { ok: true, durationMs: state.plan.remainingMs };
}

/** Claim both rewards for a completed plan exactly once. */
export function claimPlan(state, now = Date.now()) {
  advance(state, now);
  if (state.plan.status !== 'ready') return { ok: false, reason: 'plan-not-ready', earned: 0 };
  const earned = state.worldEconomyEnabled?addPublicMoney(state,planReward(state)):addMoney(state,planReward(state));
  if(state.worldEconomyEnabled)state.totalEarned=cap(state.totalEarned+earned);
  const previousCommunism = state.communism;
  state.communism = cap(previousCommunism + getPlanCommunismReward(state));
  state.plan.completed = Math.min(RULES.maxOwned, state.plan.completed + 1);
  state.plan.status = 'idle';
  state.plan.remainingMs = 0;
  state.plan.durationMs = 0;
  return { ok: true, earned, communism: state.communism - previousCommunism };
}

/** Historical anticorruption action: -1 inflation point, one tax tick, +1 communism. */
export function reduceInflation(state, now = Date.now()) {
  if((state.corruption||0)>=1){
    const quota = getCleanupQuota(state, now);
    if (quota.remaining === 0) return { ok: false, reason: 'cleanup-quota' };
    // In the world economy, restoring political confidence costs public
    // resources as well as a daily cleanup use.
    const cost=getCleanupCost(state);
    if((state.publicBudget||0)<cost)return {ok:false,reason:'public-funds',required:cost};
    const removed=Math.min(5,state.corruption);
    state.publicBudget=Math.max(0,(state.publicBudget||0)-cost);
    state.publicSpent=cap((state.publicSpent||0)+cost);
    state.corruption=Math.max(0,state.corruption-removed);
    state.cleanupDay = quota.day;
    state.cleanupUses = quota.used + 1;
    return {ok:true,earned:0,corruptionReduced:removed,spent:cost};
  }
  if (state.taxSteps < RULES.taxInflationStep) return { ok: false, reason: 'no-inflation', earned: 0 };
  state.taxSteps -= RULES.taxInflationStep;
  const earned = addMoney(state, taxes(state));
  state.communism = cap(state.communism + 1);
  return { ok: true, earned };
}

/** Advances state, then returns an independent JSON-compatible save object. */
export function exportState(state, now = Date.now()) {
  advance(state, now);
  const { offline, recovered, ...persistent } = state;
  return JSON.parse(JSON.stringify(persistent));
}

/** Diplomatic events follow campaign progress and share the economy save. */
const institutionNames = new Map([
  ['publicServicesLevel', 'Services publics'],
  ['internationalAidLevel', 'Solidarité internationale'],
  ['publicTransportLevel', 'Transports publics'],
  ['publicHousingLevel', 'Logements coopératifs'],
  ['transparencyHouses', 'Maisons de la transparence'],
  ['citizensInspectorates', 'Inspections citoyennes'],
]);

const scenarios = [
  {
    id: 'local-revolt', stage: 'first', name: 'Révolte de militants capitalistes',
    description: 'Un collectif réclame le retrait des premiers accords. Des assemblées et des services de proximité peuvent rétablir le dialogue.',
    corruptionPerMinute: .08,
    requirements: [['dissidence', 1], ['publicServicesLevel', 1]],
  },
  {
    id: 'short-supply', stage: 'first', name: 'Livraison contestée',
    description: 'Deux partenaires se disputent la répartition des premières livraisons. Relance la production et organise un partage des stocks.',
    corruptionPerMinute: .06,
    requirements: [['matches', 2], ['beer', 1], ['internationalAidLevel', 1]],
  },
  {
    id: 'conflicting-news', stage: 'first', name: 'Rumeurs de rupture',
    description: 'Des annonces contradictoires mettent une alliance en doute. Une radio et des comptes accessibles permettent de clarifier l’accord.',
    corruptionPerMinute: .07,
    requirements: [['radio', 1], ['transparencyHouses', 1]],
  },
  {
    id: 'customs', stage: 'network', name: 'Blocage douanier',
    description: 'Des cargaisons sont retenues à la frontière. Il faut renforcer les transports et partager des réserves alimentaires avec les partenaires touchés.',
    corruptionPerMinute: .25,
    requirements: [['publicTransportLevel', 3], ['canning', 2], ['internationalAidLevel', 2]],
  },
  {
    id: 'public-contracts', stage: 'network', name: 'Marchés publics contestés',
    description: 'Plusieurs délégations demandent des preuves que les contrats communs ont été attribués équitablement.',
    corruptionPerMinute: .32,
    requirements: [['transparencyHouses', 1], ['citizensInspectorates', 1], ['grocery', 2]],
  },
  {
    id: 'cross-border-housing', stage: 'network', name: 'Crise du logement frontalier',
    description: 'Les déplacements entre partenaires saturent les services près des frontières. Les délégations demandent des logements et des transports supplémentaires.',
    corruptionPerMinute: .28,
    requirements: [['publicHousingLevel', 3], ['publicTransportLevel', 3], ['publicServicesLevel', 4]],
  },
  {
    id: 'exit-movement', stage: 'complete', name: 'Mouvement de rupture de la coopération',
    description: 'Des militants capitalistes réclament le retrait de plusieurs pays. Des assemblées et des garanties publiques peuvent maintenir la coopération.',
    corruptionPerMinute: .7,
    requirements: [['dissidence', 6], ['publicServicesLevel', 8], ['citizensInspectorates', 1]],
  },
  {
    id: 'solidarity-budget', stage: 'complete', name: 'Désaccord sur le fonds de solidarité',
    description: 'Les partenaires contestent la répartition du budget commun. Il faut renforcer le fonds, publier les comptes et garantir des réserves alimentaires.',
    corruptionPerMinute: .65,
    requirements: [['internationalAidLevel', 6], ['transparencyHouses', 1], ['canning', 5]],
  },
  {
    id: 'shared-grid', stage: 'complete', name: 'Panne du réseau intercontinental',
    description: 'Une panne interrompt les échanges entre plusieurs continents. Remets en service les lignes électriques et les circuits d’approvisionnement.',
    corruptionPerMinute: .6,
    requirements: [['electrification', 5], ['publicTransportLevel', 8], ['collectivisation', 4]],
  },
];

const diplomaticScenariosById = new Map(scenarios.map(scenario => [scenario.id, scenario]));
const MINUTE_MS = 60_000;

export const MAX_DIPLOMATIC_CRISES=3;
function validCountry(id){return typeof id==='string'&&/^\d+$/.test(id)&&Number(id)<195;}
function hydrateDiplomacy(raw) {
 const activeCrises=[];
 if(Array.isArray(raw?.activeCrises)){
  for(const entry of raw.activeCrises){
   if(!diplomaticScenariosById.has(entry?.id)||!(validCountry(entry.countryId)||entry.countryId===null)||activeCrises.some(c=>c.countryId===entry.countryId))continue;
   activeCrises.push({id:entry.id,countryId:entry.countryId});
   if(activeCrises.length>=MAX_DIPLOMATIC_CRISES)break;
  }
 }
 const activeId=diplomaticScenariosById.has(raw?.activeId)?raw.activeId:null;
 // Legacy single crisis has no country. Assign it on the next world update.
 if(!activeCrises.length&&activeId)activeCrises.push({id:activeId,countryId:null});
 const lastId=diplomaticScenariosById.has(raw?.lastId)?raw.lastId:null;
 const nextAt=Number.isSafeInteger(raw?.nextAt)&&raw.nextAt>0&&raw.nextAt<=MAX_TIME?raw.nextAt:0;
 return {activeCrises,lastId,nextAt};
}
function activeDiplomaticEntries(state){
 const d=state.diplomacy;
 if(!d)return [];
 return d.activeCrises?.length?d.activeCrises:(diplomaticScenariosById.has(d.activeId)?[{id:d.activeId,countryId:null}]:[]);
}
function schedule(diplomacy,now,random){
 const [min,max]=diplomacy.lastId||diplomacy.activeCrises?.length?[20,40]:[8,15];
 diplomacy.nextAt=now+Math.round((min+random()*(max-min))*MINUTE_MS);
}
// Only the owning tab rolls events. No backlog or retroactive corruption.
export function advanceDiplomacy(state,partners,complete,now=Date.now(),random=Math.random){
 const countries=Array.isArray(partners)?[...new Set(partners.filter(validCountry))]:Array.from({length:Math.min(195,Math.max(0,partners||0))},(_,i)=>String(i));
 const diplomacy=state.diplomacy;
 diplomacy.activeCrises=activeDiplomaticEntries(state);
 delete diplomacy.activeId;
 if(!countries.length)return false;
 for(const entry of diplomacy.activeCrises)if(entry.countryId===null)entry.countryId=countries.find(id=>!diplomacy.activeCrises.some(c=>c.countryId===id))??null;
 const available=countries.filter(id=>!diplomacy.activeCrises.some(c=>c.countryId===id));
 if(!available.length||diplomacy.activeCrises.length>=MAX_DIPLOMATIC_CRISES)return false;
 if(!diplomacy.nextAt)schedule(diplomacy,now,random);
 if(now<diplomacy.nextAt)return false;
 const stage=complete?'complete':countries.length>=30?'network':'first';
 let eligible=scenarios.filter(s=>s.stage===stage&&s.id!==diplomacy.lastId&&!diplomacy.activeCrises.some(c=>c.id===s.id));
 if(!eligible.length)eligible=scenarios.filter(s=>s.stage===stage);
 const scenario=eligible[Math.min(eligible.length-1,Math.floor(random()*eligible.length))];
 const countryId=available[Math.min(available.length-1,Math.floor(random()*available.length))];
 diplomacy.activeCrises.push({id:scenario.id,countryId});
 diplomacy.lastId=scenario.id;
 schedule(diplomacy,now,random);
 return true;
}
export function getDiplomaticCrises(state){
 return activeDiplomaticEntries(state).flatMap(entry=>{
  const scenario=diplomaticScenariosById.get(entry.id);
  if(!scenario)return [];
  const requirements=scenario.requirements.map(([item,level])=>{
   const institution=institutionNames.get(item);
   const current=(institution?state[item]:state.owned[item])??0;
   return {item,level,current,name:institution??BY_ID.get(item)?.item.name};
  });
  return [{...scenario,countryId:entry.countryId,key:scenario.id+':'+(entry.countryId??'legacy'),requirements,ready:requirements.every(item=>item.current>=item.level)}];
 });
}
export function getDiplomaticCrisis(state){return getDiplomaticCrises(state)[0]??null;}
export function resolveDiplomaticCrisis(state,now=Date.now(),random=Math.random,key){
 const crises=getDiplomaticCrises(state);
 const crisis=key?crises.find(c=>c.key===key):crises[0];
 if(!crisis?.ready)return false;
 state.diplomacy.activeCrises=activeDiplomaticEntries(state).filter(c=>!(c.id===crisis.id&&c.countryId===crisis.countryId));
 delete state.diplomacy.activeId;
 state.diplomacy.lastId=crisis.id;
 if(!state.diplomacy.nextAt||state.diplomacy.nextAt<now)schedule(state.diplomacy,now,random);
 return true;
}

/** Informational milestones; they do not change balance or grant hidden rewards. */
export function getGoals(state) {
  const stats = getStats(state);
  const definitions = [
    ['first-workshop', 'Le premier atelier', 'Acheter une activité.', stats.totalOwned, 1],
    state.worldEconomyEnabled ? ['first-taxes', 'Des recettes régulières', 'Atteindre 1 rouble de taxes par seconde.', stats.business.taxesCollectedPerSecond, 1] : ['first-taxes', 'Des recettes régulières', 'Atteindre 10 roubles de taxes par seconde.', stats.taxesPerSecond, 10],
    ['new-frequency', 'Une autre fréquence', 'Atteindre 25 points de communisme pour débloquer la radio.', state.communism, 25],
    ['all-activities', 'Toute une économie', 'Débloquer les 22 activités historiques.', stats.unlockedCount, ACTIVITIES.length],
    ['first-plan', 'Le plan quinquennal', 'Atteindre 10 000 points de communisme.', state.communism, RULES.planUnlock],
  ];
  return definitions.map(([id, title, description, current, target]) =>
    ({ id, title, description, current, target, complete: current >= target, progress: Math.min(1, current / target) }));
}

/** Global economy: every owned enterprise pays once per minute.
 * Its turnover is divided between taxes and retained commercial profits.
 * Post-tax profit is distributed to citizens; only public funds are spendable.
 */
// Restore half of the historical per-minute turnover, paid in second-long ticks.
export const BUSINESS_REBALANCE=0.5;
const BUSINESS_TYPES=Object.freeze({
 matches:[150,8],gum:[240,14],beer:[480,22],radio:[750,12],
 dissidence:[900,5],trading:[1050,27],soda:[1400,24],
 grocery:[1800,16],'black-market':[2600,38],posters:[3200,10],
 television:[4500,18],censorship:[4800,32],mausoleum:[5100,15],
 lenin:[5500,20],electrification:[7200,12],canning:[8200,21],
 candy:[9200,24],champagne:[11000,30],collectivisation:[13000,14],
 corn:[12500,9],'virgin-lands':[16000,12],cinema:[18500,23],
 'us-imports':[5400,40],
});
export const TAX_POLICIES=Object.freeze({social:30,balanced:60,solidarity:90});
export const TAX_POLICY_LABELS=Object.freeze({social:'Fiscalité allégée',balanced:'Fiscalité équilibrée',solidarity:'Fiscalité solidaire'});
const validCustomTaxRate=rate=>Number.isInteger(rate)&&rate>=0&&rate<=100;
export function getTaxRate(state){
 return state.taxPolicy==='custom'&&validCustomTaxRate(state.customTaxRate)?state.customTaxRate:(TAX_POLICIES[state.taxPolicy]??TAX_POLICIES.social);
}
export function setCustomTaxRate(state,rate){
 if(!validCustomTaxRate(rate))return false;
 state.customTaxRate=rate;state.taxPolicy='custom';return true;
}
export function setTaxPolicy(state,policy){
 if(!Object.prototype.hasOwnProperty.call(TAX_POLICIES,policy))return false;
 state.taxPolicy=policy;return true;
}
export function activityBusinessRate(state,id){
 const definition=BUSINESS_TYPES[id];
 if(!definition)return null;
 const rate=getTaxRate(state);
 const bilateralTradeBonus=1+Math.min(0.15,(state.bilateralAgreements||0)*0.01);
 const transportBonus=1+Math.min(.18,(state.publicTransportLevel||0)*.015)+Math.min(.03,Math.max(0,(state.publicTransportLevel||0)-12)*.005);
 const grossPerSecond=definition[0]*BUSINESS_REBALANCE/60*bilateralTradeBonus*transportBonus;
 return {grossPerSecond,taxRate:rate,
 taxesPerSecond:grossPerSecond*rate/100,
 treasuryPerSecond:grossPerSecond*(1-rate/100),
 // Keep compatibility fields for older developer tests and external consumers.
 grossPerMinute:grossPerSecond*60,
 taxesPerMinute:grossPerSecond*rate,
 treasuryPerMinute:grossPerSecond*(1-rate/100)*60};
}
export function getBusinessEconomyForPolicy(state,policy){
  if(!Object.prototype.hasOwnProperty.call(TAX_POLICIES,policy))return getBusinessEconomy(state);
  return getBusinessEconomy({...state,taxPolicy:policy});
}
export function getBusinessEconomy(state){
 let gross=0,taxes=0,treasury=0,owned=0;
 for(const [id,count] of Object.entries(state.owned||{})){
  if(!count)continue;
  const rate=activityBusinessRate(state,id);
  if(!rate)continue;
  const units=cap(count,RULES.maxOwned);owned+=units;
  gross+=rate.grossPerSecond*units;taxes+=rate.taxesPerSecond*units;treasury+=rate.treasuryPerSecond*units;
 }
 if(state.importsOwned){
  const rate=activityBusinessRate(state,'us-imports');
  gross+=rate.grossPerSecond*state.importsOwned;
  taxes+=rate.taxesPerSecond*state.importsOwned;
  treasury+=rate.treasuryPerSecond*state.importsOwned;
  owned+=state.importsOwned;
 }
 const leakage=corruptionTaxLeakage(state);
 const administrationEfficiency=1+Math.min(0.20,(state.bureaucracyOffices||0)*0.02)+Math.min(.30,(state.publicServicesLevel||0)*.03)+Math.min(.06,Math.max(0,(state.publicServicesLevel||0)-10)*.01);
 const housingProtection=Math.min(.05,(state.publicHousingLevel||0)*.005)+Math.min(.012,Math.max(0,(state.publicHousingLevel||0)-10)*.002);
 const crisisLoss=Math.max(.038,.10-housingProtection);
 const efficiency=administrationEfficiency*(1-crisisLoss*Math.min(3,state.crisesPending||0))*(1-.04*Math.min(3,state.publicNeedsPending||0));
 const revenueBeforeCorruptionPerSecond=cap(taxes*Math.min(1,efficiency));
 const collected=Math.max(revenueBeforeCorruptionPerSecond*(1-MAX_CORRUPTION_REVENUE_LOSS),cap(taxes*Math.min(1,(1-leakage)*efficiency)));
 const corruptionTaxLossPerSecond=Math.max(0,revenueBeforeCorruptionPerSecond-collected);
 const corruptionReserveLossPerSecond=cappedReserveLoss(state,{revenueBeforeCorruptionPerSecond,corruptionTaxLossPerSecond},1,cap((state.publicBudget||0)+collected));
 const businessIncome=treasury;
 const infrastructure=getInfrastructureNeeds(state,gross,owned);
 return {grossPerSecond:cap(gross),infrastructure,taxesPerSecond:cap(taxes),
 taxesCollectedPerSecond:cap(collected),revenueBeforeCorruptionPerSecond,corruptionTaxLossPerSecond,corruptionReserveLossPerSecond,
 corruptionLossPerSecond:corruptionTaxLossPerSecond+corruptionReserveLossPerSecond,businessIncomePerSecond:cap(businessIncome),
 netToTreasuryPerSecond:cap(businessIncome),
 grossPerMinute:cap(gross*60),taxesPerMinute:cap(taxes*60),
 taxesCollectedPerMinute:cap(collected*60),
 businessIncomePerMinute:cap(businessIncome*60),
 netToTreasuryPerMinute:cap(businessIncome*60),
 taxPolicy:state.taxPolicy||'social',taxRate:getTaxRate(state),owned,
 secondsUntilPayout:(1000-(state.secondRemainderMs||0))/1000};
}
