export const SCORING_VERSION = 'student-v1';
export function matchCase(answers) {
  const counts = new Map();
  for (const answer of answers) if (answer) counts.set(answer,(counts.get(answer)||0)+1);
  return [...counts].find(([key,count]) => count >= 2 && ['builder','creative','research','founder','helper'].includes(key))?.[0] || 'exploring';
}
export function plannedMinutes(plan = {}) {
  return ({slot:75,reminder:20,dropin:110}[plan.pilot]||0)+({personal:15,teammate:15,group:0}[plan.owner]||0)+(plan.review?15:0);
}
export function freshRun(caseId, attemptId = crypto.randomUUID()) {
  return { caseId,attemptId,stage:1,revision:SCORING_VERSION,opened:[],first:{},framing:{},update:{},plan:{},personal:'' };
}
export function resolveCase(content,id) { const key=id||'student';return Object.hasOwn(content.studentCases,key)?content.studentCases[key]:Object.hasOwn(content.legacy,key)?content.legacy[key]:undefined; }
export function downloadRun(run, selected, result) {
  const fields = ['caseId','attemptId','stage','revision','opened','first','framing','update','plan','personal','completed'];
  return { scoringVersion: SCORING_VERSION, simulation: { pre: { ...Object.fromEntries(fields.filter(key => run[key] !== undefined).map(key => [key,run[key]])), caseName:selected.name, profile:Object.fromEntries(Object.entries(result.profile).map(([name,value]) => [name,{score:value.score,max:value.max}])) } } };
}
export class SaveQueue {
  constructor({ account, revision, send, status = () => {}, saved = () => {}, delay = 180 }) {
    Object.assign(this,{account,revision,send,status,saved,delay});this.pending=null;this.retrySnapshot=null;this.running=null;this.timer=null;this.paused=false;this.blocked=false;this.error=null;this.destroyed=false;
  }
  enqueue(run, {retake=false,begin=false} = {}) {
    this.pending={run:JSON.parse(JSON.stringify(run)),retake,begin};clearTimeout(this.timer);
    if (!this.paused && !this.blocked) {this.status('saving');this.timer=setTimeout(() => this.flush(),this.delay);}
  }
  async flush({keepalive=false,retry=false} = {}) {
    clearTimeout(this.timer);
    if (this.running) {await this.running;return (this.pending||this.retrySnapshot)&&!this.paused&&!this.blocked?this.flush({keepalive,retry}):!this.pending&&!this.retrySnapshot;}
    if (!this.pending&&!this.retrySnapshot) return true;
    if (this.blocked || this.paused&&!retry) return false;
    this.paused=false;const snapshot=this.retrySnapshot||this.pending;if(!this.retrySnapshot)this.pending=null;this.status('saving');
    this.running=(async () => {
      try {
        const data=await this.send({account:this.account,revision:this.revision,journey:{pre:snapshot.run},...(snapshot.retake?{retake:true}:{})},{keepalive});
        if (data.user?.id!==this.account || !Number.isSafeInteger(data.revision)) throw Object.assign(new Error('The account changed. Sign in again.'),{status:403});
        this.revision=data.revision;this.retrySnapshot=null;this.error=null;if(!this.destroyed){this.saved(data,snapshot);if(!this.pending)this.status('saved');}
      } catch(error) {
        this.retrySnapshot=snapshot;this.error=error;this.paused=true;this.blocked=[401,403,409].includes(error.status);if(!this.destroyed)this.status(this.blocked?'conflict':'error',error);
      }
    })();
    await this.running;this.running=null;
    if(this.pending&&!this.paused&&!this.blocked)return this.flush({keepalive});
    return !this.pending&&!this.retrySnapshot;
  }
  destroy(){clearTimeout(this.timer);this.blocked=true;this.destroyed=true;}
}
