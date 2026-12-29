import {content,resolveCase,scoreRun} from './model.mjs';

export function attemptRows(rows) {
  return rows.flatMap(row => {
    const seen=new Set();
    return [row.journey?.pre,...(row.attempts||[])].filter(run=>{
      if(!run||seen.has(run.attemptId))return false;
      seen.add(run.attemptId);return true;
    }).map(run=>({participantId:row.participant_id,email:row.email,attemptId:run.attemptId,
      caseId:run.caseId,caseName:resolveCase(run.caseId)?.name||run.caseId,
      status:run.completed?'completed':'in-progress',stage:run.stage,
      completedAt:run.completed||null,updatedAt:row.updated_at,
      result:run.completed?scoreRun(run):null}));
  }).sort((a,b)=>Date.parse(b.completedAt||b.updatedAt)-Date.parse(a.completedAt||a.updatedAt)||a.attemptId.localeCompare(b.attemptId));
}

export function summarize(attempts) {
  const done=attempts.filter(row=>row.status==='completed');
  const participants=new Set(attempts.map(row=>row.participantId)).size;
  const completedParticipants=new Set(done.map(row=>row.participantId)).size;
  const average=values=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100:null;
  return {participants,completedParticipants,completedAttempts:done.length,
    inProgress:attempts.length-done.length,
    completionRate:participants?Math.round(completedParticipants/participants*100):null,
    choiceQuality:average(done.map(row=>row.result.choiceQuality)),
    actionPlanning:average(done.map(row=>row.result.actionPlanning)),
    dimensions:content.labDimensions.map(d=>({name:d.name,max:d.max,average:average(done.map(row=>row.result.profile[d.name].score))})),
    cases:[...new Set(attempts.map(row=>row.caseId))].map(id=>({id,name:resolveCase(id)?.name||id,
      attempts:attempts.filter(row=>row.caseId===id).length,completed:done.filter(row=>row.caseId===id).length}))};
}

export function responseDetail(run) {
  const selected=resolveCase(run.caseId), unanswered='Not answered';
  const choice=(list,key)=>key===undefined?unanswered:list?.[Number(key)]??unanswered;
  const field=(label,answer)=>({label,answer});
  return {attemptId:run.attemptId,caseName:selected.name,brief:selected.brief,
    status:run.completed?'completed':'in-progress',stage:run.stage,completedAt:run.completed||null,
    rubricVersion:run.revision,result:run.completed?scoreRun(run):null,
    sections:[
      {title:'1. First choice',answers:[field('Decision',choice(selected.choices,run.first?.decision)),field('Confidence',choice(content.confidenceLabels,run.first?.confidence))]},
      {title:'2. Evidence opened',answers:run.opened.length?run.opened.map((id,index)=>field('Source '+(index+1),selected.evidence.find(source=>source.id===id)?.title||id)):[field('Sources','None opened')]},
      {title:'3. Framing the situation',answers:[...selected.facts.map(([text],index)=>field(text,run.framing?.['fact'+index]||unanswered)),field('Next effect',choice(selected.chain.middle,run.framing?.middle)),field('Consequence',choice(selected.chain.end,run.framing?.end))]},
      {title:'4. Reconsidering the choice',answers:[field('Revised decision',choice(selected.choices,run.update?.decision)),field('Reason',choice(selected.reasons,run.update?.reason)),field('Reconsideration trigger',choice(selected.recheck,run.update?.recheck)),field('Confidence',choice(content.confidenceLabels,run.update?.confidence))]},
      {title:'5. Plan and reflection',answers:[...Object.entries(selected.planOptions).map(([key,value])=>field(value.label||key,value.options.find(([id])=>id===run.plan?.[key])?.[1]||unanswered)),field('Personal next step',run.plan?.personal||run.personal||'Not provided')]}
    ]};
}
