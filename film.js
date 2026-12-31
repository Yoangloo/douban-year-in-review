/* The reel has one playhead for the whole book. This entire function is also
 * embedded by the in-browser exporter. No requests, libraries or remote fonts. */
function createFilm(surface) {
  'use strict';
  const create=surface||((w,h)=>{
    const el=document.createElement('canvas');
    el.width=w;el.height=h;return el;
  });
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,p)=>a+(b-a)*p;
  const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
  const TAU=Math.PI*2;
  const palette=[
    ['#dae9df','#9fc9bf','#f5debf','#236860'],
    ['#f6e6df','#efb9aa','#f2d3b5','#9a534d'],
    ['#e2edf4','#a9ccdb','#c2d9eb','#206275'],
    ['#e0ede3','#a3caba','#e4d9b9','#206d5c'],
    ['#ebe6f1','#c4b8dd','#f4c9ce','#725985'],
    ['#dceeed','#85c7be','#b1d2e1','#08766d'],
    ['#f4e5de','#e1af9f','#d1c2c9','#96524a'],
    ['#e1e8f1','#afc3dd','#cec9eb','#385d88'],
    ['#eceddf','#b8ceab','#f1c9b1','#536d45'],
    ['#f2e2e6','#dcaec0','#f3c7b9','#91495f'],
    ['#e8e2ed','#baaacb','#e4bcc7','#655076'],
    ['#f4e7db','#e4b59a','#c4d7c5','#8e523a'],
    ['#d8ebe5','#8cbbbc','#f1cdbc','#116760']
  ];
  function seed(n){
    let i=n>>>0;
    return ()=>((i=(Math.imul(i,1664525)+1013904223)>>>0)/4294967296);
  }
  function fill(ctx,color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function disc(ctx,x,y,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
  function gradient(ctx,y1,y2,colors){
    const g=ctx.createLinearGradient(0,y1,0,y2);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  }
  function path(ctx,points,color,weight){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(const p of points.slice(1))ctx.lineTo(...p);
    if(weight){ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke()}
    else{ctx.closePath();ctx.fillStyle=color;ctx.fill()}
  }
  let stock;
  function grain(ctx,w,h,amount){
    if(ctx.isSvg===true)return;
    if(!stock){
      stock=create(144,144);
      const c=stock.getContext('2d'),img=c.createImageData(144,144),rng=seed(24);
      for(let i=0;i<img.data.length;i+=4){
        const v=rng()>.5?252:21;
        img.data[i]=v;img.data[i+1]=v;img.data[i+2]=v;img.data[i+3]=Math.floor(rng()*255);
      }
      c.putImageData(img,0,0);
    }
    ctx.save();ctx.globalAlpha=amount;ctx.scale(.62,.62);
    fill(ctx,ctx.createPattern(stock,'repeat'),0,0,w/.62,h/.62);ctx.restore();
  }
  // A cool paper wash with a different set of engraved arcs on each leaf.
  function paper(ctx,i,w,h,print=false){
    const [base,tint,accent,ink]=palette[i%palette.length];
    ctx.save();ctx.scale(w/390,h/760);
    fill(ctx,base,0,0,390,760);
    const washLayer=print===true?create(130,254):null;
    const washCtx=washLayer?washLayer.getContext('2d'):ctx;
    if(washLayer){
      washCtx.scale(washLayer.width/390,washLayer.height/760);
      fill(washCtx,base,0,0,390,760);
    }
    function wash(x,y,r,c){
      const g=washCtx.createRadialGradient(x,y,1,x,y,r);
      g.addColorStop(0,c);g.addColorStop(1,c.slice(0,7)+'00');fill(washCtx,g,0,0,390,760);
    }
    wash(90,326,431,'#fffcf4ab');
    wash(407,34,266,tint+'c9');wash(60,778,270,accent+'b6');
    wash(333,720,291,tint+'b9');
    if(washLayer)ctx.drawImage(washLayer,0,0,390,760);
    ctx.save();
    ctx.translate(380+(i%3)*29,57+(i*47%95));
    ctx.rotate(-.75+i*.39);ctx.scale(1,.56+.08*(i%5));
    disc(ctx,0,0,85+(i%4)*9,tint+'48');
    for(let j=0;j<36;j++){
      ctx.beginPath();ctx.arc(j*.78,0,78+j*3.3,0,TAU);
      ctx.strokeStyle=ink+(j%7===0?'2b':'1d');ctx.lineWidth=.61;ctx.stroke();
    }
    ctx.restore();
    const dx=34*Math.sin(i*1.73);
    for(let n=0;n<27;n++){
      ctx.beginPath();ctx.moveTo(-15,610+dx+n*3.8);
      ctx.bezierCurveTo(63,573+dx+n*3.9,221,810-n*1.68,420,602-dx+n*3.95);
      ctx.strokeStyle=ink+'19';ctx.lineWidth=.58;ctx.stroke();
    }
    // A continuous grain field would dominate the size of a 16,000px PNG.
    if(print===true){
      const rng=seed(697+i);
      ctx.fillStyle=ink+'1a';
      for(let j=0;j<2700;j++)ctx.fillRect(390*rng(),760*rng(),.55,.65);
    }else if(ctx.isSvg!==true)grain(ctx,390,760,.049);
    ctx.restore();
  }

  // Small original landscapes for the leader, demo and records without art.
  // They are decoration on the stock, never thumbnails of a named film.
  const inks=[
    ['#347d91','#ecd4a1','#e87347','#669b9c','#397289','#14455a','#0e3040'],
    ['#b76558','#ffd69d','#ffebc3','#c08d72','#984841','#5b363e','#342d3b'],
    ['#32496e','#dc9f99','#ffdcac','#77798c','#4e5470','#333655','#182039'],
    ['#599ea1','#f2e5bc','#d85d40','#91ada1','#5e8c87','#235d65','#133c45'],
    ['#254262','#82b2c5','#f6dfb9','#658e99','#416785','#294866','#102d43'],
    ['#c9784b','#f4c58f','#fff5d7','#bd7954','#985749','#613440','#3a2636']
  ];
  function landscape(c,k,w,h){
    c.save();c.beginPath();c.rect(0,0,w,h);c.clip();c.scale(w/360,h/200);
    const rng=seed(65+12*k),[sky,light,sun,far,mid,deep,dark]=inks[k%inks.length];
    const sx=k===0?253:80+~~(rng()*187),sy=k===0?55:46+~~(rng()*45);
    fill(c,gradient(c,0,128,[sky,light]),0,0,360,200);
    c.save();c.translate(sx,sy);c.scale(1,w*200/(h*360));
    disc(c,0,0,k===0?32:16+rng()*19,sun);c.restore();
    for(let i=0;i<28;i++)fill(c,light+'63',rng()*350,20+rng()*80,4+rng()*67,.3+rng()*.95);
    const ridge=(y,amp,color,near)=>{
      const pts=[[0,200]];
      let z=rng()*8;
      for(let x=-1;x<367;x+=3){
        z=.84*z+(rng()-.5)*5;
        const high=near?Math.pow(Math.abs((x-204)/200),2):.4+.34*Math.cos(x*.034+k)+.26*Math.cos(x*.075+k);
        pts.push([x,y-amp*high+z]);
      }
      pts.push([366,202]);path(c,pts,color);
    };
    ridge(117,54,far,false);ridge(130,53,mid,true);
    fill(c,gradient(c,124,201,[far,deep]),0,124,360,78);
    for(let j=0;j<140;j++){
      const y=rng()*77;
      fill(c,j%2===0?light+'4d':sun+'70',j%2===0?rng()*348:sx+(rng()-.5)*(18+y*.88),124+y,1+rng()*13,.35+rng());
    }
    ridge(163,55,deep,true);
    if(k%3===0){
      const x=71;
      path(c,[[x-8,133],[x-3,76],[x+4,76],[x+10,133]],light);
      path(c,[[x+2,77],[x+4,76],[x+10,133],[x+5,133]],mid);
      fill(c,dark,x-6,72,13,8);fill(c,'#fff5c8',x-4,73,9,5);
      path(c,[[x-8,72],[x,65],[x+9,72]],dark);
      fill(c,dark,x,58,1,10);
      for(let j=0;j<3;j++)fill(c,deep,x-1,86+j*14,2.5,5);
      for(let i=0;i<3;i++){
        fill(c,dark,39+i*34,116+i*4,23,20);
        path(c,[[37+i*34,116+i*4],[51+i*34,107+i*4],[65+i*34,116+i*4]],dark);
        fill(c,light,45+i*34,120+i*4,4,4);
      }
    }else if(k%3===1){
      for(let j=0;j<27;j++){
        const x=rng()*358,y=70+rng()*62;
        fill(c,deep,x,y,rng()*19+7,140-y);
        for(let a=0;a<5;a++)if(rng()>.25)fill(c,light,x+3,y+3+a*6,3,2);
      }
    }
    path(c,[[0,122],[47,124],[98,133],[128,145],[142,150],[96,154],[46,166],[8,172],[0,183]],dark);
    if(k%2===0){
      fill(c,dark,207,124,.9,26);
      path(c,[[205,126],[205,146],[194,146]],'#fff0c9');
      path(c,[[209,131],[217,146],[209,146]],light);
      path(c,[[192,148],[221,148],[217,152],[199,152]],dark);
    }
    ridge(221,59,dark,true);
    for(let j=0;j<7;j++){
      const x=122+rng()*72,y=29+rng()*39,v=1+rng()*3;
      path(c,[[x-v,y-1],[x,y+.38*v],[x+v,y-1.55]],dark,1.1);
    }
    grain(c,360,200,.115);c.restore();
  }

  // 1024 × 512 land mask, run-length encoded by scanline, 1 = land.
  // Natural Earth 1:110m physical land, public domain, no political boundaries.
  // https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/
  const earth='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gQGXf39/f1yEP4p/f0aXf39/f16BPo1/f0GBAph/f39/fxyKf39Gm39/f39/G4p/f0eaf39/f38bi39/Rpt/f39/fxqMf39Gln9/f39/Hox/f0eVf39/f38ejX9/RpZ/f39/fx+Kf39GmX9/f39/I4N/f02Wf39/f39/f3Caf39/f39/f2ubf39/f39/f2ucf39/f39/f2uaf39/f39/f2yZf39/BYJ/f39/Z5l/f38Fhn9/f39jmH9/fwaGf39/f2SXf39/BoV/f39/ZZR/f39/f39/c5N/f39/f39/dZJ/f39/f39/dZIZgQOBf39/f39/f1aUFol/f39/f39/VZMUin9/f39/f39WlRSBA4F/f39/f39/W5F/f39/f39/dYwBhX9/f39/f392iwGGf39/f39/f3eRf39/f39/f3eRf39/f39/f3iSf39/f39/f3aVf39/f39/f3aQf39/f39/f3qIAYR/f39/f39/f4F/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/RYF/f39/f39/fwWFf39/f39/f36If39/f39/f3uJf39/f39/f3mGBoF/f39/f39/eYV/f39/f39/fwGGf39/fzWBf39/SoZ/f39Zg1mCf39/R4h/f0mMfwKHGIU6g39/f0SMf39FkFeBJYsQjC2Qf39/QYl/f0eTVoMijwyTD6p/f38+in9/Q5tNgQSFB4EGgQyBBLEMxH9/fySJf39DoguBMv+4f39/Iod/fz6rBokr/7p/f38jhn9/O8Uf/8N/f38diH9/G4EZyxz/yH9/fxOBBol/fxiGE88Z/9x/f32FBI9/fxOMB9YX/99/f3mHA5B/fxKPBNYW/+p/f3CIApF/SYEZhx7xDP/1f39viQGSf0aIB4cDkRTvEP/6f39rnH9AkASdBP4P//1/f2mefxyBG/++Cf//lH9/T5EBk38RhQSFB4gD/8QH//+Zf3yBS5QCkn8P/+QI//+ef3aLBYE9lAORfw7/5An//55/eJA8kwSSfwv/////jn9zgwWOE4EvhAqTfwj/////kH91jRqEBoEvmH8F/////5F/MoQKgTaPDJgOgQaBDaR+/////5V/N4IIjAyBHrsFjAemf/////+UfzyDBocEgQaGHvZ//////5B/H8QEgRvxfwT/////in8gzxrrfwX/////jH8MgQnxBOl/BP////+Mfwv/6n8C/////45/DP/nfv////+Tfw//33n/////n38L/915/////6Rsghn/0wiBev////+obI4K/9Z/Av////+rbP/wd/////+za//yTIEj/////7lchgr/7UmLGv/////EVIsL/+BQkRb/////xVWLC//eT5MU/////8dVihD/2U2VFf////+8Y4ce/80tgRqXFYcK/////6N/Ff/KK4UVmSf/////on8W/9ITkxCbLf////+gfxT/2RCRD5co/////6l4jwj/4g+NFIgn/////7N///+CRv/////Dff//hyWPB//////IfwL//4YW/////+x+//+MC//////0ev//jwT//////XX/////////lnH/////////nTuBLv////////+eIIEFhAeONP////////+dCYELpTn/////////1jv/////////8g7/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////jw==';
  let earthMap;
  function landMask(){
    if(earthMap)return earthMap;
    let n=0;
    const map=new Uint8Array(1024*512);
    for(const c of atob(earth)){
      const v=c.charCodeAt(0),end=n+(v&127);
      if(v&128)map.fill(1,n,end);n=end;
    }
    if(n!==map.length)throw Error('不完整的地球底图。');
    return (earthMap=map);
  }
  function projector(){
    const map=landMask();
    const size=384,planet=create(size,size),g=planet.getContext('2d');
    const bitmap=g.createImageData(size,size),pixels=bitmap.data;
    const total=size*size,lon=new Uint16Array(total),lat=new Uint32Array(total);
    const palette=new Uint8ClampedArray(total*6),grid=new Uint8Array(total);
    const noise=seed(130);
    // Inverse orthographic projection. Only the longitude changes as the world turns.
    const tilt=.318,c=Math.cos(tilt),s=Math.sin(tilt);
    for(let i=0;i<total;i++){
      const u=i%size,v=Math.floor(i/size),x=(u+.5)*2/size-1,y=1-(v+.5)*2/size;
      const depth=1-x*x-y*y;if(depth<0)continue;
      const z=Math.sqrt(depth);
      const l=Math.atan2(x,z*c-y*s)/TAU+.5;
      const b=.5-Math.asin(y*c+z*s)/Math.PI;
      lon[i]=Math.floor(l*1024);
      lat[i]=clamp(Math.floor(b*512),0,511)*1024;
      grid[i]=Math.abs(b*12-Math.round(b*12))<.011?1:0;
      const sun=clamp(z*.6+y*.54-x*.62),edge=Math.pow(1-z,2.7);
      const dots=((u+(v%10>4?2:0))%5<=1&&v%5<=1)?-12:0;
      const tex=(noise()-.5)*19+dots+edge*48;
      const sea=[14+sun*44+tex,63+sun*102+tex,79+sun*92+tex];
      const land=[59+sun*166+tex,114+sun*119+tex,105+sun*86+tex];
      for(let j=0;j<3;j++){
        palette[6*i+j]=sea[j];palette[6*i+j+3]=land[j];
      }
      pixels[4*i+3]=clamp(depth*size*.28)*255;
    }
    let last=-1;
    return angle=>{
      const shift=Math.round(angle*1024/TAU)&1023;
      if(shift===last)return planet;
      last=shift;
      for(let i=0;i<total;i++){
        const p=4*i;
        if(!pixels[p+3])continue;
        const x=(lon[i]+shift)&1023;
        const v=map[lat[i]+x];
        const f=i*6+v*3;
        const coast=v&&!map[lat[i]+((x+2)&1023)]?-22:0;
        const line=grid[i]||(((x*24+12)&1023)<24)?(v?9:24):0;
        pixels[p]=palette[f]+coast+line;
        pixels[p+1]=palette[f+1]+coast+line;
        pixels[p+2]=palette[f+2]+coast+line;
      }
      g.putImageData(bitmap,0,0);
      return planet;
    };
  }
  let globe;
  function note(ctx,x,y,s,a,duet,color){
    ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.scale(s,s);
    ctx.fillStyle=color;
    function stem(dx,dy){
      ctx.beginPath();ctx.ellipse(dx-2.2,dy,3.15,2.14,-.48,0,TAU);ctx.fill();
      ctx.fillRect(dx-.75,dy-10,1.5,10);
    }
    stem(0,0);
    if(duet){
      stem(8,-2);
      path(ctx,[[-.75,-10],[8.75,-12],[8.75,-9.1],[-.75,-7]],color);
    }else{
      ctx.beginPath();ctx.moveTo(-.73,-10);ctx.quadraticCurveTo(6,-7,3,-3);
      ctx.quadraticCurveTo(4,-6,0,-6.6);ctx.fill();
    }
    ctx.restore();
  }
  function vectorGlobe(c,turn){
    const map=landMask(),shift=Math.round(turn*1024/TAU)&1023;
    const sea=c.createRadialGradient(-30,-34,6,0,0,100);
    sea.addColorStop(0,'#3e9ca0');sea.addColorStop(.62,'#1e6676');sea.addColorStop(1,'#113c4b');
    disc(c,0,0,99.6,sea);
    const tilt=.318,ct=Math.cos(tilt),st=Math.sin(tilt),rows=76,cols=108;
    let shadeD='',litD='';
    for(let v=0;v<rows;v++){
      const yn=1-(v+.5)*2/rows,py=-yn*99;
      let s0=null,l0=null,px=0;
      for(let u=0;u<=cols;u++){
        let land=0,lit=0;
        if(u<cols){
          const xn=(u+.5)*2/cols-1,depth=1-xn*xn-yn*yn;
          px=xn*99;
          if(depth>0){
            const z=Math.sqrt(depth);
            const lon=Math.floor((Math.atan2(xn,z*ct-yn*st)/TAU+.5)*1024);
            const lat=clamp(Math.floor((.5-Math.asin(yn*ct+z*st)/Math.PI)*512),0,511)*1024;
            land=map[lat+((lon+shift)&1023)];
            lit=land&&(z*.6+yn*.54-xn*.62)>.38;
          }
        }
        if(land&&s0===null)s0=px;
        else if(!land&&s0!==null){shadeD+='M'+s0.toFixed(1)+' '+py.toFixed(1)+'H'+px.toFixed(1);s0=null}
        if(lit&&l0===null)l0=px;
        else if(!lit&&l0!==null){litD+='M'+l0.toFixed(1)+' '+py.toFixed(1)+'H'+px.toFixed(1);l0=null}
      }
    }
    if(shadeD)c.rawPath(shadeD,'#55968a',2.9);
    if(litD)c.rawPath(litD,'#93c8ab',2.55);
    for(const r of [36,68]){
      c.beginPath();c.ellipse(0,0,99,r,0,0,TAU);
      c.strokeStyle='#dff7ef24';c.lineWidth=.65;c.stroke();
    }
  }
  function world(ctx,cx,cy,r,turn,time,strength){
    if(r<1)return;
    ctx.save();
    ctx.translate(cx,cy);ctx.scale(r/100,r/100);
    const pool=ctx.createRadialGradient(0,0,1,0,0,116);
    pool.addColorStop(0,'#16464b57');pool.addColorStop(1,'#24575a00');
    ctx.save();ctx.translate(4,106);ctx.scale(1.1,.12);
    fill(ctx,pool,-116,-116,232,232);ctx.restore();
    ctx.save();ctx.rotate(-.22);
    if(ctx.isSvg===true)vectorGlobe(ctx,turn);
    else{if(!globe)globe=projector();ctx.drawImage(globe(turn),-100,-100,200,200)}
    ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,99.35,0,TAU);
    ctx.strokeStyle='#f5ffe392';ctx.stroke();ctx.restore();
    // Keep the music clear of both turns.
    ctx.globalAlpha*=strength;
    for(let j=0;j<3;j++){
      ctx.beginPath();ctx.ellipse(0,0,123+12*j,109+6*j,-.42,3.3,5.73);
      ctx.lineWidth=.72;ctx.strokeStyle='#32777752';ctx.stroke();
    }
    const a=time*.83;
    note(ctx,-129,-80+5*Math.sin(a),1.62,.23+.09*Math.cos(a),true,'#b9553d');
    note(ctx,124,-44+4*Math.sin(a+1),1.16,.31,true,'#245868');
    note(ctx,133,92+6*Math.cos(a),1.88,-.09+.13*Math.sin(a),false,'#b9553d');
    note(ctx,-131,67+5*Math.cos(a+2),1.16,-.3,false,'#255361');
    ctx.restore();
  }

  const pitch=84,stockHeight=56;
  let atlas,period;
  function frames(images=[]){
    const assets=images.filter(im=>im&&im.width&&im.height);
    const count=assets.length>=4?Math.min(assets.length,24):12;
    period=pitch*count;
    atlas=create(period*2,stockHeight*2);
    const c=atlas.getContext('2d');
    c.scale(2,2);
    for(let i=0;i<count;i++){
      c.save();c.translate(i*pitch,0);
      fill(c,'#18242b',0,0,pitch,stockHeight);
      const img=assets.length>=4?assets[i]:i%3===0?assets[i/3]:null;
      c.save();
      c.translate(2,8);c.beginPath();
      if(c.roundRect)c.roundRect(0,0,80,40,1.4);else c.rect(0,0,80,40);
      c.clip();
      if(img){
        const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
        const z=Math.max(80/iw,40/ih);
        c.drawImage(img,(80-iw*z)*.5,(40-ih*z)*.37,iw*z,ih*z);
        fill(c,'#e6ae7621',0,0,80,40);
      }else landscape(c,i,80,40);
      c.restore();
      fill(c,gradient(c,0,56,['#f5debd36','#22312c00','#12232b11','#12232b00','#0f1616cc']),0,0,84,56);
      for(const y of [2,50.4]){
        for(let ix=0;ix<9;ix++){
          c.save();c.beginPath();
          if(c.roundRect)c.roundRect(2.3+ix*pitch/9,y,4.75,3.55,.82);
          else c.rect(2.3+ix*pitch/9,y,4.75,3.55);
          c.clip();c.clearRect(0,0,pitch,stockHeight);c.restore();
        }
      }
      c.restore();
    }
  }

  function vectorStrip(c,points,phase,bleed){
    const pts=bleed?points:points.filter((p,i)=>
      (p[0]>=-18&&p[0]<=408)||(points[i-1]&&points[i-1][0]>=-18&&points[i-1][0]<=408)||
      (points[i+1]&&points[i+1][0]>=-18&&points[i+1][0]<=408));
    if(pts.length<2)return;
    const band=(topK,botK,sub)=>{
      const poly=[];
      for(const [x,y,h] of sub)poly.push([x,y+h*topK]);
      for(let i=sub.length-1;i>=0;i--)poly.push([sub[i][0],sub[i][1]+sub[i][2]*botK]);
      return poly;
    };
    path(c,band(-.5,.5,pts),'#18242b');
    let run=[],curFrame=null;
    const flushFrame=()=>{
      if(run.length>=2&&curFrame!==null){
        const [,light,sun,,,deep]=inks[((curFrame%inks.length)+inks.length)%inks.length];
        path(c,band(-.357,.05,run),light);
        path(c,band(.03,.357,run),deep);
        const mid=run[run.length>>1],a=run[0],b=run[run.length-1];
        const fx=Math.abs((b[0]-a[0])/((b[3]-a[3])||1));
        if(fx>.24)disc(c,mid[0],mid[1]-mid[2]*.13,mid[2]*.085*Math.min(1,fx),sun);
      }
      run=[];
    };
    let holes='';
    const holeStep=pitch/9;
    for(let i=0;i<pts.length;i++){
      const p=pts[i],u=phase+p[3],fIdx=Math.floor(u/pitch),inF=((u%pitch)+pitch)%pitch;
      if(inF>=2.4&&inF<=pitch-2.4){
        if(curFrame!==fIdx){flushFrame();curFrame=fIdx}
        run.push(p);
      }else{flushFrame();curFrame=null}
      if(i>0){
        const p0=pts[i-1],u0=phase+p0[3],ds=u-u0;
        if(Math.abs(ds)>1e-4){
          const kMin=Math.ceil(Math.min(u0,u)/holeStep),kMax=Math.floor(Math.max(u0,u)/holeStep);
          const fx=Math.min(1.1,Math.abs((p[0]-p0[0])/ds));
          if(fx>.07){
            for(let k=kMin;k<=kMax;k++){
              const t=(k*holeStep-u0)/ds,hx=mix(p0[0],p[0],t),hy=mix(p0[1],p[1],t),hh=mix(p0[2],p[2],t);
              const hw=2.3*fx,hr=hh*.032;
              for(const dir of [-1,1]){
                const cy=hy+dir*hh*.432;
                holes+='M'+(hx-hw).toFixed(1)+' '+(cy-hr).toFixed(1)+'h'+(hw*2).toFixed(1)+'v'+(hr*2).toFixed(1)+'h'+(-hw*2).toFixed(1)+'Z';
              }
            }
          }
        }
      }
    }
    flushFrame();
    if(holes)c.rawPath(holes,c.holeColor||'#edf1eb');
  }
  // Project one continuous length of stock. s is distance along the emulsion,
  // independent of projected width, so pictures foreshorten at the two bends.
  function strip(ctx,points,phase,bleed=false){
    if(ctx.isSvg===true){vectorStrip(ctx,points,phase,bleed);return}
    for(let i=1;i<points.length;i++){
      const [x,y,h,s]=points[i-1],[x1,y1,h1,s1]=points[i];
      const dx=x1-x,dy=y1-y,ds=s1-s;
      if(Math.abs(dx)<1e-6||(!bleed&&((x< -2&&x1< -2)||(x>392&&x1>392))))continue;
      const a=((phase+s)%period+period)%period;
      const k=ds+Math.min(1,ds*.55/Math.abs(dx));
      ctx.save();
      ctx.transform(dx/ds,dy/ds,0,(h+h1)/112,x,y);
      const f=Math.min(k,period-a);
      if(f>.001)ctx.drawImage(atlas,a*2,0,f*2,112,0,-28,f,56);
      if(k>f+.001)ctx.drawImage(atlas,0,0,(k-f)*2,112,f,-28,k-f,56);
      ctx.restore();
    }
  }

  // One projection for the floating architecture, stairs and the traveller.
  function terraceScene(c,cx,cy,r,time,pose){
    const p=clamp(pose);
    c.save();c.translate(cx,cy);c.scale(r/100,r/100);
    const shade=(a,b)=>'rgb('+a.map((n,i)=>Math.round(mix(n,b[i],p))).join(',')+')';
    const chalk='#fff3d5',apricot=shade([238,157,117],[232,168,140]);
    const light=shade([162,210,197],[162,205,198]),jade=shade([82,158,159],[87,146,164]);
    const blue=shade([43,100,119],[63,89,126]),ink='#1d3447';
    const lagoon=gradient(c,-42,46,[jade,shade([54,122,141],[64,113,149])]);
    const deep=gradient(c,-38,44,[blue,shade([31,64,92],[50,66,111])]);
    const roof=[chalk,light,jade],pool=[light,lagoon,deep];
    const rose=[chalk,gradient(c,-45,1,[apricot,'#e98267']),'#b85e5f'];
    const iso=(u,v,z)=>[(u-v)*.87,(u+v)*.425+4-z];
    function face(points,color){path(c,points.map(a=>iso(...a)),color)}
    function block(x,y,w,d,z,h,colors){
      const u=x+w,v=y+d,f=z-h;
      face([[x,v,z],[u,v,z],[u,v,f],[x,v,f]],colors[1]);
      face([[u,y,z],[u,v,z],[u,v,f],[u,y,f]],colors[2]);
      face([[x,y,z],[u,y,z],[u,v,z],[x,v,z]],colors[0]);
    }
    function sparkle(x,y,h){
      path(c,[[x,y-h],[x+h*.18,y-h*.19],[x+h*.78,y],[x+h*.18,y+h*.19],
              [x,y+h],[x-h*.18,y+h*.19],[x-h*.78,y],[x-h*.18,y-h*.19]],'#fff9d5');
    }
    const shadow=c.createRadialGradient(0,0,0,0,0,97);
    shadow.addColorStop(0,'#16496747');shadow.addColorStop(1,'#16496700');
    c.save();c.translate(0,104);c.scale(1,.11);fill(c,shadow,-99,-99,198,198);c.restore();
    // A disc crossing the same light source cuts the sunset into a crescent.
    const sx=69+21*p,sy=-44-9*p;
    const haze=c.createRadialGradient(sx,sy,0,sx,sy,65);
    haze.addColorStop(0,'#ffdb91bf');haze.addColorStop(1,'#fbe1b300');
    fill(c,haze,sx-65,sy-65,130,130);
    c.save();
    c.beginPath();c.arc(sx,sy,27,0,TAU);c.clip();
    c.beginPath();c.rect(sx-29,sy-29,58,58);
    c.arc(sx+58-46*p,sy-9,24,0,TAU,true);
    c.fillStyle=gradient(c,sy-27,sy+27,[shade([255,207,140],[255,248,197]),shade([236,99,82],[244,168,85])]);
    c.fill('evenodd');c.restore();
    for(const [x,y] of [[-45,-59],[101,-8],[-10,-40],[3,-72]])sparkle(x,y,4+1.2*Math.cos(x+time*1.1));
    function arch(x,y,w,d,z,b,s,colors){
      const at=(i,h,k=0)=>iso(x-k,y+i,h);
      const m=w/2,rad=m-s,h=z-rad-s;
      const hole=[[w-s,b]];
      for(let i=0;i<=24;i++){
        const a=i*Math.PI/24;
        hole.push([m+rad*Math.cos(a),h+rad*Math.sin(a)]);
      }
      hole.push([s,b]);
      const front=[[0,b],[0,z],[w,z],[w,b],...hole];
      const reveal=hole.map(([i,h])=>at(i,h,d));
      path(c,front.map(([i,h])=>at(i,h,d)),colors[2]);
      path(c,[at(w,z),at(w,b),at(w,b,d),at(w,z,d)],colors[2]);
      path(c,[...hole.map(([i,h])=>at(i,h)),...reveal.reverse()],colors[2]);
      path(c,front.map(([i,h])=>at(i,h)),colors[1]);
      path(c,[at(0,z),at(w,z),at(w,z,d),at(0,z,d)],colors[0]);
    }
    arch(22,-61,43,44,20,-46,8,[chalk,deep,lagoon]);
    block(-22,-61,44,43,23,6,roof);
    block(-63,18,84,40,1,21,pool);
    block(-63,18,84,40,1,6,roof);
    face([[-50,18,1],[-50,58,1],[-44,58,1],[-30,30,1]],'#d99a6a43');
    arch(-52,18,40,11,45,1,7,rose);
    const treads=8,depth=36/treads,rise=22/treads;
    const flank=[];
    for(let i=0;i<treads;i++){
      const v=18-depth*i,z=1+rise*(i+1);
      flank.push([14,v,z],[14,v-depth,z]);
    }
    face([...flank,[14,-18,-27],[14,18,-27]],lagoon);
    for(let i=treads-1;i>=0;i--){
      const v=18-depth*i,z=1+rise*(i+1);
      face([[-14,v,z],[14,v,z],[14,v,z-rise-.15],[-14,v,z-rise-.15]],light);
      face([[-14,v,z],[14,v,z],[14,v-depth-.06,z],[-14,v-depth-.06,z]],chalk);
    }
    // Derive height from the tread underfoot so a reversed drag retraces every step.
    const v=mix(26,-32,p),stair=clamp((18-v)/depth+.5,0,treads);
    const z=1+rise*(Math.floor(stair)+ease(stair%1));
    const [x,y]=iso(0,v,z);
    const stride=Math.sin(p*Math.PI*8);
    c.save();c.translate(x,y);
    c.fillStyle='#28577551';c.beginPath();c.ellipse(-6,3,12,3.5,-.45,0,TAU);c.fill();
    c.translate(0,-1.1*stride**2);
    c.lineCap='round';
    for(const d of [-1,1]){
      const gait=d*stride;
      path(c,[[d*2.5,-10],[d*2.5+gait*3.6,-1.1*d-1-2.6*Math.max(0,gait)]],ink,2.4);
    }
    const wind=Math.sin(time*1.95)*2;
    path(c,[[-2,-35],[-14,-31+wind*.4],[-25,-36+wind],[-33,-32+wind],[-24,-32+wind],[-13,-27],[-2,-31]],'#e85849');
    path(c,[[-14,-31+wind*.4],[-25,-36+wind],[-24,-32+wind],[-13,-27]],'#f58962');
    path(c,[[-5,-33],[4,-34],[10,-11],[2,-5],[-14,-11]],'#253853');
    path(c,[[-5,-33],[4,-34],[2,-5],[-14,-11]],'#345d79');
    path(c,[[-5,-33],[4,-34],[-9,-9]],'#498094');
    disc(c,.6,-42,7.8,ink);
    path(c,[[-7,-35],[6,-35],[5,-32],[-6,-30]],'#fc8962');
    c.restore();c.restore();
  }

  // Index the stock once, from the left edge to the right. At full extension
  // the turn has a pitch, so its ends have different heights and never meet.
  function course(q,b,r,cx,space,slide,portrait,leader){
    const rx=Math.min(150,r*(portrait?1.43:1.53));
    const rise=portrait ? .914 : .72;
    const tilt=portrait ? .13 : .234;
    const bend=portrait ? .11 : .095;
    const south=portrait ? .195 : .04;
    const endSlope=2*bend-rise/Math.PI-tilt*rx/r;
    const flatHeight=clamp(b*.666,23,56);
    function flat(x){
      const w=x/390;
      return [x,-b*(.49+.093*Math.sin(w*5.85+slide)+.065*Math.cos(w*3.22-slide*.89)),
              flatHeight*(1+.072*Math.cos(x/105+slide)),(x-195)*56/flatHeight];
    }
    if(!q){
      const knots=Array.from({length:81},(_,i)=>flat(i*5-5));
      return {knots,first:0,last:knots.length-1};
    }
    function knot(t){
      const a=clamp(t,-Math.PI,Math.PI),e=t-a,z=Math.cos(a);
      const turn=-rx*Math.sin(a);
      const x=cx+rx*e+q*turn;
      const [,y,height]=flat(x);
      const lift=r*(south-rise*a/Math.PI+(portrait ? .255 : .064)*z+bend*Math.sin(2*a)
                   +endSlope*Math.tanh(e*1.45)/1.45)-tilt*turn;
      const width=r*(.325+.081*z+.097*Math.tanh(e*e))*(portrait ? .63 : 1);
      const u=e*rx+cx-195;
      const distance=mix(u*56/flatHeight,rx*(e+a)*1.35,q);
      return [x,mix(y,-space*.5+lift,q),mix(height,width,q),distance];
    }
    const cut=Math.PI/2,knots=[];
    const wing=leader?580:412;
    function span(from,to,n){
      for(let i=0;i<n;i++)knots.push(knot(mix(from,to,i/n)));
    }
    span(-Math.PI-wing/rx,-Math.PI,Math.ceil(wing/5));
    span(-Math.PI,-cut,52);
    const first=knots.length;
    span(-cut,cut,112);
    const last=knots.length;
    span(cut,Math.PI,52);
    span(Math.PI,Math.PI+412/rx,83);
    knots.push(knot(Math.PI+412/rx));
    return {knots,first,last};
  }

  // Local coordinates run from x = 0 to 390 and end at y = 0 (foot of the page).
  function paint(ctx,{position=0,orbit=0,elapsed=0,offset=0,band=75,space=258,side=1,leader=false,portrait=false,pose=0}={}){
    if(ctx.isSvg!==true&&!atlas)frames();
    const q=clamp(orbit),b=clamp(band,36,96);
    const r=clamp(space*.381,1,108),fall=1-q;
    const cx=195+side*184*fall*fall;
    const cy=mix(-b*.5,-space*.5,q);
    const phase=-(position*173+offset);
    const {knots,first,last}=course(q,b,r,cx,space,position*2.21,portrait,leader);
    // Split only for occlusion at the two tangent points. Both joins reuse
    // the exact same knot, frame offset and perforation spacing.
    strip(ctx,knots.slice(0,first+1),phase,leader);
    strip(ctx,knots.slice(last),phase,leader);
    if(q>.015){
      if(portrait)terraceScene(ctx,cx,cy,r*q,elapsed,pose);
      else world(ctx,cx,cy,r*q,1.53+.092*elapsed-side*1.78*fall,elapsed,ease(q*2-1));
    }
    strip(ctx,knots.slice(first,last+1),phase,leader);
  }


  // A quiet 84 bpm music-box phrase. The audio context is only opened by a tap.
  function score(button){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio){button.hidden=true;return ()=>{}}
    const chords=[
      [50,57,62,66,69,76],[49,57,61,64,69,73],
      [47,54,59,62,66,73],[43,50,57,59,62,69],
      [42,49,57,61,66,69],[43,50,55,59,62,71],
      [45,52,57,62,64,69],[45,52,57,61,64,71]
    ];
    const melody=[4,5,3,4,2,4,3,5,3,4,5,3,2,4,3,4];
    let audio,out,timer,on=false,at=0,beat=0;
    function bell(midi,when,volume,hold){
      const hz=440*Math.pow(2,(midi-69)/12);
      for(const [ratio,gain,decay] of [[1,volume,hold],[2.006,volume*.21,hold*.46],[3.98,volume*.038,.28]]){
        const osc=audio.createOscillator(),amp=audio.createGain();
        osc.frequency.value=hz*ratio;
        amp.gain.setValueAtTime(.00001,when);
        amp.gain.exponentialRampToValueAtTime(gain,when+.025);
        amp.gain.exponentialRampToValueAtTime(.00001,when+decay);
        osc.connect(amp);amp.connect(out);
        osc.start(when);osc.stop(when+decay+.04);
      }
    }
    function schedule(){
      if(!on)return;
      if(at<audio.currentTime-.08)at=audio.currentTime+.05;
      while(at<audio.currentTime+.9){
        const bar=Math.floor(beat/8)%8,k=beat%8,notes=chords[bar];
        if(k===0)bell(notes[0],at,.14,4.4);
        if(k%2===0)bell(notes[[2,1,3,1][k/2]],at,.053,2.65);
        if(k===0||k===3)bell(notes[melody[bar*2+Number(k===3)]],at+.018,.096,3.75);
        if(k===6&&bar%2===1)bell(notes[2]+12,at,.06,2.6);
        at+=30/84;beat++;
      }
      timer=setTimeout(schedule,400);
    }
    function status(value){
      on=value;
      button.setAttribute('aria-pressed',String(value));
      button.setAttribute('aria-label',value?'关闭配乐':'开启配乐');
    }
    function stop(){
      status(false);clearTimeout(timer);
      if(!audio)return;
      const old=audio,t=old.currentTime;
      out.gain.cancelScheduledValues(t);out.gain.setTargetAtTime(.00001,t,.035);
      audio=null;setTimeout(()=>old.close().catch(()=>{}),210);
    }
    status(false);
    button.onclick=async()=>{
      if(on){stop();return}
      try{
        const next=audio=new Audio();
        out=audio.createGain();out.connect(audio.destination);
        out.gain.value=.38;status(true);
        await next.resume();
        if(!on||audio!==next)return;
        at=audio.currentTime+.025;beat=0;schedule();
      }catch{stop();button.hidden=true}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&on)stop()});
    window.addEventListener('pagehide',stop);
    return ()=>{
      if(!on||!audio||audio.state!=='running')return;
      const chord=chords[Math.floor(Math.max(0,beat-2)/8)%8];
      [1,2,3,4,5].forEach((j,i)=>bell(chord[j]+12,audio.currentTime+.14+i*.118,.074,2.5));
    };
  }

  function intro(canvas){
    const c=canvas.getContext('2d');
    c.save();c.scale(canvas.width/420,canvas.height/222);
    paper(c,0,420,222);
    c.save();c.translate(205,212);c.scale(.61,.61);
    paint(c,{position:3.6,orbit:1,space:284,band:63,leader:true});
    c.restore();
    c.restore();
  }

  // The same sheet margins in both PNG builders. UI controls stay off the print.
  const portraitStart=500;
  function plate(c,i,globeStart,portrait){
    paper(c,i,390,680,true);
    c.save();c.translate(0,678);
    const top=portrait?portraitStart:globeStart;
    paint(c,{position:i,orbit:top?1:0,space:678-(top||0)*.9,band:64,
             portrait:!!portrait,pose:portrait==='summit'?1:0});
    c.restore();
  }

  function mount(phone,track,slides){
    const matte=document.createElement('div');
    matte.className='matte';matte.setAttribute('aria-hidden','true');
    phone.append(matte);
    const canvas=document.createElement('canvas');
    canvas.className='reel';canvas.setAttribute('aria-hidden','true');
    phone.insertBefore(canvas,track.nextSibling);
    const footer=phone.querySelector('footer');
    footer.insertBefore(phone.querySelector('.progress'),phone.querySelector('#next'));
    const ctx=canvas.getContext('2d');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const geo=slides.findIndex(s=>s.dataset.globe);
    const terrace=slides.findIndex(s=>s.dataset.portrait==='terrace');
    const summit=slides.findIndex(s=>s.dataset.portrait==='summit');
    const finale=summit<0?terrace:summit;
    const globeStart=geo>=0?Number(slides[geo].dataset.globe):0;
    const play=score(phone.querySelector('#sound'));
    const paperNodes=slides.map((slide,i)=>{
      const bg=create(546,1064);
      bg.className='stock';bg.setAttribute('aria-hidden','true');
      slide.style.background=palette[i%palette.length][0];
      slide.style.setProperty('--pigment',palette[i%palette.length][3]);
      slide.prepend(bg);return bg;
    });
    const done=new Set();
    function develop(i){
      if(i<0||i>=slides.length||done.has(i))return;
      const p=paperNodes[i];
      paper(p.getContext('2d'),i,p.width,p.height);
      done.add(i);
    }
    let band=74,height=300,unit=1,bodyHeight=0,portrait=false;
    const curl=()=>bodyHeight*(1-(portrait?portraitStart:globeStart)/680);
    let position=0,orbit=0,side=1,dest=0,landed=0,flight=null;
    let offset=0,lastTime=0;
    const edges=palette.map(([hex])=>hex.slice(1).match(/../g).map(n=>parseInt(n,16)));
    let started=performance.now(),raf=0,prev=-1,hiddenAt=0;
    function size(){
      const w=canvas.clientWidth||phone.clientWidth,h=phone.clientHeight;
      if(!h||!w)return;
      unit=390/w;
      const dpr=Math.min(2.5,window.devicePixelRatio||1);
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(canvas.clientHeight*dpr);
      height=canvas.clientHeight*unit;
      const body=slides[0].querySelector('.canvas'),foot=footer.offsetTop;
      const normalBottom=body.offsetTop+body.offsetHeight;
      band=(foot-normalBottom)*unit;
      bodyHeight=body.offsetHeight;
      ctx.setTransform(canvas.width/390,0,0,canvas.height/height,0,canvas.height);
      prev=-1;
    }
    function draw(t){
      const secs=reduce.matches?0:Math.max(0,(t-started)/1000);
      if(!reduce.matches)offset+=Math.max(0,secs-lastTime)*(9+12*orbit);
      lastTime=secs;
      ctx.clearRect(0,-height,390,height);
      const pose=summit<0?0:clamp(position-summit+1);
      paint(ctx,{position,orbit,side,elapsed:secs,offset:reduce.matches?0:offset,
                 band,space:band+curl()*unit,portrait,pose});
      prev=t;
    }
    function transport(){
      track.style.transform='translate3d(0,'+(-position*100)+'%,0)';
      const maxSlide=Math.max(0,slides.length-1);
      if(phone.style){
        const edgeIdx=clamp(Math.round(position),0,maxSlide);
        const edgeBg=position<0&&slides[0]?.classList?.contains('dark')
          ?'#090e14':palette[edgeIdx%palette.length][0];
        phone.style.background=edgeBg;
        if(phone.ownerDocument?.body?.style)phone.ownerDocument.body.style.background=edgeBg;
      }
      // Fade moving text just before it reaches the fixed controls and film.
      const left=Math.floor(position),fraction=position-left;
      const level=position<0||position>maxSlide?0:ease(17*Math.min(fraction,1-fraction));
      matte.style.opacity=level.toFixed(3);
      if(level){
        const start=edges[clamp(left,0,maxSlide)%edges.length];
        const next=edges[clamp(left+1,0,maxSlide)%edges.length];
        const rgb=start.map((n,i)=>Math.round(mix(n,next[i],fraction)));
        matte.style.color='rgb('+rgb.join(',')+')';
        matte.style.setProperty('--curl',Math.round(curl()*orbit)+'px');
      }
      develop(Math.floor(position));develop(Math.ceil(position));
    }
    function frame(t){
      raf=0;
      if(document.hidden)return;
      if(flight){
        const {time,start,from,end,length,power,fling,done}=flight;
        const age=Math.max(0,t-time),v=clamp(age/length);
        const u=portrait&&from===1&&end===1&&!fling?ease(v):1-Math.pow(1-v,power);
        position=mix(start,dest,u);
        orbit=mix(from,end,ease(end>from?clamp((age-length*.24)/(length*.97)):clamp(v*1.9)));
        if(v===1){
          position=dest;
          if(Math.abs(orbit-end)<.001){
            orbit=end;flight=null;
            if(done)done();
          }
        }
        transport();
        draw(t);
      }else if(!reduce.matches&&!phone.ownerDocument.querySelector('dialog[open]')&&t-prev>=(orbit?32:40))draw(t);
      if(flight||!reduce.matches)wake();
    }
    function wake(){
      if(!raf&&!document.hidden&&!reduce.matches)raf=requestAnimationFrame(frame);
    }
    function seek(to,smooth,done,velocity=0){
      if(reduce.matches&&!Number.isInteger(to))return;
      const now=performance.now();
      dest=to;
      const whole=Number.isInteger(to);
      // Keep the reel wrapped while moving between the terrace and summit.
      const target=terrace<0?-1:clamp(to,terrace,finale===slides.length-1?Infinity:finale);
      const distance=geo<0?Infinity:Math.abs(to-geo);
      const person=target>=0&&Math.abs(to-target)<distance;
      if(person!==portrait&&orbit&&!smooth)orbit=0;
      portrait=person;
      const center=portrait?target:geo;
      const span=clamp(curl()/phone.clientHeight,.1,.38);
      const end=center<0?0:ease(1-Math.abs(to-center)/(to>center ? .49 : span));
      const enter=whole&&end===1&&landed!==to;
      if(whole)landed=to;
      if(enter&&!portrait)play();
      if(center>=0&&to!==center)side=to>center?-1:1;
      if(reduce.matches||(!smooth&&!enter)){
        flight=null;position=to;orbit=end;transport();draw(now);wake();return;
      }
      if(!smooth&&whole)position=to;
      const dist=Math.abs(position-to);
      const toward=Math.max(0,Math.sign(to-position)*(velocity||0));
      const length=enter&&!toward
        ?Math.min(680,315+dist*365+280)
        :clamp(205+dist*195+(enter?150:0)-toward*28000,enter?360:175,enter?640:420);
      const power=toward>0?clamp(toward*length/Math.max(dist,.04),2.8,4.5):3;
      flight={time:now,start:position,from:orbit,end,length,power,fling:toward>0,done};
      if(!smooth)transport();
      wake();
    }
    function reset(){
      if(reduce.matches){cancelAnimationFrame(raf);raf=0}
      size();seek(Math.round(dest),false);
    }
    size();develop(0);develop(1);
    frames();seek(0,false);
    const images=Array.from(track.querySelectorAll('.photo img'));
    if(images.length){
      Promise.all(images.map(img=>img.decode().catch(()=>null))).then(()=>{
        frames(images.filter(img=>img.complete&&img.naturalWidth));
        draw(performance.now());
      });
    }
    reduce.addEventListener?.('change',reset);
    window.addEventListener('resize',reset);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){
        hiddenAt=performance.now();cancelAnimationFrame(raf);raf=0;
      }else{
        if(hiddenAt)started+=performance.now()-hiddenAt;
        hiddenAt=0;prev=-1;wake();
      }
    });
    // Prepaint the leaf just beyond the viewport without delaying the first frame.
    function prepare(i){
      if(i>=slides.length)return;
      const later=window.requestIdleCallback||((f)=>setTimeout(f,95));
      later(()=>{
        develop(i);
        if(i===geo&&!globe&&!document.hidden)globe=projector();
        prepare(i+1);
      });
    }
    prepare(2);
    return {seek,position:()=>position};
  }

  function svgRecorder(vx,vy,vw,vh,uid,cls,styleAttr=''){
    const f=n=>Number(n.toFixed(2));
    const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const stopAttr=c=>{
      if(typeof c==='string'&&/^#[0-9a-fA-F]{8}$/.test(c)){
        const a=f(parseInt(c.slice(7,9),16)/255);
        return 'stop-color="'+c.slice(0,7)+'" stop-opacity="'+a+'"';
      }
      return 'stop-color="'+(c||'#000')+'"';
    };
    const fillAttrs=(c,kind)=>{
      if(typeof c==='string'&&/^#[0-9a-fA-F]{8}$/.test(c)){
        const a=parseInt(c.slice(7,9),16)/255;
        if(a<=0)return null;
        return kind+'="'+c.slice(0,7)+'" '+kind+'-opacity="'+f(a)+'"';
      }
      return kind+'="'+(c||'#000')+'"';
    };
    const mul=(p,q)=>[p[0]*q[0]+p[2]*q[1],p[1]*q[0]+p[3]*q[1],p[0]*q[2]+p[2]*q[3],
                      p[1]*q[2]+p[3]*q[3],p[0]*q[4]+p[2]*q[5]+p[4],p[1]*q[4]+p[3]*q[5]+p[5]];
    let m=[1,0,0,1,0,0],alpha=1,clip='',d='',seq=0;
    const stack=[],defs=[],body=[];
    const mat=()=>Math.abs(m[0]-1)<1e-4&&Math.abs(m[1])<1e-4&&Math.abs(m[2])<1e-4&&
      Math.abs(m[3]-1)<1e-4&&Math.abs(m[4])<1e-4&&Math.abs(m[5])<1e-4?'':' transform="matrix('+m.map(f).join(' ')+')"';
    const paintAttr=(v,kind)=>{
      if(v&&typeof v==='object'&&v.svgPaint)return kind+'="'+v.svgPaint()+'"';
      return fillAttrs(v,kind);
    };
    const attrs=extra=>(clip?' clip-path="url(#'+clip+')"':'')+mat()+(alpha<.999?' opacity="'+f(alpha)+'"':'')+extra;
    const ctx={
      isSvg:true,fillStyle:'#000',strokeStyle:'#000',lineWidth:1,lineCap:'butt',lineJoin:'miter',
      get globalAlpha(){return alpha},set globalAlpha(v){alpha=clamp(v,0,1)},
      save(){stack.push({m:m.slice(),alpha,clip,fs:this.fillStyle,ss:this.strokeStyle,lw:this.lineWidth,lc:this.lineCap,lj:this.lineJoin})},
      restore(){const s=stack.pop();if(!s)return;m=s.m;alpha=s.alpha;clip=s.clip;this.fillStyle=s.fs;this.strokeStyle=s.ss;this.lineWidth=s.lw;this.lineCap=s.lc;this.lineJoin=s.lj},
      translate(x,y){m=mul(m,[1,0,0,1,x,y])},
      scale(x,y){m=mul(m,[x,0,0,y,0,0])},
      rotate(a){const c=Math.cos(a),s=Math.sin(a);m=mul(m,[c,s,-s,c,0,0])},
      transform(a,b,c,d2,e,f2){m=mul(m,[a,b,c,d2,e,f2])},
      createLinearGradient(x1,y1,x2,y2){
        let id='';const stops=[];
        return {addColorStop(o,c){stops.push([o,c])},svgPaint(){
          if(!id){
            id=uid+'g'+(++seq);
            defs.push('<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="'+f(x1)+'" y1="'+f(y1)+'" x2="'+f(x2)+'" y2="'+f(y2)+'">'+
              stops.map(([o,c])=>'<stop offset="'+f(o)+'" '+stopAttr(c)+'/>').join('')+'</linearGradient>');
          }
          return 'url(#'+id+')';
        }};
      },
      createRadialGradient(x0,y0,r0,x1,y1,r1){
        let id='';const stops=[];
        return {addColorStop(o,c){stops.push([o,c])},svgPaint(){
          if(!id){
            id=uid+'g'+(++seq);
            defs.push('<radialGradient id="'+id+'" gradientUnits="userSpaceOnUse" fx="'+f(x0)+'" fy="'+f(y0)+'" cx="'+f(x1)+'" cy="'+f(y1)+'" r="'+f(r1)+'">'+
              stops.map(([o,c])=>'<stop offset="'+f(o)+'" '+stopAttr(c)+'/>').join('')+'</radialGradient>');
          }
          return 'url(#'+id+')';
        }};
      },
      beginPath(){d=''},
      moveTo(x,y){d+='M'+f(x)+' '+f(y)},
      lineTo(x,y){d+='L'+f(x)+' '+f(y)},
      bezierCurveTo(a,b,c,d2,x,y){d+='C'+f(a)+' '+f(b)+' '+f(c)+' '+f(d2)+' '+f(x)+' '+f(y)},
      quadraticCurveTo(a,b,x,y){d+='Q'+f(a)+' '+f(b)+' '+f(x)+' '+f(y)},
      rect(x,y,w,h){d+='M'+f(x)+' '+f(y)+'h'+f(w)+'v'+f(h)+'h'+f(-w)+'Z'},
      roundRect(x,y,w,h){this.rect(x,y,w,h)},
      closePath(){d+='Z'},
      ellipse(x,y,rx,ry,rot=0,s=0,e=TAU,ccw=false){
        const cr=Math.cos(rot),sr=Math.sin(rot),deg=f(rot*180/Math.PI);
        let span=e-s;
        if(Math.abs(span)>=TAU-1e-4)span=ccw?-TAU:TAU;
        else if(!ccw&&span<0)span+=TAU;else if(ccw&&span>0)span-=TAU;
        const mid=s+span*.5,sw=span>=0?1:0;
        const pt=t=>[f(x+rx*Math.cos(t)*cr-ry*Math.sin(t)*sr),f(y+rx*Math.cos(t)*sr+ry*Math.sin(t)*cr)];
        const p0=pt(s),p1=pt(mid),p2=pt(s+span);
        d+='M'+p0[0]+' '+p0[1]+'A'+f(rx)+' '+f(ry)+' '+deg+' 0 '+sw+' '+p1[0]+' '+p1[1]+
           'A'+f(rx)+' '+f(ry)+' '+deg+' 0 '+sw+' '+p2[0]+' '+p2[1]+(Math.abs(span)>=TAU-1e-4?'Z':'');
      },
      arc(x,y,r,s=0,e=TAU,ccw=false){this.ellipse(x,y,r,r,0,s,e,ccw)},
      fillRect(x,y,w,h){
        const p=paintAttr(this.fillStyle,'fill');
        if(p)body.push('<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" stroke="none" '+p+attrs('')+'/>');
      },
      fill(rule){
        const p=paintAttr(this.fillStyle,'fill');
        if(d&&p)body.push('<path d="'+d+'" stroke="none" '+p+(rule==='evenodd'?' fill-rule="evenodd"':'')+attrs('')+'/>');
      },
      stroke(){
        const p=paintAttr(this.strokeStyle,'stroke');
        if(d&&p)body.push('<path d="'+d+'" fill="none" '+p+' stroke-width="'+f(this.lineWidth)+'"'+
          (this.lineCap!=='butt'?' stroke-linecap="'+this.lineCap+'"':'')+(this.lineJoin!=='miter'?' stroke-linejoin="'+this.lineJoin+'"':'')+attrs('')+'/>');
      },
      clip(){
        if(!d||(!mat()&&d==='M0 0h'+f(vw)+'v'+f(vh)+'h'+f(-vw)+'Z'))return;
        const cid=uid+'c'+(++seq);
        defs.push('<clipPath id="'+cid+'" clipPathUnits="userSpaceOnUse"><path d="'+d+'"/></clipPath>');
        clip=cid;
      },
      rawPath(pd,col,lw=0){
        if(lw){const p=fillAttrs(col,'stroke');if(p)body.push('<path d="'+pd+'" fill="none" '+p+' stroke-width="'+f(lw)+'" stroke-linecap="round"'+attrs('')+'/>')}
        else{const p=fillAttrs(col,'fill');if(p)body.push('<path d="'+pd+'" stroke="none" '+p+attrs('')+'/>')}
      },
      svg(){
        const par=cls==='static-reel'?'xMidYMax meet':cls==='sheet-plate'?'xMidYMid meet':cls==='sheet-bg-hero'?'xMidYMid slice':'none';
        const outCls=cls==='sheet-bg-hero'?'sheet-bg':cls;
        return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" class="'+outCls+'" width="'+vw+'" height="'+vh+'" viewBox="'+vx+' '+vy+' '+vw+' '+vh+'" preserveAspectRatio="'+par+'" aria-hidden="true"'+(styleAttr?' style="'+esc(styleAttr)+'"':'')+'>'+
          (defs.length?'<defs>'+defs.join('')+'</defs>':'')+body.join('')+'</svg>';
      },
      defs,body
    };
    return ctx;
  }

  let cachedWav='';
  function musicBoxDataUri(){
    if(cachedWav)return cachedWav;
    const sr=8000,step=30/84,beats=64,n=Math.round(beats*step*sr);
    const mixBuf=new Float32Array(n);
    const chords=[
      [50,57,62,66,69,76],[49,57,61,64,69,73],
      [47,54,59,62,66,73],[43,50,57,59,62,69],
      [42,49,57,61,66,69],[43,50,55,59,62,71],
      [45,52,57,62,64,69],[45,52,57,61,64,71]
    ];
    const melody=[4,5,3,4,2,4,3,5,3,4,5,3,2,4,3,4];
    const addBell=(midi,when,vol,hold)=>{
      const hz=440*Math.pow(2,(midi-69)/12);
      for(const [ratio,gain,decay] of [[1,vol,hold],[2.006,vol*.21,hold*.46],[3.98,vol*.038,.28]]){
        const freq=hz*ratio;
        if(freq>=sr*.46)continue;
        const len=Math.min(n,Math.round(Math.min(decay+.04,4.8)*sr));
        const s0=Math.round(when*sr),att=Math.max(1,Math.round(.025*sr));
        const invTau=Math.log(Math.max(gain/.00001,2))/(Math.max(.02,decay)*sr);
        const w=TAU*freq/sr;
        for(let i=0;i<len;i++){
          const env=i<att?gain*(i/att):gain*Math.exp(-(i-att)*invTau);
          mixBuf[(s0+i)%n]+=Math.sin(w*i)*env;
        }
      }
    };
    for(let beat=0;beat<beats;beat++){
      const bar=Math.floor(beat/8)%8,k=beat%8,notes=chords[bar],at=beat*step;
      if(k===0)addBell(notes[0],at,.14,4.4);
      if(k%2===0)addBell(notes[[2,1,3,1][k/2]],at,.053,2.65);
      if(k===0||k===3)addBell(notes[melody[bar*2+Number(k===3)]],at+.018,.096,3.75);
      if(k===6&&bar%2===1)addBell(notes[2]+12,at,.06,2.6);
    }
    let peak=1e-6;
    for(let i=0;i<n;i++)if(Math.abs(mixBuf[i])>peak)peak=Math.abs(mixBuf[i]);
    const wav=new Uint8Array(44+n),dv=new DataView(wav.buffer);
    const put=(o,s)=>{for(let i=0;i<s.length;i++)wav[o+i]=s.charCodeAt(i)};
    put(0,'RIFF');dv.setUint32(4,36+n,true);put(8,'WAVEfmt ');
    dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
    dv.setUint32(24,sr,true);dv.setUint32(28,sr,true);dv.setUint16(32,1,true);dv.setUint16(34,8,true);
    put(36,'data');dv.setUint32(40,n,true);
    const rng=seed(84);
    for(let i=0;i<n;i++){
      const v=128+(mixBuf[i]/peak*.76)*124+(rng()-rng())*.5;
      wav[44+i]=v<0?0:v>255?255:Math.round(v);
    }
    let b64='';
    if(typeof Buffer!=='undefined')b64=Buffer.from(wav).toString('base64');
    else{
      let bin='';
      for(let i=0;i<wav.length;i+=8192)bin+=String.fromCharCode(...wav.subarray(i,i+8192));
      b64=btoa(bin);
    }
    cachedWav='data:audio/wav;base64,'+b64;
    return cachedWav;
  }

  // Static unified SVG-plate fallback so WeChat iOS QuickLook (where JavaScript is disabled)
  // locks every glyph and photo inside viewBox 0..390, snaps one page per swipe, and has zero outer border.
  function staticDeck(report){
    const W=390,H=768,Y0=18,{cards,art}=report;
    const f=n=>Number(n.toFixed(2));
    const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const imageData=id=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(art[id]?.data||'')?art[id].data:'';
    const charW=ch=>{
      const code=ch.codePointAt(0);
      if(ch===' ')return .31;
      if(/[iljtf.,:;!'|/]/.test(ch))return .36;
      if(/[mwMW%％]/.test(ch))return .88;
      if(/[0-9]/.test(ch))return .6;
      if(/[A-Z]/.test(ch))return .71;
      if(code<128)return .57;
      return 1.03;
    };
    const measure=(s,size)=>{let sum=0;for(const ch of s)sum+=charW(ch)*size;return sum};
    const wrap=n=>{
      let size=n.size,lines=[],gaps=[],extra=0;
      const limit=Math.max(24,n.w-2);
      const single=s=>measure(s,size);
      for(let trial=0;trial<58;trial++){
        lines=[];gaps=[];extra=0;
        for(const para of n.s.split('\n')){
          if(!para.trim()){if(lines.length)extra+=.52;continue}
          let buf='';
          const chunks=para.match(/\d+(?:[,.]\d+)*(?:[%％])?|[a-zA-Z]+|./gu)||[];
          const atoms=chunks.flatMap(t=>single(t)>limit?Array.from(t):[t]);
          for(const chr of atoms){
            if(buf&&single(buf+chr)>limit){
              if(/[。，、？！：’”）】》…,.!?%]/u.test(chr)&&Array.from(buf).length>=2){
                const parts=buf.trimEnd().match(/\d+(?:[,.]\d+)*(?:[%％])?|[a-zA-Z]+|./gu);
                if(!parts||parts.length<2){buf+=chr;continue}
                buf=parts.pop();
                lines.push(parts.join('').trimEnd());gaps.push(extra);
              }else if(/[“《（【]$/u.test(buf)){
                lines.push(buf.slice(0,-1).trimEnd());gaps.push(extra);buf=buf.slice(-1);
              }else{lines.push(buf.trimEnd());gaps.push(extra);buf=''}
            }
            if(chr!==' '||buf)buf+=chr;
          }
          if(buf){lines.push(buf);gaps.push(extra)}
        }
        const orphan=lines.length>1&&n.lines>1&&n.w>205&&n.size<25&&single(lines.at(-1))<size*2.2;
        if(lines.length+extra<=n.lines&&lines.every(s=>single(s)<=n.w)&&(!orphan||trial>=2))break;
        size*=.974;
      }
      return {fontSize:size,parts:lines.map((s,i)=>({s,y:n.y+(i+gaps[i])*size*n.lead}))};
    };
    const serifFam='&quot;Songti SC&quot;,&quot;STSong&quot;,&quot;Noto Serif CJK SC&quot;,serif';
    const sansFam='-apple-system,BlinkMacSystemFont,&quot;PingFang SC&quot;,&quot;Hiragino Sans GB&quot;,sans-serif';
    const svgFill=col=>{
      if(typeof col==='string'&&/^#[0-9a-fA-F]{8}$/.test(col)){
        const a=f(parseInt(col.slice(7,9),16)/255);
        return 'fill="'+col.slice(0,7)+'" fill-opacity="'+a+'"';
      }
      return 'fill="'+esc(col)+'"';
    };
    const slides=cards.map((card,i)=>{
      const pal=palette[i%palette.length];
      let heroSrc='';
      for(const raw of card.nodes){
        if(raw.k==='photo'&&raw.fade==='hero'){heroSrc=imageData(raw.id);break}
      }
      const bgSvg=svgRecorder(0,0,W,H,'b'+i+'_',heroSrc?'sheet-bg-hero':'sheet-bg');
      if(heroSrc){
        const gid='hf'+i;
        bgSvg.defs.push('<linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1">'+
          '<stop offset="0" stop-color="#03060a" stop-opacity="0.8"/>'+
          '<stop offset="0.26" stop-color="#03060a" stop-opacity="0.48"/>'+
          '<stop offset="0.49" stop-color="#03060a" stop-opacity="0.02"/>'+
          '<stop offset="0.63" stop-color="#03060a" stop-opacity="0.15"/>'+
          '<stop offset="0.8" stop-color="#03060a" stop-opacity="0.77"/>'+
          '<stop offset="1" stop-color="#03060a" stop-opacity="0.91"/></linearGradient>');
        bgSvg.body.push('<image x="0" y="0" width="'+W+'" height="'+H+'" preserveAspectRatio="xMidYMid slice" href="'+esc(heroSrc)+'" xlink:href="'+esc(heroSrc)+'"/>');
        bgSvg.body.push('<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="url(#'+gid+')"/>');
      }else if(!card.dark){
        paper(bgSvg,i,W,H,'svg');
      }
      const plateSvg=svgRecorder(0,0,W,H,'s'+i+'_','sheet-plate');
      plateSvg.holeColor=card.dark?'#0b1b2a':pal[0];
      let pSeq=0;
      for(const raw of card.nodes){
        const n={...raw};
        if(n.k==='photo'){
          if(n.fade==='hero')continue;
          const src=imageData(n.id);
          if(!src)continue;
          const cid='pc'+i+'_'+(++pSeq),py=f(Y0+n.y),r=f(n.r||0);
          plateSvg.defs.push('<clipPath id="'+cid+'"><rect x="'+f(n.x)+'" y="'+py+'" width="'+f(n.w)+'" height="'+f(n.h)+'"'+(r?' rx="'+r+'" ry="'+r+'"':'')+'/></clipPath>');
          let fadeRect='';
          if(n.fade){
            const fid='pf'+i+'_'+pSeq;
            plateSvg.defs.push('<linearGradient id="'+fid+'" x1="0" y1="0" x2="0" y2="1">'+
              '<stop offset="0.02" stop-color="#030c14" stop-opacity="0"/>'+
              '<stop offset="0.48" stop-color="#030c14" stop-opacity="0.65"/>'+
              '<stop offset="1" stop-color="#030a13" stop-opacity="0.92"/></linearGradient>');
            fadeRect='<rect x="'+f(n.x)+'" y="'+py+'" width="'+f(n.w)+'" height="'+f(n.h)+'" fill="url(#'+fid+')"/>';
          }
          plateSvg.body.push('<g clip-path="url(#'+cid+')"><image x="'+f(n.x)+'" y="'+py+'" width="'+f(n.w)+'" height="'+f(n.h)+'" preserveAspectRatio="xMidYMid slice" href="'+esc(src)+'" xlink:href="'+esc(src)+'"/>'+fadeRect+'</g>');
        }else if(n.k==='coast'){
          plateSvg.save();plateSvg.translate(n.x,Y0+n.y);
          landscape(plateSvg,0,n.w,n.h);
          plateSvg.restore();
        }else if(n.k==='box'){
          const col=n.h===1&&!card.dark?'#223e3e29':n.fill;
          const r=f(n.r||0);
          plateSvg.body.push('<rect x="'+f(n.x)+'" y="'+f(Y0+n.y)+'" width="'+f(n.w)+'" height="'+f(n.h)+'"'+(r?' rx="'+r+'" ry="'+r+'"':'')+' stroke="none" '+svgFill(col)+'/>');
        }else if(n.k==='text'){
          if(n.weight<=500)n.weight=400;
          n.display=n.size>=25&&(n.y<160||i===0);
          const {fontSize,parts}=wrap(n);
          if(n.display&&parts.length>1&&parts[0].s.endsWith('，'))parts[0].color=pal[3];
          const anchor=n.align==='right'?'end':n.align==='center'?'middle':'start';
          const tx=f(n.x+(n.align==='right'?n.w:n.align==='center'?n.w/2:0));
          const weight=n.display?800:n.weight;
          const fam=n.display?serifFam:sansFam;
          for(const part of parts){
            const color=part.color||(n.display&&!card.dark?'#152f35':n.fill);
            const ty=f(Y0+part.y+fontSize*.84);
            const est=measure(part.s,fontSize);
            const clampLen=est>n.w?' textLength="'+f(n.w)+'" lengthAdjust="spacingAndGlyphs"':'';
            plateSvg.body.push('<text x="'+tx+'" y="'+ty+'" font-size="'+f(fontSize)+'" font-weight="'+weight+'" font-family="'+fam+'" '+svgFill(color)+(anchor!=='start'?' text-anchor="'+anchor+'"':'')+(n.display?' letter-spacing="-0.02em"':'')+clampLen+' stroke="none">'+esc(part.s)+'</text>');
          }
        }
      }
      const top=card.portrait?portraitStart:(card.globe||0);
      plateSvg.save();plateSvg.translate(0,762);
      paint(plateSvg,{position:i,orbit:top?1:0,space:top?66+(680-top):246,band:64,
                      portrait:!!card.portrait,pose:card.portrait==='summit'?1:0});
      plateSvg.restore();
      const bg=card.dark?'#0b1b2a':pal[0];
      const dataAttrs=(card.globe?' data-globe="'+card.globe+'"':'')+(card.portrait?' data-portrait="'+card.portrait+'"':'');
      return '<section class="slide'+(card.dark?' dark':'')+'" aria-label="'+esc(card.label)+'" style="background:'+bg+';--pigment:'+pal[3]+'"'+dataAttrs+'>'+
        bgSvg.svg()+plateSvg.svg()+'</section>';
    }).join('');
    const firstBg=cards[0]?.dark?'#0b1b2a':palette[0][0];
    return {title:report.name+'的豆瓣年度总结',dark:Boolean(cards[0]?.dark),firstBg,music:musicBoxDataUri(),slides};
  }

  return {paper,landscape,frames,paint,palette,plate,mount,intro,staticDeck};
}
if(typeof module!=='undefined')module.exports=createFilm;
