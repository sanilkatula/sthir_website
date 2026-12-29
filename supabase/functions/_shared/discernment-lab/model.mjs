import content from './content.json' with { type: 'json' };
export { content };
export const SCORING_VERSION = 'student-v1';
export const studentIds = Object.keys(content.studentCases);
export function matchCase(answers) {
  const counts = new Map();
  for (const answer of answers) if (answer) counts.set(answer, (counts.get(answer) || 0) + 1);
  return [...counts].find(([key, count]) => count >= 2 && studentIds.includes(key))?.[0] || 'exploring';
}
export function resolveCase(id) {
  const key=id||'student';return Object.hasOwn(content.studentCases,key)?content.studentCases[key]:Object.hasOwn(content.legacy,key)?content.legacy[key]:undefined;
}
export function plannedMinutes(plan = {}) {
  return ({ slot: 75, reminder: 20, dropin: 110 }[plan.pilot] || 0) +
    ({ personal: 15, teammate: 15, group: 0 }[plan.owner] || 0) + (plan.review ? 15 : 0);
}
export function freshRun(caseId, attemptId = crypto.randomUUID()) {
  return { caseId, attemptId, stage: 1, revision: SCORING_VERSION, opened: [], first: {}, framing: {}, update: {}, plan: {}, personal: '' };
}
export function problem(status, message) { const error = new Error(message); error.status = status; return error; }
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function exactKeys(value, keys) { return plain(value) && Object.keys(value).every(key => keys.includes(key)); }
function choices(value, keys, options, complete) {
  if (!exactKeys(value, keys)) throw problem(400, 'Invalid answer group.');
  for (const key of keys) {
    const answer = value[key];
    if (answer === undefined && !complete) continue;
    if (typeof answer !== 'string' || !options[key].includes(answer)) throw problem(400, 'Choose a valid answer for each required question.');
  }
  return Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
}
export function validateRun(value) {
  const keys = ['caseId','attemptId','stage','revision','opened','first','framing','update','plan','personal','completed'];
  if (!exactKeys(value, keys)) throw problem(400, 'Invalid assessment.');
  const caseId = value.caseId || 'student', selected = resolveCase(caseId);
  if (!selected || typeof caseId !== 'string') throw problem(400, 'Unknown assessment case.');
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value.attemptId || '')) throw problem(400, 'Invalid attempt ID.');
  if (!Number.isInteger(value.stage) || value.stage < 1 || value.stage > 5) throw problem(400, 'Invalid assessment stage.');
  const revision = value.revision === undefined ? SCORING_VERSION : value.revision;
  if (typeof revision !== 'string' || !revision || revision.length > 64 || studentIds.includes(caseId) && revision !== SCORING_VERSION) throw problem(400, 'Invalid rubric version.');
  const ids = selected.evidence.map(item => item.id);
  if (!Array.isArray(value.opened) || value.opened.length > 3 || new Set(value.opened).size !== value.opened.length || value.opened.some(id => !ids.includes(id))) throw problem(400, 'Open up to three distinct sources.');
  const indexed = list => list.map((_, index) => String(index));
  const complete = value.completed !== undefined;
  if (complete && (value.stage !== 5 || typeof value.completed !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(value.completed) || !Number.isFinite(Date.parse(value.completed)))) throw problem(400, 'Invalid completion.');
  const run = { caseId, attemptId: value.attemptId, stage: value.stage, revision, opened: [...value.opened] };
  run.first = choices(value.first, ['decision','confidence'], { decision: indexed(selected.choices), confidence: indexed(content.confidenceLabels) }, value.stage > 1 || complete);
  run.framing = choices(value.framing, ['fact0','fact1','fact2','middle','end'], { fact0: ['observed','assumed'], fact1: ['observed','assumed'], fact2: ['observed','assumed'], middle: indexed(selected.chain.middle), end: indexed(selected.chain.end) }, value.stage > 3 || complete);
  run.update = choices(value.update, ['decision','reason','recheck','confidence'], { decision: indexed(selected.choices), reason: indexed(selected.reasons), recheck: indexed(selected.recheck), confidence: indexed(content.confidenceLabels) }, value.stage > 4 || complete);
  const planKeys = Object.keys(selected.planOptions), planValue = { ...value.plan };
  if (!plain(value.plan) || !exactKeys(value.plan, [...planKeys, 'personal'])) throw problem(400, 'Invalid pilot plan.');
  delete planValue.personal;
  run.plan = choices(planValue, planKeys, Object.fromEntries(planKeys.map(key => [key, selected.planOptions[key].options.map(item => item[0])])), complete);
  const personal = value.plan.personal === undefined ? value.personal ?? '' : value.plan.personal;
  if (typeof personal !== 'string' || personal.length > 1500 || typeof (value.personal ?? '') !== 'string') throw problem(400, 'Keep your optional next step within 1,500 characters.');
  run.plan.personal = complete ? personal.trim() : personal;
  run.personal = run.plan.personal;
  if (complete) run.completed = new Date(value.completed).toISOString();
  return run;
}
export function scoreRun(run) {
  const selected = resolveCase(run.caseId), key = content.correctByForm.pre, plan = run.plan || {}, minutes = plannedMinutes(plan);
  const checks = [
    ['records','voices','operations'].map(id => [run.opened.includes(id), `Opened ${selected.evidence.find(source => source.id === id).title}.`]),
    selected.facts.map(([text, classification], index) => [run.framing['fact'+index] === classification, `“${text}” is ${classification}.`]),
    ['middle','end'].map(part => [run.framing[part] === key[part], `Selected the supported ${part === 'middle' ? 'next effect' : 'consequence'} in the chain.`]),
    ['decision','reason','recheck'].map(part => [run.update[part] === key[part], `Selected the evidence-aligned ${part === 'decision' ? 'revised choice' : part === 'reason' ? 'reason' : 'reconsideration trigger'}.`]),
    [[plan.pilot === 'slot' && minutes <= 120, 'Chose the evidence-aligned pilot within the 120-minute budget.'], [plan.measure === 'target', 'Selected the relevant target measure.'], [plan.measure === 'target' && plan.threshold === 'quantified', 'Paired the target measure with a quantified success threshold.']],
    [[['personal','teammate'].includes(plan.owner), 'Named a person to set up the test.'], [plan.when === 'tomorrow', 'Scheduled the first step by tomorrow.'], [plan.review === 'capacity', 'Chose a review that checks a failed outcome before expanding.']]
  ];
  const profile = Object.fromEntries(content.labDimensions.map((dimension, index) => [dimension.name, { score: checks[index].filter(([pass]) => pass).length, max: dimension.max, explanation: checks[index].map(([pass, text]) => ({ earned: pass, text })) }]));
  const values = Object.values(profile).map(dimension => dimension.score);
  const firstSource = selected.evidence.find(source => source.id === run.opened[0]);
  return { scoringVersion: SCORING_VERSION, profile, choiceQuality: values.slice(0,4).reduce((a,b) => a+b,0), actionPlanning: values.slice(4).reduce((a,b) => a+b,0), minutes,
    observations: [
      `${run.opened.length} of 3 research credits used. First source: ${firstSource?.title || 'none'}.`,
      run.opened.includes('voices') ? 'You opened the interviews with affected people.' : 'You did not open the interviews with affected people.',
      `${run.first.decision === run.update.decision ? 'You kept' : 'You changed'} your first choice. Your revised choice ${run.update.decision === key.decision ? 'fit' : 'did not fit'} the new evidence in this case.`,
      `Confidence: ${content.confidenceLabels[Number(run.first.confidence)]} initially; ${content.confidenceLabels[Number(run.update.confidence)]} after the update. Confidence is not scored.`,
      `Your simulated plan uses ${minutes} of 120 minutes${minutes > 120 ? ` (${minutes-120} minutes over budget)` : ` (${120-minutes} minutes remaining)`}. This records a plan, not real-world follow-through.`
    ] };
}
export function downloadRun(run, result = scoreRun(run)) {
  return { scoringVersion: SCORING_VERSION, simulation: { pre: { ...Object.fromEntries(['caseId','attemptId','stage','revision','opened','first','framing','update','plan','personal','completed'].filter(key=>run[key]!==undefined).map(key=>[key,run[key]])), caseName: resolveCase(run.caseId).name, profile: Object.fromEntries(Object.entries(result.profile).map(([name, value]) => [name, { score: value.score, max: value.max }])) } } };
}
