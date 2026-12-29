(function() {
  var admin=window.SthirAdmin, escape=admin.escapeHtml;
  var byId=function(id){return document.getElementById(id);};
  var offset=0, total=0, rows=[], generation=0, detailGeneration=0;
  var filters={search:'',status:'all'};
  function note(message,error){byId('page-note').textContent=message;byId('page-note').className='admin-note admin-note--'+(error?'error':'info');byId('page-note').hidden=!message;}
  function clear(){generation++;detailGeneration++;rows=[];byId('analytics-content').hidden=true;byId('response-detail').hidden=true;byId('response-detail').innerHTML='';['lab-responses','lab-stats','lab-scores','lab-cases'].forEach(function(id){byId(id).innerHTML='';});}
  function failure(error){byId('refresh-page').disabled=false;if(error.status===401||error.status===403){clear();byId('session-email').textContent='Admin sign-in required';note('Please sign in with an admin account from Admin Home.',true);}else note(error.message||'Unable to load analytics. Please retry.',true);}
  function metric(label,value){return '<div class="admin-stat-card"><span class="admin-stat-label">'+escape(label)+'</span><div class="admin-stat-value">'+escape(value==null?'—':value)+'</div></div>';}
  function render(data){
    var s=data.summary;total=data.total;rows=data.attempts;
    byId('lab-stats').innerHTML=metric('Participants',s.participants)+metric('Completed attempts',s.completedAttempts)+metric('In-progress attempts',s.inProgress)+metric('Participant completion',s.completionRate==null?'—':s.completionRate+'%');
    byId('lab-scores').innerHTML=[{name:'Choice quality',average:s.choiceQuality,max:11},{name:'Action planning',average:s.actionPlanning,max:6}].concat(s.dimensions).map(function(d){return '<article><h3>'+escape(d.name)+'</h3><span>'+escape(d.average==null?'No completed attempts':d.average+' / '+d.max)+'</span>'+(d.average==null?'':'<progress aria-label="'+escape(d.name)+' average" value="'+escape(d.average)+'" max="'+escape(d.max)+'"></progress>')+'</article>';}).join('');
    byId('lab-cases').innerHTML=s.cases.length?s.cases.map(function(c){return '<article><h3>'+escape(c.name)+'</h3><p>'+escape(c.completed)+' completed · '+escape(c.attempts)+' attempts</p></article>';}).join(''):'<p>No saved attempts yet.</p>';
    byId('lab-responses').innerHTML=rows.length?rows.map(function(row,index){return '<tr><td>'+escape(row.email||row.participantId)+'</td><td>'+escape(row.caseName)+'</td><td>'+escape(row.status==='completed'?'Completed':'Step '+row.stage+' of 5')+'</td><td>'+escape(row.choiceQuality??'—')+'</td><td>'+escape(row.actionPlanning??'—')+'</td><td>'+escape(admin.formatDateTime(row.completedAt||row.updatedAt))+'</td><td><button type="button" class="btn" data-response="'+index+'">View response</button></td></tr>';}).join(''):'<tr><td colspan="7">No saved responses match these filters.</td></tr>';
    byId('page-range').textContent=total?Math.min(offset+1,total)+'–'+Math.min(offset+50,total)+' of '+total+' attempts':'0 attempts';
    byId('previous-page').disabled=offset===0;byId('next-page').disabled=offset+50>=total;
    byId('analytics-content').hidden=false;
  }
  async function load(){
    clear();var current=generation;byId('refresh-page').disabled=true;note('Loading analytics…');
    try{
      var context=await admin.ensureAdmin();if(current!==generation)return;
      byId('session-email').textContent=context.me.email||context.session.user.email;
      var query=new URLSearchParams({offset:String(offset),status:filters.status,search:filters.search});
      var data=await admin.labApi('/analytics?'+query);if(current!==generation)return;
      render(data);note('');
    }catch(error){if(current===generation)failure(error);}finally{if(current===generation)byId('refresh-page').disabled=false;}
  }
  async function showResponse(row){
    var current=++detailGeneration,loadGeneration=generation,panel=byId('response-detail');panel.hidden=true;panel.innerHTML='';note('Loading response…');
    try{
      var data=await admin.labApi('/responses/'+encodeURIComponent(row.participantId)+'/'+encodeURIComponent(row.attemptId));
      if(current!==detailGeneration||loadGeneration!==generation)return;
      panel.innerHTML='<div class="admin-panel-head"><div><p class="section-kicker">'+escape(data.email||data.participantId)+'</p><h2 id="response-title" tabindex="-1">'+escape(data.caseName)+'</h2></div><button type="button" class="btn" id="close-response">Close response</button></div><p>'+escape(data.brief)+'</p><p>'+escape(data.status==='completed'?'Completed '+admin.formatDateTime(data.completedAt):'In progress · step '+data.stage+' of 5')+' · Rubric '+escape(data.rubricVersion)+'</p>'+(data.result?'<p>Choice quality: '+escape(data.result.choiceQuality)+' / 11 · Action planning: '+escape(data.result.actionPlanning)+' / 6</p>':'')+data.sections.map(function(section){return '<section class="lab-response-section"><h3>'+escape(section.title)+'</h3><dl>'+section.answers.map(function(answer){return '<dt>'+escape(answer.label)+'</dt><dd>'+escape(answer.answer)+'</dd>';}).join('')+'</dl></section>';}).join('');
      panel.hidden=false;byId('response-title').focus({preventScroll:true});panel.scrollIntoView({block:'start',behavior:'instant'});note('');
      byId('close-response').onclick=function(){detailGeneration++;panel.hidden=true;panel.innerHTML='';var index=rows.indexOf(row);document.querySelector('[data-response="'+index+'"]').focus();};
    }catch(error){if(current===detailGeneration&&loadGeneration===generation)failure(error);}
  }
  byId('lab-responses').addEventListener('click',function(event){var button=event.target.closest('[data-response]');if(button&&rows[Number(button.dataset.response)])showResponse(rows[Number(button.dataset.response)]);});
  byId('lab-filters').addEventListener('submit',function(event){event.preventDefault();offset=0;filters={search:byId('search-input').value.trim(),status:byId('status-filter').value};load();});
  byId('previous-page').onclick=function(){offset=Math.max(0,offset-50);load();};
  byId('next-page').onclick=function(){offset+=50;load();};
  byId('refresh-page').onclick=load;
  byId('sign-out').onclick=async function(){clear();try{await admin.signOut({redirectTo:'../'});}catch(error){failure(error);}};
  admin.onAuthStateChange(function(session){if(!session){clear();byId('session-email').textContent='Not signed in';note('Sign in from Admin Home to view Lab analytics.');byId('refresh-page').disabled=false;}else load();}).catch(failure);
})();
