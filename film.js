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
    const washLayer=print?create(130,254):null;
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
    if(print){
      const rng=seed(697+i);
      ctx.fillStyle=ink+'1a';
      for(let j=0;j<2700;j++)ctx.fillRect(390*rng(),760*rng(),.55,.65);
    }else grain(ctx,390,760,.049);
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
  function projector(){
    let n=0;
    const map=new Uint8Array(1024*512);
    for(const c of atob(earth)){
      const v=c.charCodeAt(0),end=n+(v&127);
      if(v&128)map.fill(1,n,end);n=end;
    }
    if(n!==map.length)throw Error('不完整的地球底图。');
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
  function world(ctx,cx,cy,r,turn,time,strength){
    if(r<1)return;
    if(!globe)globe=projector();
    ctx.save();
    ctx.translate(cx,cy);ctx.scale(r/100,r/100);
    const pool=ctx.createRadialGradient(0,0,1,0,0,116);
    pool.addColorStop(0,'#16464b57');pool.addColorStop(1,'#24575a00');
    ctx.save();ctx.translate(4,106);ctx.scale(1.1,.12);
    fill(ctx,pool,-116,-116,232,232);ctx.restore();
    ctx.save();ctx.rotate(-.22);
    ctx.drawImage(globe(turn),-100,-100,200,200);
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

  // Project one continuous length of stock. s is distance along the emulsion,
  // independent of projected width, so pictures foreshorten at the two bends.
  function strip(ctx,points,phase,bleed=false){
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

  // The same little cinema-goer lowers the camera and catches a star.
  function figurine(c,cx,cy,r,time,pose){
    const p=ease(pose),wave=Math.sin(time*1.85),ink='#19303c';
    c.save();c.translate(cx,cy);c.scale(r/100,r/100);
    c.lineCap='round';c.lineJoin='round';
    function oval(x,y,w,h,color,a=0){
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,a,0,TAU);c.fill();
    }
    function smooth(x,y,w,h,colors){
      const g=c.createRadialGradient(x-w*.33,y-h*.56,1,x,y,Math.max(w,h)*1.1);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
    }
    function tile(x,y,w,h,b,color){
      c.fillStyle=color;c.beginPath();
      if(c.roundRect)c.roundRect(x,y,w,h,b);else c.rect(x,y,w,h);
      c.fill();
    }
    function line(x,y,x1,y1,x2,y2,color,width){
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x1,y1,x2,y2);
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function glint(x,y,size){
      const pts=Array.from({length:8},(_,j)=>{
        const a=j*TAU/8,s=size*(j%2 ? .28 : 1);
        return [x+s*.82*Math.cos(a),y+s*Math.sin(a)];
      });
      path(c,pts,'#fffce3');
    }
    function hand(x,y){
      oval(x,y,10,10,smooth(x,y,10,10,skin));
      oval(x-5,y-5,4,5,'#ffcf99',-.65);
    }
    const skin=['#ffedbf','#ffca94','#dc7850'];
    const sea=['#83d6bd','#287b79','#14394a'];
    const wool=['#ffa15d','#e6502e','#92263b'];
    const hair=['#5d423b','#332835','#201d2a'];
    const shade=c.createRadialGradient(0,0,1,0,0,91);
    shade.addColorStop(0,'#1a354268');shade.addColorStop(1,'#37324100');
    c.save();c.translate(0,100);c.scale(1,.122);fill(c,shade,-95,-95,190,190);c.restore();
    for(const d of [-1,1]){
      c.save();c.translate(d*15,45);c.scale(d,1);c.rotate(d===1?-.14+.08*wave-.17*p:-.54-.09*wave+.26*p);
      tile(-11,12,24,32,7,'#cf5733');
      tile(-14,-19,29,51,10,gradient(c,-19,30,['#273745','#47617a','#162532']));
      tile(-15,23,31,9,3,'#334658');
      tile(-14,40,39,9,4,ink);
      tile(-14,34,38,12,6,gradient(c,34,46,['#fffad5','#d6ad82']));
      line(1,35,2,37,3,38,'#986248',1.8);
      line(6,35,7,37,8,38,'#986248',1.8);
      c.restore();
    }
    c.translate(0,1.8*wave-4);
    tile(-34,-4,68,62,23,smooth(0,26,35,40,sea));
    tile(-34,47,68,11,5,'#245e64');
    for(let i=-6;i<=6;i++)line(i*4.8,49,i*4.8,52,i*4.8,55,'#183e454f',1.3);
    const x=mix(-8,-16,p),y=mix(-13,7,p);
    const palm=mix(17,78,p),up=mix(-12,-3+wave*2,p);
    line(-26,8,-42,16,x-24,y+4,'#235b62',21);
    line(24,6,48,19,palm-4,up+3,'#1b4a55',22);
    line(24,5,48,18,palm-4,up+1,'#398989',17);
    line(-23,2,x-25,22,x-20,y,'#83312a',3);
    line(22,2,x+17,24,x+21,y,'#83312a',3);
    c.save();c.translate(-5*p,-38-3*p);c.rotate(-.072-.095*p);
    oval(0,-4,49,48,smooth(0,-4,50,48,hair));
    for(const d of [-1,1]){
      oval(d*44,11,9,11,smooth(d*44,11,11,10,skin));
      oval(d*45,12,4,5,'#e58c63');
    }
    oval(0,1,44,41,smooth(-2,0,46,44,skin));
    for(const d of [-1,1]){
      oval(d*28+4*p,20,9,5,'#f3856c80');
      line(d*19-7+3*p,-4,d*18+3*p,-9,d*19+6+3*p,-5,'#4f342e',2.6);
      const eye=d*18+7*p;
      const blink=1-Math.pow(Math.max(0,Math.cos(time*2.08-2.3)),128);
      const open=(d<0 ? .16+.84*p : 1)*blink;
      if(open<.25)line(eye-5,10,eye,6,eye+5,10,'#39242a',3.1);
      else{
        oval(eye,9,5.5,7.4*open,'#33232b');
        disc(c,eye-.8+p*2,9-3*open,1.75,'#fff4db');
      }
    }
    line(2,26,8,31,15,24,'#8d3b37',2.1);
    oval(5+p*4,17,3.4,2.3,'#e99368');
    for(const [dx,dy,w,h,a] of [[-39,0,6,14,-.24],[40,-6,6,15,.2],[-27,-19,17,11,-.55],[-8,-23,14,13,-.7],[13,-23,19,11,-.52],[32,-16,11,11,.21]]){
      oval(dx,dy,w,h,smooth(dx,dy,w,h,hair),a);
    }
    c.rotate(-.06);
    c.save();c.beginPath();c.rect(-52,-72,104,45);c.clip();
    oval(0,-29,48,37,smooth(0,-31,48,39,wool));
    for(let i=-4;i<=4;i++)line(5*i,-61,11*i,-51,10*i,-31,'#98273344',1.6);
    c.restore();
    tile(-51,-40,102,22,10,gradient(c,-40,-18,['#ff9860','#e95933','#b33634']));
    for(let i=-43;i<47;i+=4)line(i,-37,i-1,-28,i,-21,'#8a25304d',1.1);
    tile(17,-38,16,17,3,'#fff4d2');
    disc(c,25,-30,5,ink);disc(c,25,-30,2.8,'#ef8857');
    c.restore();

    c.save();c.translate(x,y);c.rotate(-.07-.17*p);c.scale(.81,.81);
    tile(-31,-13,62,36,6,'#34252f62');
    tile(-31,-16,62,36,6,gradient(c,-16,20,['#fffbd1','#d9c6ae','#84695d']));
    tile(-31,-5,62,21,2,ink);tile(12,-13,12,7,1.4,'#3e5762');
    tile(-21,-19,11,4,2,'#5a4e43');
    disc(c,-17,-8,2.2,'#b93f2e');
    disc(c,0,3,17,'#19303a');disc(c,0,3,15,'#b1a592');
    disc(c,0,3,13.7,'#171b2c');disc(c,0,3,10,smooth(0,4,11,11,['#52a6ae','#29446f','#111b26']));
    disc(c,0,3,6,'#171931');disc(c,-3,0,3,'#b8eced');
    glint(5,7,(1-p)*(3+2*wave));c.restore();
    hand(x-24,y+3);
    hand(palm,up);
    const flash=(1-p)*Math.pow(Math.max(0,Math.cos(time*2.1-.8)),18);
    if(flash>.015){
      glint(x-13,y-8,flash*17);
      glint(x-55,y-29,flash*6);
    }
    const catchStar=ease((p-.6)/.4);
    if(catchStar>0){
      c.save();c.translate(palm+3,up-30-3*wave);c.rotate(-.16+.21*wave);c.scale(catchStar,catchStar);
      const star=Array.from({length:10},(_,i)=>{
        const a=i*TAU/10-Math.PI/2,v=i%2?9.8:18;
        return [v*Math.cos(a),v*Math.sin(a)];
      });
      const gold=gradient(c,-16,19,['#fff4a3','#ffca4f','#f58921']);
      for(const [shift,col] of [[3,'#c15f30'],[0,gold]]){
        c.save();c.translate(0,shift);
        path(c,star,col);path(c,star.concat([star[0],star[1]]),col,5);c.restore();
      }
      glint(-6,-6,6);glint(28,-16,7);glint(-8,-33,5);c.restore();
    }
    c.restore();
  }

  // Index the stock once, from the left edge to the right. At full extension
  // the turn has a pitch, so its ends have different heights and never meet.
  function course(q,b,r,cx,space,slide,portrait,leader){
    const rx=Math.min(150,r*(portrait?1.35:1.53));
    const rise=portrait ? .83 : .72;
    const tilt=portrait ? .155 : .234;
    const bend=portrait ? .11 : .095;
    const south=portrait ? .17 : .04;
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
      const lift=r*(south-rise*a/Math.PI+(portrait ? .185 : .064)*z+bend*Math.sin(2*a)
                   +endSlope*Math.tanh(e*1.45)/1.45)-tilt*turn;
      const width=r*(.325+.081*z+.097*Math.tanh(e*e))*(portrait ? .79 : 1);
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
    if(!atlas)frames();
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
      if(portrait)figurine(ctx,cx,cy,r*q,elapsed,pose);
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
             portrait:!!portrait,pose:portrait==='star'?1:0});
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
    const camera=slides.findIndex(s=>s.dataset.portrait==='camera');
    const star=slides.findIndex(s=>s.dataset.portrait==='star');
    const finale=star<0?camera:star;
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
      const w=phone.clientWidth,h=phone.clientHeight;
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
      const pose=star<0?0:clamp(position-star+1);
      paint(ctx,{position,orbit,side,elapsed:secs,offset:reduce.matches?0:offset,
                 band,space:band+curl()*unit,portrait,pose});
      prev=t;
    }
    function transport(){
      track.style.transform='translate3d(0,'+(-position*100)+'%,0)';
      const maxSlide=Math.max(0,slides.length-1);
      if(phone.style){
        const edgeIdx=clamp(Math.round(position),0,maxSlide);
        phone.style.background=position<0&&slides[0]?.classList?.contains('dark')
          ?'#090e14':palette[edgeIdx%palette.length][0];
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
        const {time,start,from,end,length,power,done}=flight;
        const age=Math.max(0,t-time),v=clamp(age/length);
        const u=1-Math.pow(1-v,power);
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
      // Both portrait pages share one orbit. Only the hands, camera and star
      // change with the fractional page position, including a cancelled swipe.
      const target=camera<0?-1:clamp(to,camera,finale===slides.length-1?Infinity:finale);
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
      flight={time:now,start:position,from:orbit,end,length,power,done};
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

  return {paper,landscape,frames,paint,palette,plate,mount,intro};
}
if(typeof module!=='undefined')module.exports=createFilm;
