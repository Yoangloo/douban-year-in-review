// Offline drawing and interaction tests. No real browser, timers, audio or network.
'use strict';
const assert=require('node:assert/strict');
const createFilm=require('./film.js');
const noop=()=>{},gradient=()=>({addColorStop:noop});
const calls=[],segments=[];
function surface(width,height){
  const ctx=new Proxy({
    globalAlpha:1,
    transform:(dx,dy,a,b,x,y)=>segments.push({dx,x,y}),
    createRadialGradient:gradient,createLinearGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
    drawImage:(image,...args)=>{assert(args.every(Number.isFinite));calls.push([image,...args])}
  },{get:(obj,key)=>obj[key]??noop});
  return {width,height,clientHeight:406,getContext:()=>ctx,setAttribute:noop};
}
const film=createFilm(surface),ctx=surface(390,680).getContext();
film.frames();
function sample(position,orbit){
  calls.length=0;
  film.paint(ctx,{position,orbit});
  return calls.slice();
}
const plain=sample(4,0),atlas=plain[0][0];
assert(plain.length>1&&plain.every(c=>c[0]===atlas));
assert.notEqual(sample(4.4,0)[0][1],plain[0][1]);
assert.deepEqual(sample(4,0),plain);
const wrapped=sample(5,1),planet=wrapped.findIndex(c=>c[0]!==atlas);
assert(planet>0&&planet<wrapped.length-1);
assert.equal(wrapped.filter(c=>c[0]!==atlas).length,1);
assert(sample(6,0).every(c=>c[0]===atlas));
// The two tails form a continuous line across the page, even mid-drag.
for(const side of [1,-1])for(let i=0;i<=32;i++){
  const q=i/32;
  calls.length=segments.length=0;
  film.paint(ctx,{position:5-side*(1-q),orbit:q,side});
  const turn=segments.findIndex(s=>s.dx<0);
  const tail=turn<0?segments:segments.slice(0,turn);
  assert(tail[0].x<=1&&tail.at(-1).x>=378);
  for(let j=1;j<tail.length;j++)assert(Math.abs(tail[j].x-tail[j-1].x)<13);
}

// Feed the real playhead a deterministic clock, including a cancelled swipe.
let now=0,raf,opened=0,notes=0;
const reduce={matches:false,addEventListener:noop},listeners={};
const style=()=>({setProperty:noop});
const button={setAttribute(k,v){this[k]=v}};
const track={style:style(),querySelectorAll:()=>[]};
const footer={offsetTop:800,insertBefore:noop};
global.performance={now:()=>now};
global.requestAnimationFrame=cb=>{raf=cb;return 1};
global.cancelAnimationFrame=()=>{raf=null};
global.matchMedia=()=>reduce;
global.setTimeout=noop;
global.document={
  hidden:false,createElement:()=>({...surface(390,406),style:style()}),
  addEventListener:(event,cb)=>(listeners[event]??=[]).push(cb),querySelector:()=>null
};
global.window={
  requestIdleCallback:noop,addEventListener:noop,
  AudioContext:class {
    constructor(){opened++;this.currentTime=0;this.state='running'}
    resume(){return Promise.resolve()}
    createOscillator(){return {connect:noop,frequency:{},start(){notes++},stop:noop}}
    createGain(){return {connect:noop,gain:{setValueAtTime:noop,exponentialRampToValueAtTime:noop,
      cancelScheduledValues:noop,setTargetAtTime:noop}}}
  }
};
const phone={clientWidth:390,clientHeight:844,ownerDocument:document,append:noop,insertBefore:noop,
  querySelector:q=>q==='#sound'?button:footer};
const pages=[{}, {globe:500}, {}].map(dataset=>({dataset,style:style(),prepend:noop,
  querySelector:()=>({offsetTop:56,offsetHeight:670})}));
const reel=film.mount(phone,track,pages);
const tick=ms=>{now+=ms;const run=raf;raf=null;calls.length=0;run(now)};
const pos=()=>-parseFloat(track.style.transform.split(',')[1])/100+0;
async function run(){
  assert.equal(opened,0);
  assert.equal(button['aria-pressed'],'false');
  await button.onclick();
  assert.equal(opened,1);assert(notes>0);
  const before=notes;
  reel.seek(.24,false);assert.equal(pos(),.24);
  reel.seek(1,true);
  tick(360);assert(pos()>.24&&pos()<1);
  tick(520);assert.equal(pos(),1);
  assert(notes>before);
  const after=notes;
  reel.seek(1.08,false);reel.seek(1,true);tick(920);
  assert.equal(notes,after);
  reel.seek(2,true);tick(900);assert.equal(pos(),2);
  reel.seek(-.08,false);assert.equal(pos(),-.08);
  reel.seek(2.08,false);assert.equal(pos(),2.08);
  reel.seek(0,true);tick(90);
  const caught=reel.position();
  assert(caught>0&&caught<2);
  reel.seek(caught,false);assert.equal(pos(),caught);
  reel.seek(.72,false);
  reel.seek(0,true,undefined,-.0035);
  tick(280);assert.equal(pos(),0);
  reel.seek(2,true);tick(900);assert.equal(pos(),2);
  document.hidden=true;listeners.visibilitychange.forEach(cb=>cb());
  assert.equal(button['aria-pressed'],'false');assert(!raf);
  document.hidden=false;reduce.matches=true;
  reel.seek(1.6,false);assert.equal(pos(),2);
  reel.seek(1,true);assert.equal(pos(),1);assert(!raf);
  assert.equal(notes,after);
}
run().catch(e=>{console.error(e);process.exitCode=1});
