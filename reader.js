/* The landing page and the offline report share this one entry point. */
function startReader() {
  'use strict';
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
    $('#setup',root)?.remove();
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
    const {book,groups,all,cards,dimensions,coverage,art}=report;
    const phone=$('#phone'),track=$('#track'),toc=$('#toc'),library=$('#library'),picture=$('#picture');
    const back=$('#prev'),next=$('#next'),save=$('#save');
    const modal=()=>Boolean($('dialog[open]'));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const standalone=Boolean(value);
    $('#setup')?.remove();
    phone.hidden=false;
    document.title=report.name+'的豆瓣年度总结';
    $('#toc-title').textContent=report.name+'的观影记录';
    $('#payload').textContent='null';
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
      let size=n.size,lines=[];
      const single=s=>probe.measureText(s).width;
      for(let trial=0;trial<55;trial++){
        probe.font=font(n,size);
        lines=[];
        for(const para of n.s.split('\n')){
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
                lines.push(parts.join('').trimEnd());
              }else if(/[“《（【]$/u.test(buf)){
                lines.push(buf.slice(0,-1).trimEnd());buf=buf.slice(-1);
              }else{lines.push(buf.trimEnd());buf=''}
            }
            if(chr!==' '||buf)buf+=chr;
          }
          if(buf)lines.push(buf);
        }
        const orphan=lines.length>1&&n.lines>1&&n.w>205&&n.size<25&&single(lines.at(-1))<size*2.2;
        if(lines.length<=n.lines&&lines.every(s=>single(s)<=n.w+.3)&&(!orphan||trial>=2))break;
        size*=.976;
      }
      if(lines.length>n.lines)throw Error('正文过长，请缩短自定义段落。');
      // Line spacing is fixed in design units, shared with the PNG exporter.
      n.parts=lines.map((s,i)=>({s,y:n.y+i*size*n.lead}));
      n.fontSize=size;
    };
    const imageData=id=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(art[id]?.data||'')?art[id].data:'';
    const openFilm=id=>{
      const r=book.get(id),image=$('#full-image');
      $('#movie-title').textContent=r.title+(r.y?'（'+r.y+'）':'');
      $('#date-stars').textContent=r.date+' 标记　'+(r.star?r.star+' 星':'未评分');
      $('#review').textContent=r.comment;$('#review').hidden=!r.comment;
      $('#on-douban').href='https://movie.douban.com/subject/'+id+'/';
      const source=$('#source');source.hidden=true;
      try{
        const u=new URL(art[id]?.source);
        if(u.protocol==='https:'&&!u.username&&!u.password&&imageData(id)){
          source.href=u.href;source.hidden=false;
        }
      }catch{}
      image.hidden=!imageData(id);
      if(!image.hidden){image.alt=r.title;image.src=art[id].data}else image.removeAttribute('src');
      picture.showModal();$('.scroll',picture).scrollTop=0;
    };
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
          const b=add(body,'button','photo'+(hero?' hero cover':n.fade?' lower':''));
          if(hero)slide.insertBefore(b,body);else position(b,n);
          b.setAttribute('aria-label','查看《'+book.get(n.id).title+'》');
          const img=add(b,'img');img.alt='';img.src=art[n.id].data;
          img.style.objectPosition=n.focus.map(x=>x*100+'%').join(' ');
          img.draggable=false;b.onclick=()=>openFilm(n.id);
        }else if(n.k==='evidence'){
          const b=add(body,'button','hit');position(b,n);
          b.setAttribute('aria-label','查看相关记录，'+n.label);
          b.onclick=()=>n.ids.length===1?openFilm(n.ids[0]):openGroup(report.evidence(n.ids,'相关记录'));
        }else if(n.k==='hit'||n.k==='detail'){
          const b=add(body,'button','hit');
          position(b,n);
          const band={all:'',high:'高分',low:'低分'}[n.band]??(n.band+' 星');
          const title=n.k==='detail'?'《'+book.get(n.id).title+'》':dimensions[n.dim]+' '+n.label+' '+band;
          b.setAttribute('aria-label','查看'+title);
          b.onclick=()=>n.k==='detail'?openFilm(n.id):openGroup(groups[n.dim].get(n.label),n.band);
        }
      }
    });
    const slides=$$('.slide'),progress=$$('.progress i');
    const reel=film.mount(phone,track,slides);
    let current=0, locked=false, releaseTimer, suppress=0, drag=null;

    function move(px=0,smooth=false) {
      reel.seek(current-px/track.clientHeight,smooth,unlock);
    }
    function render() {
      const last=current===slides.length-1;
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
    function unlock() {locked=false;clearTimeout(releaseTimer)}
    function go(to,jump=false) {
      if((locked&&!jump)||modal()) return;
      const target=Math.max(0,Math.min(to,slides.length-1));
      const animate=!reduced.matches&&!jump&&Math.abs(current-target)<=1;
      if(target!==current){
        if(track.contains(document.activeElement)) document.activeElement.blur();
        current=target;
        render();
      }
      move(0,animate);
      unlock();
      if(animate){locked=true;releaseTimer=setTimeout(unlock,900)}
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
      if(['Home','End'].includes(e.key)){e.preventDefault();go(e.key==='Home'?0:slides.length-1,true)}
    });

    // Keep a trackpad's momentum in the same gesture, including its long tail.
    let lastWheel=0, total=0, held=false, direction=0;
    window.addEventListener('wheel',e=>{
      if(e.ctrlKey||modal()||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      const now=performance.now(), sign=Math.sign(e.deltaY);
      if(now-lastWheel>165||direction!==sign){total=0;held=false}
      lastWheel=now;
      direction=sign;
      if(held||locked||drag)return;
      total+=Math.abs(e.deltaY)*(e.deltaMode?32:1);
      if(total>23){held=true;go(current+sign)}
    },{passive:false});

    track.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||locked||modal())return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,moved:false};
      suppress=0;
    });
    window.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if(!drag.moved){
        if(Math.max(Math.abs(dx),Math.abs(dy))<7)return;
        if(Math.abs(dx)>Math.abs(dy)*1.25){drag=null;return}
        drag.moved=true;
        track.setPointerCapture(e.pointerId);
      }
      const edge=(current===0&&dy>0)||(current===slides.length-1&&dy<0);
      move(dy*(edge ? .14 : .91));
    });
    function stop(e,cancelled) {
      if(!drag||e.pointerId!==drag.id)return;
      const d=drag; drag=null;
      if(!d.moved)return;
      suppress=performance.now()+330;
      if(track.hasPointerCapture(e.pointerId))track.releasePointerCapture(e.pointerId);
      const shift=e.clientY-d.y, travel=Math.abs(shift), h=track.clientHeight;
      const flip=!cancelled&&(travel>h*.2||(travel>Math.max(23,h*.042)&&travel/Math.max(1,e.timeStamp-d.time)>.37));
      go(current-(flip?Math.sign(shift):0));
    }
    window.addEventListener('pointerup',e=>stop(e,false));
    window.addEventListener('pointercancel',e=>stop(e,true));
    track.addEventListener('click',e=>{
      if(performance.now()<suppress){e.stopImmediatePropagation();e.preventDefault()}
    },true);
    window.addEventListener('resize',()=>{drag=null;move();unlock()});
    window.addEventListener('blur',()=>{if(drag){drag=null;move(0,true)}});

    for(const dialog of [picture,toc,library,$('#preview')]){
      $('[data-close]',dialog).onclick=()=>dialog.close();
      dialog.addEventListener('click',e=>{
        if(e.target!==dialog)return;
        const r=dialog.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
      });
    }

    const dim=$('#dimension'),sort=$('#sort'),query=$('#query'),results=$('#results');
    const matches=$('#matches'),scope=$('#scope');
    const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
    const avg=g=>g.rated?g.mean.toFixed(2):'—';
    const fmt=g=>g.dim==='decade'&&g.label!=='未知'?g.label+' 年代':g.label;
    const details=coverage.source==='demo'?'虚构数据，仅用于试读。':coverage.source==='imported'?'按导入的 '+coverage.visible+' 条记录统计，未核验豆瓣总量。':
      '逐页核验 '+coverage.pages+' 页。豆瓣显示 '+coverage.declared+' 条，读到 '+coverage.visible+' 条不同作品。'+
      (coverage.gap?'另有 '+coverage.gap+' 条没有明细，未纳入统计。':'');
    scope.textContent=details+(coverage.duplicates?'已合并 '+coverage.duplicates+' 条重复记录。':'')+
      ' 日期是标记日。均分与比例只算有评分的作品。四五星算高分，一二星算低分。合拍、多类型分别计入各组。上映年和标签来自条目简介。';
    for(const [k,label] of Object.entries(dimensions)){
      const option=add(dim,'option','',label);option.value=k;
    }
    let currentGroup=null,band='all';
    function displayList(){
      const g=currentGroup||all;
      const rows=g.rows;
      const q=query.value.toLowerCase().trim();
      $('#picks').hidden=$('#columns').hidden=true;$('#selected').hidden=false;
      $('#library-title').textContent=g===all?'所有记录':fmt(g);
      $('#stats').textContent=[g.n+' 部',g.rated?'均分 '+avg(g):'均未评分','高分 '+pct(g.high,g.rated),'低分 '+pct(g.low,g.rated)].join(' · ');
      const bars=$('#bands'),stars=$('#stars');
      bars.replaceChildren();stars.replaceChildren();
      function button(container,key,label,count){
        const b=add(container,'button');
        if(count==null)b.textContent=label;
        else {add(b,'small','',label);add(b,'strong','',count)}
        b.setAttribute('aria-pressed',String(key===band));
        b.onclick=()=>{band=key;displayList()};
      }
      for(const [k,label] of Object.entries({all:'全部',high:'4–5 星',low:'1–2 星',none:'未评分'}))button(bars,k,label);
      for(let i=5;i>=1;i--)button(stars,String(i),i+' 星',g.stars[i]);
      const filtered=rows.filter(r=>
        (!q||(r.full+' '+r.comment+' '+r.date).toLowerCase().includes(q))&&
        (band==='all'||(band==='high'&&r.star>=4)||(band==='low'&&r.star&&r.star<=2)||(band==='none'&&!r.star)||String(r.star)===band));
      results.replaceChildren();$('.scroll',library).scrollTop=0;
      matches.textContent=filtered.length?'共 '+filtered.length+' 条':'没有符合条件的记录。';
      let cursor=0;
      function addPage(){
        $('.more-results',results)?.remove();
        for(const r of filtered.slice(cursor,cursor+24)){
          const b=add(results,'button','result');
          const row=add(b,'div','movie-heading');
          add(row,'span','',r.title);
          add(row,'b',r.star>=4?'hi':r.star&&r.star<=2?'lo':'',r.star?r.star+' 星':'未评分');
          add(b,'small','',[r.date,r.y?r.y+' 年':'',r.countries.join(' / '),r.genres.join(' / ')].filter(Boolean).join(' · '));
          if(r.comment)add(b,'p','',r.comment);
          b.onclick=()=>openFilm(r.id);
        }
        cursor+=24;
        if(cursor<filtered.length)add(results,'button','more-results','继续加载').onclick=addPage;
      }
      addPage();
    }
    function openGroup(group,filter='all',clear=true){
      currentGroup=group;
      if(dimensions[group.dim])dim.value=group.dim;
      band=filter;if(clear)query.value='';
      displayList();
      if(!library.open)library.showModal();
    }
    function showGroups(){
      currentGroup=null;query.value='';band='all';
      $('#picks').hidden=$('#columns').hidden=false;$('#selected').hidden=true;
      $('#library-title').textContent='观影记录';
      results.replaceChildren();matches.textContent='';
      const key=sort.value;
      const gs=[...groups[dim.value].values()].sort((a,b)=>(b[key]??-1)-(a[key]??-1)||b.rated-a.rated);
      for(const g of gs){
        const b=add(results,'button','group');
        add(b,'span','',fmt(g));add(b,'span','',g.n);add(b,'b','',avg(g));
        add(b,'span','hi',pct(g.high,g.rated));add(b,'span','lo',pct(g.low,g.rated));
        b.onclick=()=>openGroup(g);
      }
      $('.scroll',library).scrollTop=0;
    }
    $('#open-library').onclick=()=>{
      dim.value=dimensions.region?'region':'watch';sort.value='n';showGroups();library.showModal();
    };
    dim.onchange=showGroups;sort.onchange=showGroups;
    $('#backGroups').onclick=showGroups;
    $('#reset').onclick=()=>openGroup(all);
    $('#clearGroup').onclick=()=>openGroup(all);
    query.oninput=()=>{if(!currentGroup)currentGroup=all;displayList()};
    picture.addEventListener('close',()=>$('#full-image').removeAttribute('src'));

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
