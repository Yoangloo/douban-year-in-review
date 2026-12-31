/* The landing page and the offline report share this one entry point. */
function startReader() {
  'use strict';
  document.documentElement?.classList?.add('js');
  const bgm=document.querySelector?.('#nojs-bgm');
  if(bgm&&bgm.remove){bgm.pause?.();bgm.remove()}
  const $=(selector,root=document)=>root.querySelector(selector);
  const $$=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
  const add=(parent,tag,cls='',s='')=>{
    const element=document.createElement(tag);
    if(cls)element.className=cls;
    if(s!=='')element.textContent=s;
    parent.append(element);
    return element;
  };
  const send=(blob,name)=>{
    const a=document.createElement('a');
    const link=URL.createObjectURL(blob);
    a.href=link;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(link),90000);
  };
  const owner=s=>{
    const raw=s.trim();
    const hosts=['douban.com','www.douban.com','movie.douban.com','m.douban.com'];
    const ok=x=>/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(x)&&!x.includes('..')&&!hosts.includes(x.toLowerCase());
    if(ok(raw))return raw;
    try{
      const link=new URL(hosts.some(h=>raw.startsWith(h+'/'))?'https://'+raw:raw);
      if(!hosts.includes(link.host)||link.username||link.password||!['https:','http:'].includes(link.protocol))return '';
      const path=/^\/doubanapp\/dispatch\/?$/.test(link.pathname)?link.searchParams.get('uri')||'':decodeURIComponent(link.pathname);
      const id=path.match(/^\/(?:people|user)\/([^/]+)(?:\/collect)?\/?$/)?.[1]||'';
      return ok(id)?id:'';
    }catch{return ''}
  };
  function pagesToData(pages){
    if(!pages.length)throw Error('没有可读页面。');
    const ordered=[...pages].sort((a,b)=>a.start-b.start),first=ordered[0];
    const rows=[],seen=new Set(),stamps=new Set();
    if(ordered.length!==first.pages||!Number.isSafeInteger(first.total)||first.total<0)
      throw Error('应有 '+first.pages+' 页，当前选了 '+ordered.length+' 页。请检查是否漏页。');
    let duplicates=0,start=0;
    ordered.forEach((p,i)=>{
      if(['owner','name','pages','total'].some(k=>first[k]!==p[k])||p.page!==i+1||p.start!==start||!Array.isArray(p.rows))
        throw Error('第 '+(i+1)+' 页的账号、总数或页码有变化，请核对文件。');
      if(i+1<ordered.length?(!Number.isSafeInteger(p.next)||p.next<=start||p.next>=first.total):p.next!==null)
        throw Error('后页链接不连续，请核实第 '+(i+1)+' 页。');
      if(ordered.length===1&&p.total>Math.max(15,p.rows.length))throw Error('疑似只导入了第一页。');
      if(ordered.length>1&&(!p.owner||p.start!==i*ordered[0].next||Math.ceil(p.total/ordered[0].next)!==ordered.length))
        throw Error('账号或分页偏移不完整。');
      if(p.rows.length>(p.next??p.total)-p.start)throw Error('当前页记录数与分页矛盾。');
      const signature=p.rows.map(r=>r.subject_id).join(',');
      if(signature&&stamps.has(signature))throw Error('出现整页重复。');
      stamps.add(signature);
      for(const r of p.rows){
        const id=String(r.subject_id);
        if(seen.has(id)){duplicates++;continue}
        rows.push(r);seen.add(id);
      }
      start=p.next;
    });
    return {rows,duplicates,pages:first.pages,total:first.total,name:first.name,
            status:duplicates||rows.length!==first.total?'visible':'complete'};
  }
  async function localFiles(files){
    const pages=[],images=[],art={};
    let records,notes={},credits={};
    const readJson=async file=>JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    for(const f of files){
      if(/^notes\.json$/i.test(f.name)){notes=await readJson(f);continue}
      if(/^credits\.json$/i.test(f.name)){credits=await readJson(f);continue}
      if(/^\d+\.(png|jpe?g|webp)$/i.test(f.name)){images.push(f);continue}
      if(/\.html?$/i.test(f.name)){
        // Template fragments are inert. Never mount untrusted pages or execute their scripts.
        const template=document.createElement('template');
        template.innerHTML=(await f.text()).replace(/^\s*<!doctype[^>]*>/i,'');
        const p=readDoubanGrid(template.content);
        const offset=f.name.match(/^page_(\d+)\./)?.[1];
        if(offset!=null)p.start=+offset;
        pages.push(p);
        continue;
      }
      if(!/\.json$/i.test(f.name))throw Error('不识别这个文件类型。');
      const value=await readJson(f);
      if(Array.isArray(value?.pages))pages.push(...value.pages);
      else if(Array.isArray(value)&&value[0]?.rows)pages.push(...value);
      else if(Number.isInteger(value?.page)&&Array.isArray(value.rows))pages.push(value);
      else{
        if(records)throw Error('请一次只选一份记录汇总，或选取每一页的文件。');
        records={rows:Array.isArray(value)?value:value?.rows,name:value?.name,status:'imported'};
      }
    }
    if(records&&pages.length)throw Error('汇总记录和分页请分开导入。');
    const data=records||pagesToData(pages);
    const ids=new Set(data.rows.map(r=>String(r.subject_id)));
    let size=0;
    for(const f of images){
      const id=f.name.split('.')[0];
      if(!ids.has(id))continue;
      if(f.size>6000000||(size+=f.size)>24000000)throw Error('请将单图压到 6 MB 以内，全部配图不超过 24 MB。');
      const image=await new Promise((ok,fail)=>{
        const r=new FileReader();
        r.onload=()=>ok(r.result);
        r.onerror=()=>fail(Error('图片读取失败。'));
        r.readAsDataURL(f);
      });
      if(!/^data:image\/(png|jpeg|webp);base64,/.test(image))throw Error('仅支持 PNG、JPEG 和 WebP。');
      const check=new Image();check.src=image;await check.decode();
      art[id]={data:image,wide:credits[id]?.wide??(check.naturalWidth>check.naturalHeight),
               source:credits[id]?.source,focus:credits[id]?.focus};
    }
    return {...data,art,notes,year:Number($('#year').value)};
  }
  function htmlFile(data){
    const root=document.documentElement.cloneNode(true);
    root.classList.remove('js');
    $('#setup',root)?.remove();
    const staticView=createFilm().staticDeck(prepareReview(data));
    $('title',root).textContent=staticView.title;
    root.style.background=staticView.firstBg;
    $('body',root).style.background=staticView.firstBg;
    const phoneEl=$('#phone',root);
    phoneEl.hidden=false;
    phoneEl.style.background=staticView.firstBg;
    phoneEl.classList.toggle('dark',staticView.dark);
    $('#nojs-bgm',root)?.remove();
    const bgmEl=document.createElement('audio');
    bgmEl.id='nojs-bgm';bgmEl.autoplay=true;bgmEl.loop=true;bgmEl.preload='auto';bgmEl.src=staticView.music;
    phoneEl.before(bgmEl);
    $('#track',root).innerHTML=staticView.slides;
    $('.progress',root).replaceChildren();
    $('#toc .scroll',root).replaceChildren();
    $('#payload',root).textContent=JSON.stringify(data).replace(/</g,'\\u003c');
    const sources={'browser.js':readDoubanGrid.toString(),'review.js':prepareReview.toString(),
      'film.js':createFilm.toString(),'reader.js':startReader.toString()+'\nstartReader();'};
    $$('script[src]',root).forEach(s=>{
      const src=s.getAttribute('src');
      if(!Object.hasOwn(sources,src))throw Error('无法识别脚本。');
      s.removeAttribute('src');s.textContent=sources[src];
    });
    return new Blob(['<!doctype html>\n',root.outerHTML],{type:'text/html;charset=utf-8'});
  }
  function synthetic(year){
    const names=['临港七点','电车慢慢开','白塔边的夏天','山间电台','旧书散场','灯亮以后','秋日来信','另一座桥'];
    const words=['海边那个长镜头，想起旧日子。','重看，还是喜欢结尾。','解释得太用力了。','音乐停下后那场戏真好。','在小镇的街道上慢慢走。','和朋友一起看，散场时刚好下雨。','几句台词，有点生硬。','安静的日常。'];
    const rows=Array.from({length:160},(_,i)=>{
      const k=i%8,j=Math.floor(i/8),y=year-4+Math.floor(i/32);
      const rating=[5,4,2,5,3,4,1,4][k]-(j%4===2&&k<2?1:0);
      const stamp=n=>String(n).padStart(2,'0');
      return {subject_id:String(910000+i),title:names[k]+' '+(j+1),watch_date:y+'-'+stamp(1+(i*7+j)%12)+'-'+stamp(1+(i*3)%27),
              rating:i===3?null:rating,comment:i%7?words[k]:'',countries:[['法国','日本','美国','中国大陆'][(i+j)%4]],
              genres:[i>=128&&k<2?'爱情':['剧情','纪录片','动作','动画'][k%4]],release_year:year-((j*3+k)%58)};
    });
    return {year,rows,name:'虚构示例',status:'demo'};
  }
  const value=JSON.parse($('#payload').textContent);
  if(!value){
    $('#setup').hidden=false;
    if(typeof createFilm==='function'&&$('#leader'))createFilm().intro($('#leader'));
    $('#year').value=new Date().getFullYear();
    const resetPrompt=()=>{
      $('#status').textContent='';$('#generated').hidden=true;$('#make').hidden=false;
      $('#make').textContent=$('#account').value.trim()?'复制带主页的指令':'复制指令，让 Agent 先问豆瓣号';
      $('#prompt').value='';$('#copy').textContent='复制指令';$('#check').removeAttribute('href');
    };
    $('#account').oninput=resetPrompt;
    resetPrompt();
    $('#begin').onsubmit=e=>{
      e.preventDefault();
      const raw=$('#account').value.trim(),id=owner(raw);
      if(raw&&!id){$('#status').textContent='请填豆瓣号或个人主页链接。作品和小组链接无法读取观影记录。';return}
      const href=id?'https://www.douban.com/people/'+id+'/':'';
      $('#prompt').value=[
        '请帮我做豆瓣年度总结。',
        href?'我的豆瓣主页是 '+href+' ，请直接开始。':'先问我的豆瓣号或个人主页链接，等我回复。',
        href?'请按下面仓库根目录的 SKILL.md 执行。':'再按下面仓库根目录的 SKILL.md 执行。',
        'https://github.com/Yoangloo/douban-year-in-review',
        '单标签逐页读取，每次只读当前页，不跳页、不预取。',
        '长页留在原页分段读完。等加载、保存都完成，',
        '随机静默 3.5–6 秒，再点一次可见的「后页」。',
        '遇到验证留给我操作，限流就停止并保留进度。'
      ].join('\n');
      $('#generated').hidden=false;$('#make').hidden=true;
      $('#check').hidden=!href;
      if(href)$('#check').href=href;
      $('#copy').focus();
      copyPrompt();
    };
    async function copyPrompt(){
      const field=$('#prompt'),message=field.value;
      try{
        await navigator.clipboard.writeText(message);
        if(field.value===message)$('#copy').textContent='已复制';
      }catch{
        if(field.value!==message)return;
        field.focus();field.select();$('#copy').textContent='已选中，请复制';
      }
    }
    $('#copy').onclick=copyPrompt;
    $('#load').onsubmit=async e=>{
      e.preventDefault();
      const btn=$('#load button');btn.disabled=true;
      try{
        $('#status').textContent='';
        const data=await localFiles(Array.from($('#files').files));
        const book=prepareReview(data);
        send(htmlFile(data),'豆瓣年度总结.html');mount(book);
      }catch(err){$('#status').textContent='生成失败。'+err.message;$('#status').scrollIntoView({block:'center'})}
      finally{btn.disabled=false}
    };
    $('#demo').onclick=()=>mount(prepareReview(synthetic(new Date().getFullYear())));
  }else mount(prepareReview(value));

  function mount(report) {
    const {cards,art}=report;
    const phone=$('#phone'),track=$('#track'),toc=$('#toc'),preview=$('#preview');
    const back=$('#prev'),next=$('#next'),save=$('#save');
    const modal=()=>Boolean($('dialog[open]'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const standalone=Boolean(value);
    $('#setup')?.remove();
    phone.hidden=false;
    document.title=report.name+'的豆瓣年度总结';
    $('#toc-title').textContent=report.name+'的观影记录';
    $('#payload').textContent='null';
    track.replaceChildren();
    $('.progress').replaceChildren();
    $('.scroll',toc).replaceChildren();
    if(!standalone){
      const home=add($('.scroll',toc),'button','hi','返回生成页');
      home.style.cssText='min-height:52px;font-size:17px';home.onclick=()=>location.reload();
    }
    const W=390,H=680,film=createFilm();
    const px=x=>x/W*100+'%',py=y=>y/H*100+'%';
    const position=(node,n)=>{
      Object.assign(node.style,{left:px(n.x),top:py(n.y),width:px(n.w),height:py(n.h)});
      if(n.r)node.style.borderRadius='min('+n.r/W*100+'cqw,'+n.r/H*100+'cqh)';
    };
    const probe=document.createElement('canvas').getContext('2d');
    const font=(n,size)=>n.weight+' '+size+'px '+(n.display?
      '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif':
      '-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif');
    const layout=n=>{
      let size=n.size,lines=[],gaps=[],extra=0;
      const single=s=>probe.measureText(s).width;
      for(let trial=0;trial<55;trial++){
        probe.font=font(n,size);
        lines=[];gaps=[];extra=0;
        for(const para of n.s.split('\n')){
          if(!para.trim()){if(lines.length)extra+=.52;continue}
          let buf='';
          // Avoid breaking years, percentages and short English words across lines.
          const chunks=para.match(/\d+(?:[,.]\d+)*(?:[%％])?|[a-zA-Z]+|./gu)||[];
          const atoms=chunks.flatMap(t=>single(t)>n.w?Array.from(t):[t]);
          for(const chr of atoms){
            if(buf&&single(buf+chr)>n.w-.5){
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
        if(lines.length+extra<=n.lines&&lines.every(s=>single(s)<=n.w+.3)&&(!orphan||trial>=2))break;
        size*=.976;
      }
      if(lines.length+extra>n.lines)throw Error('正文过长，请缩短自定义段落。');
      // Line spacing is fixed in design units, shared with the PNG exporter.
      n.parts=lines.map((s,i)=>({s,y:n.y+(i+gaps[i])*size*n.lead}));
      n.fontSize=size;
    };
    const imageData=id=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(art[id]?.data||'')?art[id].data:'';
    cards.forEach((card,i)=>{
      const slide=add(track,'section','slide'+(card.dark?' dark':''));
      slide.style.background=card.bg;slide.setAttribute('aria-label',card.label);
      if(card.globe)slide.dataset.globe=card.globe;
      if(card.portrait)slide.dataset.portrait=card.portrait;
      add($('.progress'),'i');
      const link=add($('.scroll',toc),'button','',card.label);link.dataset.go=i;
      const body=add(slide,'div','canvas');
      for(const n of card.nodes){
        if(n.k==='text'){
          if(n.weight<=500)n.weight=400;
          n.display=n.size>=25&&(n.y<160||i===0);
          layout(n);
          if(n.display&&n.parts.length>1&&n.parts[0].s.endsWith('，')){
            n.parts[0].color=film.palette[i%film.palette.length][3];
          }
          for(const part of n.parts){
            const holder=add(body,'p','copy '+n.align+(n.display?' display':''));
            holder.style.cssText='--size:'+n.fontSize+';left:'+px(n.x+(n.align==='right'?n.w:n.align==='center'?n.w/2:0))+';top:'+py(part.y)+';font-weight:'+n.weight+';color:'+n.fill;
            const line=add(holder,'span','line',part.s);
            if(part.color)line.style.color=part.color;
          }
        }else if(n.k==='coast'){
          const el=add(body,'canvas','landscape');el.width=n.w*2;el.height=n.h*2;
          position(el,n);el.setAttribute('aria-hidden','true');
          film.landscape(el.getContext('2d'),0,el.width,el.height);
        }else if(n.k==='box'){
          const el=add(body,'div',n.h===1?'bar hair':'bar');position(el,n);el.style.background=n.fill;
        }else if(n.k==='photo'){
          const hero=n.fade==='hero';
          const frame=add(body,'div','photo'+(hero?' hero cover':n.fade?' lower':''));
          if(hero)slide.insertBefore(frame,body);else position(frame,n);
          frame.setAttribute('aria-hidden','true');
          const img=add(frame,'img');img.alt='';img.src=art[n.id].data;
          img.style.objectPosition=n.focus.map(x=>x*100+'%').join(' ');
          img.draggable=false;
        }
      }
    });
    const slides=$$('.slide'),progress=$$('.progress i'),maxSlide=Math.max(0,slides.length-1);
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const reel=film.mount(phone,track,slides);
    let current=0, drag=null;

    function render() {
      const last=current===maxSlide;
      slides.forEach((slide,i)=>{
        slide.inert=i!==current;
        slide.setAttribute('aria-hidden',String(i!==current));
        progress[i].classList.toggle('read',i<=current);
      });
      $$('[data-go]').forEach((btn,i)=>{
        if(i===current) btn.setAttribute('aria-current','page');
        else btn.removeAttribute('aria-current');
      });
      phone.classList.toggle('dark',slides[current].classList.contains('dark'));
      phone.toggleAttribute('data-final',last);
      back.hidden=current===0;
      next.hidden=last;
      save.hidden=!last;
    }
    function go(to,jump=false,velocity=0) {
      if(modal()) return;
      const target=clamp(to,0,maxSlide);
      const animate=!reduced.matches&&!jump&&Math.abs(reel.position()-target)<=1.35;
      if(target!==current){
        if(track.contains(document.activeElement)) document.activeElement.blur();
        current=target;
        render();
      }
      reel.seek(target,animate,undefined,velocity);
    }
    render();
    next.onclick=()=>go(current+1);
    back.onclick=()=>go(current-1);
    $('#menu').onclick=()=>{
      toc.showModal();
      $('[aria-current="page"]',toc).scrollIntoView({block:'nearest'});
    };
    $$('[data-go]').forEach(b=>b.onclick=()=>{toc.close();go(Number(b.dataset.go),true)});
    document.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||modal()) return;
      if(e.key===' '&&e.target.closest('a,button')) return;
      const dirs={ArrowUp:-1,ArrowLeft:-1,PageUp:-1,ArrowDown:1,ArrowRight:1,PageDown:1,' ':1};
      if(e.key in dirs){e.preventDefault();if(!e.repeat)go(current+dirs[e.key])}
      if(['Home','End'].includes(e.key)){e.preventDefault();go(e.key==='Home'?0:maxSlide,true)}
    });

    // Coalesce trackpad inertia into one turn while letting a fresh flick flip immediately.
    let lastWheel=0, prevWheel=0, total=0, held=false, direction=0, wheelLatch=0;
    window.addEventListener('wheel',e=>{
      if(e.ctrlKey||modal()||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      const now=performance.now(), sign=Math.sign(e.deltaY), step=Math.abs(e.deltaY)*(e.deltaMode?32:1);
      if(now-lastWheel>140||direction!==sign){total=0;held=false}
      else if(held&&now>wheelLatch&&step>42&&step>prevWheel*1.7){total=0;held=false}
      prevWheel=step;
      lastWheel=now;
      direction=sign;
      if(held||drag)return;
      total+=step;
      if(total>20){held=true;wheelLatch=now+260;go(current+sign)}
    },{passive:false});

    track.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0)||modal())return;
      const pos=reel.position(), anchor=clamp(Math.round(pos),0,maxSlide);
      if(Math.abs(pos-current)>.002)reel.seek(pos,false);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,pos,anchor,minPos:pos,maxPos:pos,
            dir:0,moved:false,samples:[{y:e.clientY,t:e.timeStamp}]};
    });
    window.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      const prev=drag.samples.at(-1), seg=e.clientY-prev.y;
      if(Math.abs(seg)>=1.5){
        const stepDir=Math.sign(seg);
        if(drag.dir&&stepDir!==drag.dir)drag.samples=[prev];
        drag.dir=stepDir;
      }
      drag.samples.push({y:e.clientY,t:e.timeStamp});
      while(drag.samples.length>2&&e.timeStamp-drag.samples[1].t>85)drag.samples.shift();
      if(!drag.moved){
        if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
        if(Math.abs(dx)>Math.abs(dy)*1.35){
          const anchor=drag.anchor; drag=null;
          if(Math.abs(reel.position()-current)>.002)go(anchor);
          return;
        }
        drag.moved=true;
        try{track.setPointerCapture(e.pointerId)}catch{}
      }
      const h=Math.max(1,track.clientHeight);
      const eff=dy-Math.sign(dy)*Math.min(5,Math.abs(dy));
      let nextPos=clamp(drag.pos-eff/h,drag.anchor-1.15,drag.anchor+1.15);
      drag.minPos=Math.min(drag.minPos,nextPos);
      drag.maxPos=Math.max(drag.maxPos,nextPos);
      if(nextPos<0){
        const over=-nextPos;
        nextPos=-.24*(1-1/(1+over*2.2));
      }else if(nextPos>maxSlide){
        const over=nextPos-maxSlide;
        nextPos=maxSlide+.24*(1-1/(1+over*2.2));
      }
      reel.seek(nextPos,false);
    });
    function stop(e,cancelled) {
      if(!drag||e.pointerId!==drag.id)return;
      const d=drag; drag=null;
      try{if(track.hasPointerCapture(e.pointerId))track.releasePointerCapture(e.pointerId)}catch{}
      if(!d.moved){
        if(Math.abs(reel.position()-current)>.002)go(d.anchor);
        return;
      }
      const h=Math.max(1,track.clientHeight), last=d.samples.at(-1);
      if(e.timeStamp>last.t){
        const seg=e.clientY-last.y;
        if(Math.abs(seg)>=1.5&&d.dir&&Math.sign(seg)!==d.dir)d.samples=[last];
        d.samples.push({y:e.clientY,t:e.timeStamp});
      }
      let vy=0, flickTravel=0;
      const end=d.samples.at(-1);
      if(e.timeStamp-last.t<=85){
        let ref=d.samples[0];
        for(const s of d.samples){
          if(end.t-s.t<=85){ref=s;break}
        }
        const dt=end.t-ref.t;
        flickTravel=Math.abs(end.y-ref.y);
        if(dt>=4)vy=(end.y-ref.y)/dt;
      }
      const vSlide=-vy/h, pos=reel.position();
      const between=Math.abs(d.pos-d.anchor)>.18;
      let target=between?Math.round(pos):d.anchor;
      if(!cancelled){
        const fast=Math.abs(vy)>.25&&flickTravel>12;
        if(fast){
          const dir=vy<0?1:-1;
          const reversed=dir<0?(d.maxPos-d.pos>.06):(d.pos-d.minPos>.06);
          if(between)target=reversed?Math.round(pos):(dir>0?Math.ceil(d.pos):Math.floor(d.pos));
          else target=reversed?d.anchor:d.anchor+dir;
        }else if(!between&&Math.abs(pos-d.anchor)>.18){
          target=d.anchor+Math.sign(pos-d.anchor);
        }
      }else target=Math.round(pos);
      go(target,false,vSlide);
    }
    window.addEventListener('pointerup',e=>stop(e,false));
    window.addEventListener('pointercancel',e=>stop(e,true));
    window.addEventListener('resize',()=>{drag=null;reel.seek(current,false)});
    window.addEventListener('blur',()=>{if(drag){const a=drag.anchor;drag=null;go(a)}});

    for(const dialog of [toc,preview].filter(Boolean)){
      $('[data-close]',dialog).onclick=()=>dialog.close();
      dialog.addEventListener('click',e=>{
        if(e.target!==dialog)return;
        const r=dialog.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
      });
    }

    // One layout for the screen and the long image. Stay below mobile canvas limits.
    async function png(){
      const canvas=document.createElement('canvas');
      const height=Math.min(1256,Math.floor(16360/cards.length));
      canvas.height=height*cards.length;canvas.width=Math.round(W*height/H);
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('当前浏览器不支持保存长图。');
      ctx.scale(canvas.width/W,height/H);
      const images=new Map();
      async function photo(n){
        if(!images.has(n.id)){
          const image=new Image();image.src=imageData(n.id);
          await image.decode();images.set(n.id,image);
        }
        const img=images.get(n.id);
        const factor=Math.max(n.w/img.naturalWidth,n.h/img.naturalHeight);
        const w=img.naturalWidth*factor,h=img.naturalHeight*factor;
        ctx.drawImage(img,n.x+(n.w-w)*n.focus[0],n.y+(n.h-h)*n.focus[1],w,h);
        if(n.fade){
          const gradient=ctx.createLinearGradient(0,n.y,0,n.y+n.h);
          const stops=n.fade==='hero'?[[0,.8],[.26,.48],[.49,.02],[.63,.15],[.8,.77],[1,.91]]:[[.02,0],[.48,.65],[1,.92]];
          for(const [pos,alpha] of stops)gradient.addColorStop(pos,'rgba(3,8,14,'+alpha+')');
          ctx.fillStyle=gradient;ctx.fillRect(n.x,n.y,n.w,n.h);
        }
      }
      for(const [index,card] of cards.entries()){
        ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
        film.plate(ctx,index,card.globe,card.portrait);
        for(const source of card.nodes){
          const n={...source,y:source.y*.9,h:source.h===1?1:source.h*.9};
          if(n.k==='box'||n.k==='photo'||n.k==='coast'){
            ctx.save();ctx.beginPath();
            if(n.r&&ctx.roundRect)ctx.roundRect(n.x,n.y,n.w,n.h,n.r);
            else ctx.rect(n.x,n.y,n.w,n.h);
            ctx.clip();
            if(n.k==='coast'){ctx.translate(n.x,n.y);film.landscape(ctx,0,n.w,n.h)}
            else if(n.k==='photo')await photo(n);
            else{ctx.fillStyle=n.fill;ctx.fillRect(n.x,n.y,n.w,n.h)}
            ctx.restore();
          }else if(n.k==='text'){
            ctx.font=font(n,n.fontSize);ctx.textAlign=n.align;ctx.textBaseline='middle';
            const left=n.x+(n.align==='center'?n.w/2:n.align==='right'?n.w:0);
            for(const part of n.parts){
              ctx.fillStyle=part.color||n.fill;
              ctx.fillText(part.s,left,part.y*.9+n.fontSize*.51);
            }
          }
        }
        ctx.restore();
        ctx.fillStyle=card.dark?'#273846':'#dbe4ed';ctx.fillRect(0,H-1,W,1);
        ctx.translate(0,H);
      }
      const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
      canvas.width=canvas.height=1;
      if(!blob)throw Error('保存长图失败，请关闭占用内存的页面后重试。');
      return blob;
    }
    let output;
    save.onclick=async()=>{
      save.disabled=true;save.textContent='正在生成长图…';
      try{
        if(!output){
          const blob=await png();
          output=URL.createObjectURL(blob);
          $('#long').src=output;$('#download-png').href=output;
          if(navigator.share&&typeof File!=='undefined'){
            const f=new File([blob],'豆瓣年度总结.png',{type:blob.type});
            if(navigator.canShare?.({files:[f]})){
              $('#share').hidden=false;
              $('#share').onclick=()=>navigator.share({files:[f]}).catch(()=>{});
            }
          }
        }
        $('#preview').showModal();$('#preview .scroll').scrollTop=0;
      }catch(e){alert(e.message)}
      finally{save.disabled=false;save.textContent='保存长图 · PNG'}
    };
  }
}

try{startReader()}catch(e){document.getElementById('failure').textContent='暂时无法生成报告。'+e.message}
