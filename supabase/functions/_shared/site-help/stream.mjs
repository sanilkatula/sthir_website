// Only forward visible answer deltas. Provider metadata and reasoning never
// cross this boundary. TextDecoder handles UTF-8 split across network chunks.
async function* answerDeltas(body) {
  const reader=body.getReader(),decoder=new TextDecoder();let buffer='',finished=false;
  try {
    while(true){
      const {value,done}=await reader.read();
      buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
      if(buffer.length>131072)throw new Error('Oversized stream event');
      let end;
      while((end=buffer.indexOf('\n'))!==-1){
        const line=buffer.slice(0,end).replace(/\r$/,'');buffer=buffer.slice(end+1);
        if(!line.startsWith('data:'))continue;
        const data=line.slice(5).trim();if(!data)continue;
        if(data==='[DONE]'){finished=true;return;}
        const event=JSON.parse(data);if(event.error)throw new Error('Provider stream failed');
        const delta=event.choices?.[0]?.delta?.content;
        if(typeof delta==='string'&&delta)yield delta;
      }
      if(done)break;
    }
    if(!finished)throw new Error('Incomplete stream');
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
}

export function publicAnswerStream(body,abort) {
  const encoder=new TextEncoder();let cancelled=false;
  return new ReadableStream({
    async start(controller){
      let answer='';
      const send=data=>{if(!cancelled)controller.enqueue(encoder.encode('data: '+JSON.stringify(data)+'\n\n'));};
      try{
        for await(const delta of answerDeltas(body)){
          if(cancelled)break;
          const next=delta.slice(0,1600-answer.length);answer+=next;
          if(next)send({delta:next});
          if(answer.length>=1600)break;
        }
        if(!cancelled){if(!answer.trim())throw new Error('Empty answer');send({done:true});}
      }catch{send({error:'The reply was interrupted. Please try again, or contact us.'});}
      finally{abort();if(!cancelled)controller.close();}
    },
    cancel(){cancelled=true;abort();}
  });
}
