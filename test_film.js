// Offline drawing and interaction tests. No real browser, timers, audio or network.
'use strict';
const assert=require('node:assert/strict');
const createFilm=require('./film.js');
const noop=()=>{},gradient=()=>({addColorStop:noop});
const calls=[],segments=[],figures=[];
function surface(width,height){
  let origin;
  const ctx=new Proxy({
    globalAlpha:1,
    transform:(dx,dy,a,b,x,y)=>segments.push({dx,dy,x,y}),
    translate:(x,y)=>{origin=[x,y]},
    // The projected shadow anchors the traveller to the stair.
    ellipse:(x,y,rx,ry,angle)=>{if(angle===-.45)figures.push(origin)},
    createRadialGradient:gradient,createLinearGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
    drawImage:(image,...args)=>{
      assert(args.every(Number.isFinite));calls.push([image,...args]);
      if(args.length===8&&args[4]===0&&segments.length)segments.at(-1).s=args[0]/2;
    }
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
const advance=(plain[0][1]-sample(4.1,0)[0][1]+atlas.width)%atlas.width;
assert(Math.abs(advance/2-17.3)<1e-5);
const wrapped=sample(5,1),planet=wrapped.findIndex(c=>c[0]!==atlas);
assert(planet>0&&planet<wrapped.length-1);
assert.equal(wrapped.filter(c=>c[0]!==atlas).length,1);
assert(sample(6,0).every(c=>c[0]===atlas));
// Reconstruct the material path from the actual canvas transforms. A second
// independent loop, even with the same phase, would break one of these joins.
function assertReel(q,side,portrait,pose){
  calls.length=segments.length=figures.length=0;
  film.paint(ctx,{position:(portrait?11:5)-side*(1-q)+pose,orbit:q,portrait,pose,side});
  const front=segments.findIndex(s=>s.dx<0);
  let path=segments;
  if(q){
    const bend=segments.findIndex((s,j)=>j>0&&s.x<segments[j-1].x);
    assert(bend>0&&front>bend);
    path=[...segments.slice(0,bend),...segments.slice(front),...segments.slice(bend,front)];
    assert(path.slice(bend,bend+segments.length-front).every(s=>s.dx<0));
    assert.equal(figures.length>0,portrait);
    if(q===1){
      assert(path[0].y-path.at(-1).y>130);
      const centers=path.filter((s,i)=>i&&((s.x<195)!==(path[i-1].x<195)));
      assert.equal(centers.length,3);
      assert(centers[0].y>centers[1].y+38&&centers[1].y>centers[2].y+38);
    }
  }else assert.equal(front,-1);
  assert(path[0].x<=1&&path.at(-1).x>=383);
  for(let j=1;j<path.length;j++){
    const a=path[j-1],b=path[j],ds=(b.s-a.s+atlas.width/2)%(atlas.width/2);
    assert(ds>0&&ds<14);
    assert(Math.abs(a.x+ds*a.dx-b.x)<1e-5);
    assert(Math.abs(a.y+ds*a.dy-b.y)<1e-5);
  }
}
for(const side of [1,-1])for(let i=0;i<=32;i++){
  assertReel(i/32,side,false,0);
  assertReel(i/32,side,true,0);
}
const walk=[];
for(let i=0;i<=32;i++){
  assertReel(1,1,true,i/32);
  assert.equal(figures.length,1);
  const [x,y]=figures[0];
  if(i)assert(x>walk[i-1][0]&&y<walk[i-1][1]);
  walk.push([x,y]);
}
for(let i=32;i>=0;i--){
  assertReel(1,-1,true,i/32);
  assert.deepEqual(figures[0],walk[i]);
}
for(const [pose,expected] of [['terrace',walk[0]],['summit',walk.at(-1)]]){
  figures.length=segments.length=0;
  film.plate(ctx,11,undefined,pose);
  assert.deepEqual(figures,[expected]);
  assert(segments.some(s=>s.dx<0));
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
const pages=[{}, {globe:500}, {}, {}, {portrait:'terrace'}, {portrait:'summit'}].map(dataset=>({dataset,style:style(),prepend:noop,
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
  const mountedAtlas=calls[0][0];
  reel.seek(4,true);tick(900);assert.equal(pos(),4);
  figures.length=0;reel.seek(4.55,false);assert.equal(pos(),4.55);
  assert(figures.length>0&&calls.every(c=>c[0]===mountedAtlas));
  reel.seek(4,true);tick(900);assert.equal(pos(),4);
  assert.deepEqual(figures.at(-1),walk[0]);
  figures.length=0;reel.seek(5,true);tick(340);assert.equal(pos(),4.5);
  assert.deepEqual(figures.at(-1),walk[16]);
  tick(380);assert.equal(pos(),5);
  assert.deepEqual(figures.at(-1),walk.at(-1));
  assert(calls.every(c=>c[0]===mountedAtlas));
  reel.seek(4.5,false);
  reel.seek(5,true,undefined,.0035);
  tick(120);assert(pos()>4.75&&pos()<5);
  const mid=reel.position();
  const midPoint=figures.at(-1);
  reel.seek(mid,false);assert.deepEqual(figures.at(-1),midPoint);
  reel.seek(4,true,undefined,-.0035);tick(740);
  assert.deepEqual(figures.at(-1),walk[0]);
  assert.equal(notes,after);
  reel.seek(2,false);
  reel.seek(-.08,false);assert.equal(pos(),-.08);
  reel.seek(5.08,false);assert.equal(pos(),5.08);
  reel.seek(2,false);
  reel.seek(0,true);tick(90);
  const caught=reel.position();
  assert(caught>0&&caught<2);
  reel.seek(caught,false);assert.equal(pos(),caught);
  reel.seek(.72,false);
  reel.seek(0,true,undefined,-.0035);
  tick(280);assert.equal(pos(),0);
  reel.seek(2,false);
  document.hidden=true;listeners.visibilitychange.forEach(cb=>cb());
  assert.equal(button['aria-pressed'],'false');assert(!raf);
  document.hidden=false;reduce.matches=true;
  reel.seek(1.6,false);assert.equal(pos(),2);
  reel.seek(1,true);assert.equal(pos(),1);assert(!raf);
  assert.equal(notes,after);
  figures.length=0;reel.seek(5,true);
  assert.equal(pos(),5);assert(!raf);assert.deepEqual(figures,[walk.at(-1)]);
}
run().catch(e=>{console.error(e);process.exitCode=1});
