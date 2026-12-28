// Shared by the live transcript, recording timeline and session timer. Wall time
// during connection setup, explicit pauses and reconnection is not practice time.
export class ActiveClock {
  private accumulated=0
  private started:number|null=null
  constructor(private readonly now:()=>number=()=>performance.now()) {}
  get running(){return this.started!==null}
  get milliseconds(){return Math.max(0,Math.min(1200000,this.accumulated+(this.started===null?0:this.now()-this.started)))}
  get seconds(){return Math.floor(this.milliseconds/1000)}
  start(){if(this.started===null)this.started=this.now()}
  pause(){if(this.started!==null){this.accumulated=this.milliseconds;this.started=null}}
  reset(){this.started=null;this.accumulated=0}
}
