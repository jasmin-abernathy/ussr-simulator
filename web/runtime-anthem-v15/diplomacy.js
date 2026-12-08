import { ACTIVITIES } from './game-data.js?v=2026-11-28-cooperative-integrity-1';

const activityNames = new Map(ACTIVITIES.map(activity => [activity.id, activity.name]));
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
    requirements: [['transparencyHouses', 2], ['citizensInspectorates', 3], ['grocery', 2]],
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
    requirements: [['dissidence', 6], ['publicServicesLevel', 8], ['citizensInspectorates', 5]],
  },
  {
    id: 'solidarity-budget', stage: 'complete', name: 'Désaccord sur le fonds de solidarité',
    description: 'Les partenaires contestent la répartition du budget commun. Il faut renforcer le fonds, publier les comptes et garantir des réserves alimentaires.',
    corruptionPerMinute: .65,
    requirements: [['internationalAidLevel', 6], ['transparencyHouses', 4], ['canning', 5]],
  },
  {
    id: 'shared-grid', stage: 'complete', name: 'Panne du réseau intercontinental',
    description: 'Une panne interrompt les échanges entre plusieurs continents. Remets en service les lignes électriques et les circuits d’approvisionnement.',
    corruptionPerMinute: .6,
    requirements: [['electrification', 5], ['publicTransportLevel', 8], ['collectivisation', 4]],
  },
];

const byId = new Map(scenarios.map(scenario => [scenario.id, scenario]));
const MINUTE_MS = 60_000;

export function hydrateDiplomacy(raw) {
  const activeId = byId.has(raw?.activeId) ? raw.activeId : null;
  const lastId = byId.has(raw?.lastId) ? raw.lastId : null;
  const nextAt = Number.isSafeInteger(raw?.nextAt) && raw.nextAt > 0 && raw.nextAt <= 8.64e15 ? raw.nextAt : 0;
  return { activeId, lastId, nextAt: activeId ? 0 : nextAt };
}

function schedule(diplomacy, now, random) {
  const [min, max] = diplomacy.lastId ? [20, 40] : [8, 15];
  diplomacy.nextAt = now + Math.round((min + random() * (max - min)) * MINUTE_MS);
}

// Only the tab that owns the save rolls events. An overdue event opens on
// return, so its corruption does not apply to time before it was announced.
export function advanceDiplomacy(state, partners, complete, now = Date.now(), random = Math.random) {
  const diplomacy = state.diplomacy;
  if (!partners || diplomacy.activeId) return false;
  if (!diplomacy.nextAt) schedule(diplomacy, now, random);
  if (now < diplomacy.nextAt) return false;

  const stage = complete ? 'complete' : partners >= 30 ? 'network' : 'first';
  const eligible = scenarios.filter(scenario => scenario.stage === stage && scenario.id !== diplomacy.lastId);
  diplomacy.activeId = eligible[Math.floor(random() * eligible.length)].id;
  diplomacy.nextAt = 0;
  return true;
}

export function getDiplomaticCrisis(state) {
  const scenario = byId.get(state.diplomacy?.activeId);
  if (!scenario) return null;

  const requirements = scenario.requirements.map(([item, level]) => {
    const institution = institutionNames.get(item);
    const current = (institution ? state[item] : state.owned[item]) ?? 0;
    return { item, level, current, name: institution ?? activityNames.get(item) };
  });
  return { ...scenario, requirements, ready: requirements.every(item => item.current >= item.level) };
}

export function resolveDiplomaticCrisis(state, now = Date.now(), random = Math.random) {
  const crisis = getDiplomaticCrisis(state);
  if (!crisis?.ready) return false;

  state.diplomacy.activeId = null;
  state.diplomacy.lastId = crisis.id;
  schedule(state.diplomacy, now, random);
  return true;
}

export function diplomaticCorruptionPerMinute(state) {
  return byId.get(state.diplomacy?.activeId)?.corruptionPerMinute ?? 0;
}
