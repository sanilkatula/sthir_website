(function() {
  if(document.getElementById('sthir-help-launcher')||!window.SthirRuntime)return;
  var runtime=window.SthirRuntime,root=runtime.getSiteRootUrl(),history=[],request=null,contactBusy=false;
  var icons={
    chat:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/><path d="M8 11h8M8 15h5"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18M8 15h2M14 15h2"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
    arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
    send:'<path d="m5 12 7-7 7 7M12 5v15"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    reset:'<path d="M3 10a9 9 0 1 1 2.5 8M3 4v6h6"/>',
    compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/>',
    lab:'<path d="M9 3h6M10 3v6l-6 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-9V3M8 15h8"/>'
  };
  function icon(name){return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';}
  var launcher=document.createElement('button');launcher.type='button';launcher.id='sthir-help-launcher';launcher.className='sthir-help-launcher';launcher.setAttribute('aria-haspopup','dialog');launcher.setAttribute('aria-controls','sthir-help-dialog');launcher.setAttribute('aria-label','Open Sthir help');launcher.innerHTML=icon('chat');
  var dialog=document.createElement('dialog');dialog.id='sthir-help-dialog';dialog.className='sthir-help-dialog';dialog.setAttribute('aria-labelledby','sthir-help-title');
  dialog.innerHTML=`
    <header class="sthir-help-header">
      <div class="sthir-help-identity"><span class="sthir-help-brand"><img data-help-mark alt="" width="26" height="32"></span><div><h2 id="sthir-help-title">Sthir</h2><p>YOUR AI GUIDE</p></div></div>
      <div class="sthir-help-header-tools"><button type="button" data-help-clear aria-label="Start a new chat" title="Start a new chat">${icon('reset')}</button><button type="button" data-help-close aria-label="Close help" title="Close help">${icon('close')}</button></div>
    </header>
    <section data-help-chat class="sthir-help-chat">
      <div class="sthir-help-scroll">
        <div class="sthir-help-welcome"><p class="sthir-help-eyebrow">A little clarity, right here.</p><h3>How can we help?</h3><p>Find your next step, explore Sthir, or get in touch with our team.</p></div>
        <div class="sthir-help-actions">
          <a data-help-book href="https://cal.com/sthireducation/" target="_blank" rel="noopener noreferrer"><span class="sthir-help-action-icon">${icon('calendar')}</span><span><strong>Book a call</strong><small>Find a time to talk</small></span><span class="sthir-help-sr"> (opens booking calendar in a new tab)</span></a>
          <button type="button" data-help-contact><span class="sthir-help-action-icon">${icon('mail')}</span><span><strong>Contact us</strong><small>Talk to our team</small></span></button>
        </div>
        <div class="sthir-help-prompts"><p>NOT SURE WHERE TO START?</p><button type="button" data-help-prompt="Help me choose where to start with Sthir.">${icon('compass')}<span>Find the right pathway for me</span>${icon('arrow')}</button><button type="button" data-help-prompt="How do I begin the Discernment Lab and save my progress?">${icon('lab')}<span>Get started with the Lab</span>${icon('arrow')}</button></div>
        <div class="sthir-help-log" role="log" aria-label="Conversation with Sthir’s AI guide" aria-live="polite"></div>
        <p class="sthir-help-status" data-help-status role="status"></p>
      </div>
      <div class="sthir-help-composer"><form data-help-form><label for="sthir-help-question" class="sthir-help-sr">Your question</label><textarea id="sthir-help-question" rows="2" maxlength="1200" required placeholder="Ask us a question…"></textarea><button type="submit" aria-label="Send question" title="Send question">${icon('send')}</button></form><div class="sthir-help-chat-meta"><span>AI guidance. Always use your judgement.</span><details><summary>Privacy</summary><p>Chat is processed by Groq and isn’t saved by Sthir. Avoid sensitive details. AI replies may be inaccurate.</p></details></div></div>
    </section>
    <section data-help-contact-panel class="sthir-help-contact" hidden><button type="button" data-help-back>← Back to chat</button><p class="sthir-help-eyebrow">LET’S TALK</p><h3>A conversation starts here.</h3><p>Send a note to our team. We usually reply within 1–2 business days.</p><form data-help-contact-form><label for="sthir-help-name">Name</label><input id="sthir-help-name" name="name" autocomplete="name" maxlength="120" placeholder="Your name" required><label for="sthir-help-email">Email</label><input id="sthir-help-email" name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" required><label for="sthir-help-message">How can we help?</label><textarea id="sthir-help-message" name="message" rows="3" maxlength="3000" placeholder="Tell us a little about what you need" required></textarea><button type="submit">Send message ${icon('arrow')}</button></form><p data-help-contact-status role="status"></p><p class="sthir-help-contact-note">Only the details you submit here go to our team.</p><a href="mailto:shalu@sthir.education">shalu@sthir.education</a></section>
    <footer class="sthir-help-links"><a data-help-pathways>Pathways</a><span aria-hidden="true">·</span><a data-help-lab>Discernment Lab</a><span aria-hidden="true">·</span><a data-help-journal>Journal</a></footer>`;
  document.body.append(launcher,dialog);
  var find=function(selector){return dialog.querySelector(selector);};
  find('[data-help-mark]').src=root+'/images/sthir-mark.svg';
  find('[data-help-pathways]').href=root+'/pathways/';find('[data-help-lab]').href=root+'/discernment-lab/#assessment';find('[data-help-journal]').href=root+'/blog/';
  var chat=find('[data-help-chat]'),contact=find('[data-help-contact-panel]'),form=find('[data-help-form]'),input=find('#sthir-help-question'),status=find('[data-help-status]'),log=find('.sthir-help-log'),scrollArea=find('.sthir-help-scroll');
  function busy(value){log.setAttribute('aria-busy',String(value));form.querySelector('button').disabled=value;input.disabled=value;dialog.querySelectorAll('[data-help-prompt]').forEach(function(button){button.disabled=value;});}
  function cancel(){if(request){request.abort();request=null;}busy(false);status.textContent='';}
  function updateMessage(entry,text){
    var follow=scrollArea.scrollHeight-scrollArea.scrollTop-scrollArea.clientHeight<80;
    var body=entry.querySelector('span');body.replaceChildren();
    text.split(/(\*\*[^*]+\*\*)/g).forEach(function(part){if(part.startsWith('**')&&part.endsWith('**')){var emphasis=document.createElement('b');emphasis.textContent=part.slice(2,-2);body.append(emphasis);}else body.append(document.createTextNode(part));});
    if(follow)scrollArea.scrollTop=scrollArea.scrollHeight;
  }
  function message(role,text){dialog.classList.add('sthir-help-conversation');var entry=document.createElement('p');entry.className='sthir-help-message sthir-help-message--'+role;var label=document.createElement('strong');label.textContent=role==='user'?'You':'Sthir AI';entry.append(label,document.createElement('span'));log.append(entry);updateMessage(entry,text);scrollArea.scrollTop=scrollArea.scrollHeight;return entry;}
  async function readAnswer(response,signal,onDelta){
    if(!response.ok||!response.headers?.get('content-type')?.includes('text/event-stream')){
      var data=await response.json();
      if(!response.ok||!data||typeof data.content!=='string'||!data.content.trim())throw new Error(data&&data.error||'No answer came through. Please try again.');
      onDelta(data.content.slice(0,1600));return;
    }
    if(!response.body)throw new Error('No answer came through. Please try again.');
    var reader=response.body.getReader(),decoder=new TextDecoder(),buffer='',finished=false;
    var abort=function(){reader.cancel().catch(function(){});};signal.addEventListener('abort',abort,{once:true});
    try{
      while(!finished){
        if(signal.aborted)throw new DOMException('Aborted','AbortError');
        var chunk=await reader.read();buffer+=chunk.done?decoder.decode():decoder.decode(chunk.value,{stream:true});
        if(buffer.length>16000)throw new Error('The reply could not be read. Please try again.');
        var end;
        while((end=buffer.indexOf('\n'))!==-1){
          var line=buffer.slice(0,end).replace(/\r$/,'');buffer=buffer.slice(end+1);
          if(!line.startsWith('data:'))continue;
          var event=JSON.parse(line.slice(5));
          if(event.error)throw new Error('The reply was interrupted. Please try again, or contact us.');
          if(event.done===true){finished=true;break;}
          if(typeof event.delta==='string')onDelta(event.delta);
        }
        if(chunk.done)break;
      }
      if(!finished)throw new Error('The reply was interrupted. Please try again, or contact us.');
    }finally{signal.removeEventListener('abort',abort);await reader.cancel().catch(function(){});reader.releaseLock();}
  }
  launcher.addEventListener('click',function(){if(!dialog.open){dialog.showModal();if(!chat.hidden)input.focus();else find('#sthir-help-name').focus();}});
  find('[data-help-close]').onclick=function(){dialog.close();};
  dialog.addEventListener('close',function(){cancel();launcher.focus();});
  dialog.addEventListener('click',function(event){if(event.target===dialog){var bounds=dialog.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();}});
  find('[data-help-clear]').onclick=function(){cancel();history=[];log.replaceChildren();dialog.classList.remove('sthir-help-conversation');contact.hidden=true;chat.hidden=false;input.value='';input.focus();};
  find('[data-help-contact]').onclick=function(){cancel();chat.hidden=true;contact.hidden=false;find('#sthir-help-name').focus();};
  find('[data-help-back]').onclick=function(){contact.hidden=true;chat.hidden=false;input.focus();};
  dialog.querySelectorAll('[data-help-prompt]').forEach(function(button){button.onclick=function(){input.value=button.dataset.helpPrompt;form.requestSubmit();};});
  form.addEventListener('submit',async function(event){
    event.preventDefault();var text=input.value.trim();if(request||!text)return;
    var controller=new AbortController();request=controller;var timer=window.setTimeout(function(){controller.abort();},30000),pending=message('user',text),answer='',replyEntry=null;busy(true);status.textContent='Thinking…';
    try{
      var config=await runtime.getRuntimeConfig(),url=await runtime.getGroqFunctionUrl();
      if(!url)throw new Error('AI help is unavailable. You can still book a call or contact us.');
      if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
      var messages=history.slice(-8).concat({role:'user',content:text});
      while(messages.reduce(function(sum,item){return sum+item.content.length;},0)>8500&&messages.length>1)messages.shift();
      var response=await fetch(url,{method:'POST',signal:controller.signal,cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json',apikey:config.supabaseAnonKey,Authorization:'Bearer '+config.supabaseAnonKey},body:JSON.stringify({mode:'site-help',stream:true,messages:messages})});
      await readAnswer(response,controller.signal,function(delta){
        if(controller.signal.aborted||request!==controller)return;
        answer=(answer+delta).slice(0,1600);
        if(!replyEntry)replyEntry=message('assistant','');
        updateMessage(replyEntry,answer);status.textContent='Replying…';
      });
      if(controller.signal.aborted||request!==controller){pending.remove();replyEntry?.remove();return;}
      if(!answer.trim())throw new Error('No answer came through. Please try again.');
      history=messages.concat({role:'assistant',content:answer});input.value='';status.textContent='';
    }catch(error){
      if(request!==controller){pending.remove();replyEntry?.remove();}
      else{
        if(replyEntry&&answer.trim())replyEntry.querySelector('strong').textContent='Sthir AI · Reply interrupted';else{pending.remove();replyEntry?.remove();}
        status.textContent=error.name==='AbortError'?'That took too long. Please try again, or contact us.':error.message||'AI help could not connect. Please try again.';
      }
    }
    finally{window.clearTimeout(timer);if(!history.length&&!log.children.length)dialog.classList.remove('sthir-help-conversation');if(request===controller){request=null;busy(false);if(dialog.open&&!chat.hidden)input.focus();}}
  });
  var contactForm=find('[data-help-contact-form]'),contactStatus=find('[data-help-contact-status]');
  contactForm.addEventListener('submit',async function(event){
    event.preventDefault();if(contactBusy)return;
    var name=find('#sthir-help-name').value.trim(),email=find('#sthir-help-email').value.trim(),text=find('#sthir-help-message').value.trim();
    if(!name||!text||!contactForm.checkValidity()){contactStatus.textContent='Please enter your name, email and message.';return;}
    contactBusy=true;contactForm.querySelector('button').disabled=true;contactStatus.textContent='Sending…';
    try{
      var result=await runtime.apiFetch('/interests',{method:'POST',body:{name:name,email:email,interest_type:'general',source_page:'site-help',notes:text,metadata:{form_location:'site-help',page_path:window.location.pathname}}});
      if(!result||!result.interest||!result.interest.id)throw new Error('Submission not confirmed');
      contactForm.reset();contactStatus.textContent='Your message has been sent to Sthir. We usually reply within 1–2 business days.';
    }catch{contactStatus.textContent='We couldn’t confirm your message was sent. Your details are still here; please try again or email shalu@sthir.education.';}
    finally{contactBusy=false;contactForm.querySelector('button').disabled=false;}
  });
})();
