/* Pure calculations and editorial layout. Uses no browser, network or model APIs. */
function prepareReview(input) {
  'use strict';
  const ensure=(ok,why)=>{if(!ok)throw Error(why)};
  const regions=new Set(('中国大陆 中国香港 中国澳门 中国台湾 中国 香港 澳门 台湾 日本 韩国 朝鲜 美国 英国 法国 德国 加拿大 印度 澳大利亚 新西兰 泰国 意大利 俄罗斯 西班牙 瑞士 奥地利 比利时 捷克 西德 东德 苏联 捷克斯洛伐克 南斯拉夫 希腊 西德 丹麦 瑞典 挪威 冰岛 芬兰 爱尔兰 荷兰 葡萄牙 波兰 奥地利 匈牙利 卢森堡 乌克兰 保加利亚 罗马尼亚 斯洛伐克 斯洛文尼亚 克罗地亚 立陶宛 拉脱维亚 爱沙尼亚 白俄罗斯 科索沃 马耳他 马其顿 北马其顿 塞尔维亚 塞浦路斯 格鲁吉亚 波黑 波斯尼亚和黑塞哥维那 阿尔巴尼亚 亚美尼亚 摩尔多瓦 黑山 爱沙尼亚 阿塞拜疆 梵蒂冈 摩纳哥 安道尔 以色列 伊朗 阿富汗 土耳其 约旦 叙利亚 阿联酋 沙特阿拉伯 卡塔尔 黎巴嫩 也门 伊拉克 巴勒斯坦 科威特 巴林 斯里兰卡 马来西亚 缅甸 新加坡 越南 老挝 柬埔寨 印度尼西亚 菲律宾 不丹 尼泊尔 蒙古 孟加拉国 巴基斯坦 吉尔吉斯斯坦 乌兹别克斯坦 塔吉克斯坦 哈萨克斯坦 东帝汶 阿根廷 秘鲁 乌拉圭 智利 玻利维亚 巴拉圭 墨西哥 巴西 多米尼加 古巴 哥伦比亚 厄瓜多尔 委内瑞拉 巴拿马 危地马拉 瓜德罗普 牙买加 洪都拉斯 波多黎各 哥斯达黎加 海地 尼加拉瓜 萨尔瓦多 埃及 南非 尼日利亚 肯尼亚 埃塞俄比亚 科特迪瓦 坦桑尼亚 突尼斯 安哥拉 摩洛哥 刚果民主共和国 阿尔及利亚 塞内加尔 苏丹 布基纳法索 卢旺达 毛里塔尼亚 马里 利比亚 加纳 赞比亚 喀麦隆 巴布亚新几内亚 斐济 萨摩亚').split(' '));
  const types=new Set('剧情 喜剧 动作 爱情 科幻 动画 悬疑 惊悚 恐怖 纪录片 短片 情色 音乐 歌舞 家庭 儿童 传记 历史 战争 犯罪 西部 奇幻 冒险 灾难 武侠 古装 运动 黑色电影 同性 真人秀 脱口秀 舞台艺术 戏曲 音乐剧 励志 青春 校园 宫斗 科幻片 鬼怪 荒诞 歌戏 新闻 游戏秀'.split(' '));
  const terms='重看 二刷 再看 第一部 重映 修复 真实 生活 克制 群像 尴尬 逻辑 刻意 温情 浪漫 生硬 人性 时代 现实 情感 爱情 女性 社会 政治 家庭 记忆 成长 自由 孤独 命运 历史 暴力 欲望 恐惧 荒诞 喜剧 节奏 表演 剧本 镜头 叙事 情怀 科幻 身体 音乐 悲剧 结尾 后劲 故事 细节 台词 摄影 电影节 影院'.split(' ');
  const text=x=>String(x??'').replace(/\s+/g,' ').trim();
  const unique=a=>Array.from(new Set(a));
  const dateOk=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  const splitTags=(x,parts,dict)=>unique((Array.isArray(x)?x:parts.filter(t=>dict.has(t))).map(text).filter(Boolean));
  const num=n=>n.toLocaleString('en-US');
  const pc=(a,n)=>n?(100*a/n).toFixed(1)+'%':'—';
  const avg=g=>g?.rated?g.mean.toFixed(2):'—';
  const book=new Map();
  const year=Number(input.year || new Date().getFullYear());
  ensure(Number.isInteger(year)&&year>=1888&&year<=9999,'请填写四位年份。');
  ensure(Array.isArray(input.rows)&&input.rows.length,'还没有可读的看过记录。');
  const name=text(input.name)||'我';
  let duplicates=Number(input.duplicates||0);
  for(const raw of input.rows) {
    const id=text(raw.subject_id);
    const stamp=text(raw.watch_date);
    ensure(/^\d{1,18}$/.test(id)&&dateOk(stamp)&&text(raw.title),'某条记录缺少编号、日期或片名。');
    if(book.has(id)){duplicates++;continue}
    const star=raw.rating===null||raw.rating===''||raw.rating===undefined||raw.rating===0||raw.rating==='0'?null:Number(raw.rating);
    ensure(star===null||(/^[1-5]$/.test(String(raw.rating))&&typeof raw.rating!=='object'),'星级必须为 1–5，未评分请留空。');
    const intro=text(raw.intro);
    const parts=intro.split(/\s+\/\s+/);
    const y=Number(text(raw.release_year).match(/^(?:18|19|20)\d\d$/)?.[0]||intro.match(/^(?:18|19|20)\d\d(?!\d)/)?.[0])||null;
    const countries=splitTags(raw.countries,parts,regions),genres=splitTags(raw.genres,parts,types);
    // A Taiwanese performer's screen name can sit immediately before the production region.
    if(!raw.countries && countries.includes('洪都拉斯') && intro.includes(' / 洪都拉斯 / 中国台湾 / ') && !intro.includes('(洪都拉斯)'))
      countries.splice(countries.indexOf('洪都拉斯'),1);
    const age=y?Number(stamp.slice(0,4))-y:null;
    const r={id,title:text(raw.title).split(' / ')[0],full:text(raw.title),date:stamp,star,y,countries,genres,
      comment:text(raw.comment),watch:+stamp.slice(0,4),month:+stamp.slice(5,7),
      weekday:'日一二三四五六'[new Date(stamp).getUTCDay()],decade:y?String(Math.floor(y/10)*10):'未知',
      age:age===null?'年份未知':age<0?'标记早于上映年':age<5?'0–4 年':age<10?'5–9 年':age<20?'10–19 年':'20 年及以上'};
    book.set(id,r);
  }
  const rows=Array.from(book.values()).sort((a,b)=>b.date.localeCompare(a.date));
  const total=input.total==null?null:Number(input.total);
  ensure(total===null||(Number.isSafeInteger(total)&&total>=rows.length),'可见条目多于页面总数，请核对抓取批次。');
  const coverage={visible:rows.length,declared:total,pages:input.pages||null,duplicates,
    gap:total===null?null:total-rows.length,source:input.status||'imported'};
  const measure=(rows,label='')=>{
    const stars=[0,0,0,0,0,0];
    let sum=0,comments=0;
    for(const r of rows){stars[r.star||0]++;sum+=r.star||0;if(r.comment)comments++}
    const rated=rows.length-stars[0],high=stars[5]+stars[4],low=stars[1]+stars[2];
    return {label,rows,n:rows.length,rated,stars,high,low,comments,
      mean:rated?sum/rated:null,highRate:rated?high/rated:null,lowRate:rated?low/rated:null};
  };
  const dimensions={watch:'标记年份',now:'当年类型',nowRegion:'当年地区',region:'制片地区',genre:'类型',decade:'上映年代',cross:'地区 × 年代',pair:'地区 × 类型',age:'标记时的片龄',month:'标记月份',weekday:'星期',words:'短评用词',all:'全部记录'};
  const groups={};
  for(const dim of Object.keys(dimensions))groups[dim]=new Map();
  const put=(dim,key,r)=>{
    key=String(key);
    if(!groups[dim].has(key))groups[dim].set(key,[]);
    groups[dim].get(key).push(r);
  };
  for(const r of rows){
    put('all','全部',r);
    for(const col of ['watch','decade','age'])put(col,r[col],r);
    put('month',r.month+' 月',r);
    put('weekday','周'+r.weekday,r);
    for(const c of r.countries){
      put('region',c,r);put('cross',c+' · '+r.decade,r);
      if(r.watch===year)put('nowRegion',c,r);
      for(const genre of r.genres)put('pair',c+' · '+genre,r);
    }
    for(const g of r.genres){put('genre',g,r);if(r.watch===year)put('now',g,r)}
    if(r.comment)for(const t of terms)if(r.comment.includes(t))put('words',t,r);
  }
  for(const [dim,m] of Object.entries(groups)){
    for(const [k,rs] of m)m.set(k,{...measure(rs,k),dim});
    if(!m.size)delete dimensions[dim];
  }
  const many=(a,b)=>b.n-a.n||b.rated-a.rated;
  const list=dim=>Array.from(groups[dim].values()).sort(many);
  const item=(dim,k)=>groups[dim].get(String(k));
  const ratingSort=(k)=>(a,b)=>(b[k]??-1)-(a[k]??-1)||many(a,b);
  const eligible=(dim,need=2,max=50)=>{
    const options=list(dim).filter(g=>g.label!=='未知');
    for(const n of [50,30,20,10,5,3,2,1]){
      if(n>max)continue;
      const rs=options.filter(g=>g.rated>=n);
      if(rs.length>=need)return {min:n,items:rs};
    }
    return {min:0,items:[]};
  };
  const all=item('all','全部'),rated=all.rated;
  const thisYear=item('watch',year)||measure([],String(year));
  const before=measure(rows.filter(r=>r.watch<year));
  const narrative=input.notes||{};
  const art=input.art||{};
  ensure(typeof narrative==='object'&&!Array.isArray(narrative),'编辑文件格式无效。');
  for(const [id,credit] of Object.entries(art)){
    const f=credit.focus||[.5,.42];
    ensure(Array.isArray(f)&&f.length===2&&f.every(n=>Number.isFinite(n)&&n>=0&&n<=1),'图片焦点需为 0–1 的两个数。');
    ensure(book.has(id),'配图对应的作品不在本次记录里。');
  }
  const hasPic=r=>r&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(art[r.id]?.data||'');
  if(narrative.cover)ensure(hasPic(book.get(String(narrative.cover))),'请提供指定封面的本地图片。');
  const withPic=rows.filter(hasPic);
  const top=rs=>[...rs].sort((a,b)=>(b.star||0)-(a.star||0)||Number(Boolean(b.comment))-Number(Boolean(a.comment)))[0];
  const liked=rs=>rs.filter(r=>r.star>=4);
  const disliked=rs=>rs.filter(r=>r.star&&r.star<=2);
  const median=rs=>{
    const c=rs.filter(r=>r.comment).map(r=>Array.from(r.comment).length).sort((a,b)=>a-b);
    return c.length?(c[Math.floor((c.length-1)/2)]+c[Math.floor(c.length/2)])/2:null;
  };
  const dateTitle=rows.at(-1).watch===rows[0].watch?String(rows[0].watch):rows.at(-1).watch+' — '+rows[0].watch;
  const C={white:'#f8fafc',ink:'#152f35',copy:'#304348',secondary:'#455e64',blue:'#195e68',high:'#09665b',low:'#a33e3c',
           grey:'#2849492b',mist:'#b5d7ee',base:'#ffffff',dark:'#0b1b2a',black:'#101d29',red:'#c95e48',bar:'#32817a'};
  const width=s=>Array.from(s).reduce((sum,c)=>sum+(/[ \t]/.test(c)?.32:/[a-zA-Z0-9,.'":()%-]/.test(c)?.59:1),0);
  function cut(value,w){
    if(width(value)<=w)return value;
    let result='';
    for(const c of value){if(width(result+c)>w-1)break;result+=c}
    return result+'…';
  }
  const short=(r,max=12)=>'《'+cut(r.title,max)+'》';
  const clean=(s,w)=>cut(text(s),w);
  const phrase=(r,lim=29)=>{
    if(!r?.comment)return '';
    const raw=r.comment;
    if(width(raw)<=lim)return '“'+raw+'”';
    const part=raw.split(/(?<=[。！？，！？!?])/u).find(t=>width(t)>=6&&width(t)<=lim);
    if(part)return '“'+part.trim()+'”';
    return '“'+cut(raw,lim)+'”';
  };
  const groupTitle=g=>g.dim==='watch'?g.label+' 年':g.dim==='decade'&&g.label!=='未知'?g.label+' 年代':g.label;
  const cards=[];
  const deck={
    page(label,dark=false){
      const p={label,dark,bg:dark?C.dark:C.base,nodes:[]};
      cards.push(p);
      const push=node=>{p.nodes.push(node);return node};
      const color=dark?C.white:C.ink;
      const api={
        t(x,y,words,size=18,weight=450,fill=color,w=368-x,align='left',lines=1,lead=1.48){
          if(!words)return;
          return push({k:'text',x,y,s:String(words),size,weight,fill,w,align,lines,lead});
        },
        heading(s,y=16,size=31){return api.t(22,y,s,size,750,color,346,'left',2,1.27)},
        coast(x,y,w,h){push({k:'coast',x,y,w,h,r:7})},
        globe(y){p.globe=y},
        portrait(pose){p.portrait=pose},
        body(y,s,lines=2,size=17.4,weight=440){return api.t(22,y,s,size,weight,dark?C.white:C.copy,346,'left',lines,1.54)},
        box(x,y,w,h,fill,r=0){return push({k:'box',x,y,w,h,fill,r})},
        divider(y){return api.box(22,y,346,1,dark?'#304556':C.grey)},
        hit(g,x,y,w,h,band='all'){
          if(!g?.dim)return;
          return push({k:'hit',x,y,w,h,dim:g.dim,label:g.label,band});
        },
        pic(r,x,y,w,h,fade=false,radius=9){
          if(!hasPic(r))return false;
          push({k:'photo',id:r.id,x,y,w,h,r:radius,fade,focus:art[r.id].focus||[.5,.42]});
          return true;
        },
        line(y,g,idx,scale=1){
          const h=34*scale;
          const values=[clean(g.label,6),num(g.n),avg(g),pc(g.high,g.rated),pc(g.low,g.rated)];
          values.forEach((s,i)=>api.t([22,112,168,229,302][i],y+(h-16)/2,s,i?16.2:16.3,i===2?650:510,[C.ink,C.secondary,C.ink,C.high,C.low][i],[92,47,52,63,66][i],i?'right':'left'));
          api.divider(y+h);
          api.hit(g,17,y,356,h);
        },
        table(y,head,data,h=38){
          [head,'部数','均分','4–5 星','1–2 星'].forEach((s,i)=>api.t([22,112,168,229,302][i],y,s,14.4,530,C.secondary,[88,47,52,63,66][i],i?'right':'left'));
          api.divider(y+25);
          data.forEach((g,i)=>api.line(y+25+i*h,g,i,h/34));
          return y+25+data.length*h;
        },
        detail(r,x,y,w,h){push({k:'detail',id:r.id,x,y,w,h})},
        quote(r,y,h=144){
          if(!r)return;
          const picture=hasPic(r),wid=picture?104:0;
          if(picture)api.pic(r,22,y,90,h);
          const left=22+wid,w=368-left;
          api.t(left,y+4,short(r,12),18.3,650,color,w);
          api.t(left,y+37,r.date+(r.star?'　'+r.star+' 星':'　未评分'),15.4,530,dark?C.mist:C.secondary,w);
          if(r.comment)api.t(left,y+68,phrase(r,Math.floor((w/16.5-1)*Math.floor((h-63)/24))-1),16.4,470,color,w,'left',Math.max(1,Math.floor((h-63)/24)),1.45);
          else if(r.genres.length)api.t(left,y+69,r.genres.join(' · '),16.4,450,color,w,'left',2);
          push({k:'detail',id:r.id,x:left,y,w,h});
        },
        strip(rs,y,h,n=3){
          rs=unique(rs.filter(hasPic)).slice(0,n);
          if(!rs.length)return false;
          const w=(346-(rs.length-1)*8)/rs.length;
          rs.forEach((r,i)=>api.pic(r,22+i*(w+8),y,w,h,false,7));
          return true;
        },
        point(y,head,body,ids){
          api.box(22,y+2,4,20,C.red,2);
          api.t(35,y,head,19.1,650,color,332);
          api.body(y+35,body,3,17);
          if(ids.length)push({k:'evidence',ids:unique(ids),label:head,x:19,y:y-4,w:352,h:124});
        },
      };
      return api;
    }
  };
  const bestWithQuote=rs=>top(rs.filter(r=>r.comment))||top(rs);
  const old=rows.at(-1),recent=rows[0],years=list('watch');
  const used=new Set();
  const choosePic=rs=>rs.filter(r=>hasPic(r)&&!used.has(r.id)).sort((a,b)=>(b.star||0)-(a.star||0))[0];
  function galleryOrQuote(p,rs,y,h=153){
    const available=rs.filter(r=>hasPic(r)&&!used.has(r.id));
    if(available.length){
      const picks=available.slice(0,3);
      p.strip(picks,y,h);
      picks.forEach(r=>used.add(r.id));
    }else{
      const pick=bestWithQuote(rs.filter(r=>!used.has(r.id)));
      if(pick){p.quote(pick,y,h);used.add(pick.id)}
    }
  }

  // First page and the requested calendar year. The latter never silently rolls back.
  {
    const p=deck.page('你的观影记录');
    const cover=book.get(String(narrative.cover))||top(withPic.filter(r=>art[r.id].wide))||top(withPic);
    if(hasPic(cover)){
      p.pic(cover,22,222,346,242,false,7);
      used.add(cover.id);
    }else{
      p.coast(22,222,346,242);
    }
    p.t(23,27,dateTitle,19,540,C.high);
    p.t(22,67,clean(name,9)+'的',42,750,C.ink);
    p.t(22,126,years.length===10&&recent.watch-old.watch===9?'观影十年':years.length>1?'观影这几年':'年度观影记',53,800,C.ink);
    p.t(21,495,num(rows.length)+' 部作品',48,740,C.ink);
    p.t(22,581,all.comments?'在豆瓣写下 '+num(all.comments)+' 条短评。':'在 '+num(new Set(rows.map(r=>r.date)).size)+' 个日子里留下了标记。',18.5,450,C.copy);
    p.t(22,616,all.rated?'有 '+num(all.stars[5])+' 次，你点亮了第五颗星。':'这次从日期和选片说起。',18.5,450,C.copy);
    p.hit(all,18,490,352,164);
  }

  function preference(){
    const candidates=[];
    const min=thisYear.n>=80?10:thisYear.n>=24?5:3;
    for(const dim of ['now','nowRegion']){
      for(const g of list(dim)){
        if(g.rated<min)continue;
        const allTime=item(dim==='now'?'genre':'region',g.label);
        const prev=measure(allTime.rows.filter(r=>r.watch<year),g.label);
        if(prev.rated<min||before.n<min)continue;
        const delta=g.mean-prev.mean, change=g.n/thisYear.n-prev.n/before.n;
        const weight=Math.abs(delta)*Math.sqrt(g.rated/(g.rated+8));
        candidates.push({g,prev,delta,change,weight,dim});
      }
    }
    if(narrative.preference) {
      const requested=candidates.find(c=>c.g.label===narrative.preference);
      const examples=candidates.slice(0,8).map(c=>c.g.label);
      ensure(requested,'这一组在 '+year+' 年与此前各年都需至少 '+min+' 部有评分。'+
             (examples.length?'可选 '+examples.join('、')+'。':'请省略 preference，改看当年标记。'));
      return requested;
    }
    const contrasting=candidates.filter(c=>c.change*c.delta<0 && Math.abs(c.change)>.04 && Math.abs(c.delta)>=.25);
    const warmer=contrasting.filter(c=>c.delta>0);
    const pool=warmer.length?warmer:contrasting.length?contrasting:candidates;
    return pool.sort((a,b)=>(b.weight+Math.abs(b.change))-(a.weight+Math.abs(a.change)))[0];
  }
  const pref=preference();
  {
    const p=deck.page(year+' 年的偏爱');
    if(!thisYear.n){
      p.heading(year+' 年，\n这页还留着。');
      p.body(125,'可读记录里没有这一年的标记。最近一次留下记录，是 '+recent.date+'。',3);
      p.quote(recent,254,174);
      const last=item('watch',recent.watch);
      p.divider(464);
      p.body(504,'最近有记录的 '+recent.watch+' 年，你一共标了 '+last.n+' 部。'+(last.rated?'其中 '+last.high+' 部拿到了四星或五星。':''),3);
      p.hit(last,17,491,356,130);
    }else if(pref){
      const {g,prev,delta,change,dim}=pref;
      const noun=g.label+(dim==='now'?(/片$|秀$|脱口秀|歌舞剧|舞台艺术/.test(g.label)?'':'片'):'作品');
      const move=change<0?'占比降了':'占比升了';
      const word=delta<0?'均分更低':'均分更高';
      const contrast=change*delta<0?'，但':'，且';
      const title=year+' 年，'+noun+'\n'+(Math.abs(delta)<.1?'均分与此前相近。':
        Math.abs(change)<.01?'你平均给了 '+avg(g)+' 星。':move+contrast+word+'。');
      p.heading(title,16,29.4);
      p.body(114,'这一年标记了 '+thisYear.n+' 部，写下 '+thisYear.comments+' 条短评。'+noun+'有 '+g.n+' 部，'+g.high+' 部拿到四星或五星。',3,17.3);
      p.hit(thisYear,18,107,354,83);
      ['','此前各年',year+' 年'].forEach((t,j)=>p.t([22,139,268][j],205,t,15.4,560,C.secondary,[116,96,98][j],'right'));
      [['占全部标记',pc(prev.n,before.n),pc(g.n,thisYear.n)],['个人均分',avg(prev)+' 星',avg(g)+' 星']].forEach(([x,a,b],i)=>{
        const y=245+44*i;
        p.divider(y-12);p.t(22,y,x,17,530);p.t(136,y,a,18,550,C.copy,99,'right');p.t(258,y,b,18.6,660,C.blue,108,'right');
      });
      p.divider(321);
      p.hit(g,18,225,354,99);
      const s=[...g.rows].sort((a,b)=>Number(Boolean(b.comment))-Number(Boolean(a.comment))||
        Number(Boolean(hasPic(b)))-Number(Boolean(hasPic(a)))||(b.star||0)-(a.star||0));
      const second=s.find((r,i)=>i>0&&r.comment!==s[0].comment);
      const chosen=[s[0],second||{...s[1],comment:''}];
      chosen.forEach((r,i)=>{
        const y=344+i*158;
        if(hasPic(r)&&art[r.id].wide&&r.comment){
          p.pic(r,22,y,346,144,'bottom',9);
          p.t(34,y+71,short(r,12)+(r.star?'  '+r.star+' 星':''),16.4,600,C.white,320);
          p.t(34,y+102,phrase(r,17),16.6,520,C.white,320);
        }else p.quote(r,y,144);
      });
    }else{
      p.heading(year+' 年，你标记了\n'+num(thisYear.n)+' 部作品。');
      const hot=Array.from({length:12},(_,i)=>thisYear.rows.filter(r=>r.month===i+1).length);
      const peak=Math.max(...hot);
      const months=hot.map((n,i)=>n===peak?(i+1)+' 月':'').filter(Boolean);
      p.body(119,'这一年写了 '+thisYear.comments+' 条短评。'+(thisYear.rated?'已评分的 '+thisYear.rated+' 部，均分 '+avg(thisYear)+' 星。':'这一年的标记没有星级。'),3);
      hot.forEach((n,i)=>{
        const h=n/peak*108;
        if(n)p.box(25+i*29,319-h,20,h,n===peak?C.high:'#aec9d9',4);
        p.t(21+i*29,332,String(i+1),14.6,540,C.secondary,28,'center');
      });
      p.body(387,months.length===12?'每个月都有 '+peak+' 条标记。':months.slice(0,3).join('、')+(months.length>3?'等月份':'')+'标记最多，单月 '+peak+' 部。',2);
      p.hit(thisYear,15,112,360,327);
      p.quote(bestWithQuote(thisYear.rows),474,174);
    }
  }
  {
    const p=deck.page('你的评分习惯');
    const max=Math.max(...all.stars.slice(1));
    const fav=[5,4,3,2,1].filter(s=>all.stars[s]===max);
    p.heading(!rated?'你只标记了看过。':fav.length===1?'最常给的是 '+fav[0]+' 星。':fav.join('、')+' 星一样多。');
    if(rated){
      p.body(84,'你给 '+num(rated)+' 部打了分，均分 '+avg(all)+' 星。四五星有 '+num(all.high)+' 部，一二星有 '+num(all.low)+' 部。'+(all.stars[0]?'另有 '+all.stars[0]+' 部未评分。':''),3,17);
      for(let i=0;i<5;i++){
        const star=5-i,n=all.stars[star],y=189+i*42;
        p.t(22,y,star+' 星',17,540);p.box(67,y+4,165,12,C.grey,5);
        if(n)p.box(67,y+4,165*n/max,12,star>=4?C.bar:star===3?'#91a3b5':C.red,5);
        p.t(232,y,num(n),17,620,C.ink,61,'right');
        p.t(296,y,pc(n,rated),15.6,510,C.secondary,71,'right');p.hit(all,18,y-11,354,42,String(star));
      }
      const a=median(liked(rows)),b=median(disliked(rows));
      const remark=a!==null&&b!==null?'有短评的作品里，高分那组的字数中位数是 '+a+'，低分那组是 '+b+'。':'你给 '+pc(all.high,rated)+' 的已评分作品打了四星或五星。';
      p.body(416,remark,3,17.3);
      p.quote(bestWithQuote(liked(rows))||bestWithQuote(rows),504,147);
    }else{
      p.body(97,'这份记录里没有星级。能读到的是你在什么日子停了一下，和留下的 '+all.comments+' 条短评。',3);
      p.quote(recent,240,160);
      if(recent!==old)p.quote(old,430,166);
    }
  }
  if(years.length>=2){
    const p=deck.page('每年看过多少');
    const most=years[0], eligibleYears=years.filter(g=>g.rated>=Math.min(10,Math.max(1,Math.floor(rated/years.length/2))));
    const best=eligibleYears.sort(ratingSort('mean'))[0];
    p.heading(most.label+' 年，\n你标了 '+most.n+' 部。');
    const sequence=[...years].sort((a,b)=>Number(a.label)-Number(b.label));
    const selected=sequence.length<=10?sequence:unique([most,best,...sequence.slice(-8)].filter(Boolean)).sort((a,b)=>Number(a.label)-Number(b.label));
    p.body(114,(best&&eligibleYears.length>1?best.label+' 年的均分达到 '+avg(best)+' 星，拿到五星的有 '+best.stars[5]+' 部。':'从 '+old.watch+' 到 '+recent.watch+'，共有 '+years.length+' 个年份留下记录。')+(sequence.length>10?'这里选取近年和有代表性的年份。':''),3,17);
    p.t(22,204,'标记年',15,550,C.secondary);p.t(250,204,'部数',15,550,C.secondary,46,'right');p.t(312,204,'均分',15,550,C.secondary,55,'right');p.divider(231);
    const gap=Math.min(54,413/selected.length);
    selected.forEach((g,i)=>{
      const y=246+i*gap;
      p.t(22,y,g.label,17.3,570);
      p.box(91,y+3,145*g.n/most.n,14,g===most?C.bar:'#b4cbd8',4);
      p.t(236,y,num(g.n),17,620,C.ink,60,'right');
      p.t(300,y,avg(g),17.2,630,g===best?C.high:C.ink,68,'right');p.hit(g,16,y-10,358,gap);
    });
    if(selected.length<=4)galleryOrQuote(p,most.rows,493,151);
  }
  if(rows.length>=3){
    const p=deck.page('几次特别的标记');
    const saved=rows.slice().reverse().filter(r=>/第\s*[1-9][0-9,，]*\s*部|纪念.{0,6}[0-9]{2,}/.test(r.comment));
    const chosen=saved.length>=3?[saved[0],saved[Math.floor(saved.length/2)],saved.at(-1)]:[old,rows[Math.floor(rows.length/2)],recent];
    p.heading(saved.length>=3?'你特意记下的数字。':'从第一条到最近一条。',16,29);
    p.body(86,saved.length>=3?'有时候，你连这是第几部都要写进短评。':old.date+' 到 '+recent.date+'，把开头、中间和最近的标记并排放在一起。',2,17.4);
    chosen.forEach((r,i)=>{const y=169+i*163;p.quote(r,y,142);if(i<2)p.divider(y+152)});
  }

  const ranking=dim=>{
    const tallies=list(dim).filter(g=>g.label!=='未知');
    if(!tallies.length)return;
    const p=deck.page(({region:'地区',decade:'上映年代',genre:'类型'})[dim]+'与评分');
    const {min,items}=eligible(dim);
    const high=items.slice().sort(ratingSort('highRate'))[0];
    const low=items.slice().sort(ratingSort('lowRate')).find(g=>g!==high);
    const big=tallies[0];
    const lead=high&&high.high&&min>=3?high:big;
    const geo=dim==='region',era=dim==='decade';
    const label=groupTitle(lead);
    const most=lead===big;
    const name=era?'年代':geo?'地区':'类型';
    let summary;
    if(lead.rated&&lead.high){
      p.heading(clean(label,12)+'，\n'+lead.high+' 部拿到四星或五星。',15,28);
      const a=groupTitle(big);
      summary=(most?'你标记了 '+big.n+' 部'+clean(a,10)+'作品。':'看得最多的是'+clean(a,9)+'，共 '+big.n+' 部。')+
        (min>=3&&lead===high?'在至少 '+min+' 部有评分的组里，'+clean(label,10)+'的高分率排在最前。':'其中已评分 '+lead.rated+' 部，均分 '+avg(lead)+' 星。');
    }else{
      p.heading(clean(groupTitle(big),10)+'，\n一共 '+big.n+' 部。',16,30);
      summary='能辨认出 '+tallies.length+' 个'+name+'标签。'+(era?'按影片上映或剧集首播的年代排列。':'同一部作品可以带多个标签，各组分别统计。');
    }
    p.body(111,summary,3,16.7);
    const topRows=unique([lead,low,...tallies].filter(Boolean)).slice(0,era?6:7);
    if(era)topRows.sort((a,b)=>a.label.localeCompare(b.label));
    else topRows.sort(many);
    const end=p.table(geo?195:206,name,topRows,geo?33:36);
    if(geo){
      const note=low?.low&&min>=3&&low.lowRate>lead.lowRate
        ? clean(groupTitle(low),9)+'有 '+num(low.rated)+' 部打过分，'+num(low.low)+' 部得一两星。'
        : '合拍作品在每个相关地区各记一次。';
      p.body(end+13,note,2,16.2);
      p.globe(end+68);
      return;
    }
    const avail=lead.rows.filter(hasPic);
    if(avail.length&&topRows.length<=5){
      p.strip(avail,end+20,Math.min(199,644-end-20));
    }else if(low?.low&&min>=3&&low.lowRate>lead.lowRate){
      const line=clean(groupTitle(low),9)+'这一组，'+low.rated+' 部打过分，'+low.low+' 部只得一两星。';
      p.body(end+21,line,2,17,550);
      if(topRows.length<7)galleryOrQuote(p,low.rows,end+90,Math.min(147,660-end-90));
      else if(!era)p.body(end+95,'每部作品可以属于多个类型。',2,16);
    }else if(end<=492)galleryOrQuote(p,lead.rows,end+20,Math.min(160,656-end-20));
  };
  ranking('region');
  ranking('decade');
  if(list('cross').length>1){
    const p=deck.page('地区与年代');
    const values=list('cross').filter(g=>!g.label.endsWith(' · 未知'));
    const group=values.slice().sort(ratingSort('low'))[0];
    const hasLow=group?.low;
    const focus=hasLow?group:values[0]||list('cross')[0];
    const [region,dec]=focus.label.split(' · ');
    const label=clean(region,8)+(dec==='未知'?'':'的 '+dec+' 年代');
    p.heading(hasLow?'你的低分里，'+pc(focus.low,all.low)+'\n在同一格。':'把地区和年代放在一起。',16,29);
    p.body(110,hasLow?'一共 '+num(all.low)+' 个低分。'+label+'拿走 '+focus.low+' 个，这一组共有 '+focus.n+' 部。':label+'共有 '+focus.n+' 条记录。每格显示你给出的个人均分。',3,17.2);
    const cs=unique([region,...list('region').map(g=>g.label)]).slice(0,4);
    const ds=unique([dec,...list('decade').filter(g=>g.label!=='未知').map(g=>g.label)]).slice(0,4).sort();
    const pitch=263/ds.length;
    p.t(22,204,'均分',15,530,C.secondary);
    cs.forEach((s,i)=>p.t(22,240+i*44,clean(s,5),15.5,570,C.ink,75));
    ds.forEach((s,j)=>{
      const x=105+pitch*j;
      p.t(x,203,s,16,540,C.secondary,pitch-5,'center');
      cs.forEach((c,i)=>{
        const g=item('cross',c+' · '+s),y=229+i*44;
        const bg=g===focus?hasLow?C.low:C.high:g?.rated?(g.mean>=4?'#b8d8d6':g.mean>=3.5?'#dcebee':g.mean<3?'#f0dce1':'#e2e9f2'):'#e9edf2';
        p.box(x,y,pitch-5,38,bg,6);p.t(x,y+10,avg(g),16.5,630,g===focus?C.white:C.ink,pitch-5,'center');
        p.hit(g,x-1,y-2,pitch-3,42);
      });
    });
    const peers=values.filter(a=>a.label.startsWith(region+' · ')&&a.rated>=Math.min(10,Math.max(2,focus.rated))&&a!==focus).sort(ratingSort('mean'));
    const other=peers[0],noteY=244+44*cs.length;
    const counter=bestWithQuote(liked(focus.rows))||bestWithQuote(focus.rows);
    const summary=(other&&focus.rated?clean(region,7)+'的 '+other.label.split(' · ')[1]+' 年代作品，均分是 '+avg(other)+' 星。':'这组有 '+focus.rated+' 部留下评分。')+
        (hasLow&&focus.high?'低分集中的这一格，也有 '+focus.high+' 部高分。':'');
    p.body(noteY,summary,3,16.8);
    p.quote(counter,Math.min(512,noteY+90),143);
  }
  ranking('genre');
  const pair=eligible('pair');
  if(pair.items.length>=2&&pair.min>=3&&all.rated){
    const p=deck.page('什么组合最合意');
    const hi=pair.items.slice().sort(ratingSort('highRate'))[0];
    const rankedLow=pair.items.slice().sort(ratingSort('lowRate'));
    const lo=rankedLow.find(g=>g!==hi);
    const distinct=lo.lowRate===rankedLow[0].lowRate&&lo.low>0&&hi.high>0;
    p.heading(distinct?'最常给高分和低分的，\n各是哪一组？':'两种选片，两种分数。',16,28);
    p.body(116,'把地区和类型配对，有 '+pair.items.length+' 组至少打过 '+pair.min+' 次分。合拍片会出现在多个组合里。',3,17);
    [hi,lo].forEach((g,i)=>{
      const x=i?204:22,k=i?'low':'high',clr=i?C.low:C.high;
      p.t(x,218,clean(g.label,10),17.4,620,C.ink,167);
      p.t(x,258,pc(g[k],g.rated),33,680,clr,165);
      p.t(x,311,g[k]+' / '+g.rated+' 部'+(i?'低分':'高分'),16.5,520,clr,167);
      p.hit(g,x,202,167,140,g[k]?k:'all');
    });
    p.divider(362);
    const counter=bestWithQuote(liked(lo.rows));
    const r=counter||bestWithQuote(disliked(lo.rows))||top(lo.rows);
    p.body(391,counter?'这组也有 '+lo.high+' 部拿到高分。翻到'+short(counter,9)+'，你给了 '+counter.star+' 星。':'回到这组作品中，你给'+short(r,9)+(r.star?'打了 '+r.star+' 星。':'留下一条标记。'),3);
    p.quote(r,489,159);
  }else if(rows.length>4){
    const p=deck.page('哪几个月最热闹');
    const months=list('month');
    p.heading(months[0].label+'，\n你标了 '+months[0].n+' 部。');
    p.body(125,'把不同年份的同一个月加在一起，能看到你留下标记的节奏。',3);
    const end=p.table(229,'月份',months.slice(0,7),39);
    if(end<=475)galleryOrQuote(p,months[0].rows,end+26,145);
  }
  {
    const said=rows.filter(r=>r.comment);
    const explicit=narrative.pair;
    if(explicit){
      ensure(Array.isArray(explicit)&&explicit.length===2&&String(explicit[0].id)!==String(explicit[1].id),'两段对读需要两部不同的作品。');
      for(const x of explicit)ensure(typeof x.quote==='string'&&x.quote.trim()&&width(x.quote)<=30&&book.get(String(x.id))?.comment.includes(x.quote),'引用须为对应短评中连续出现的原文，限 30 字。');
    }
    let left=bestWithQuote(said.filter(r=>hasPic(r)))||bestWithQuote(said);
    let right=said.filter(r=>r!==left&&r.comment!==left.comment).sort((a,b)=>Number(b.date===left?.date)-Number(a.date===left?.date)||Number(hasPic(b))-Number(hasPic(a))||(a.star||3)-(b.star||3))[0];
    if(explicit)[left,right]=explicit.map(x=>book.get(String(x.id)));
    if(left&&right){
      const p=deck.page('两段原话');
      const same=left.date===right.date;
      p.heading(narrative.pairTitle||(same?'同一天，两段短评。':'两部作品，两段原话。'),16,29);
      p.body(106,same?left.date+'，你在这两部作品旁写下这些话。':'从 '+num(said.length)+' 条短评里，读两段你自己的话。',2,17);
      [left,right].forEach((r,i)=>{
        const y=185+i*235;
        const image=hasPic(r);
        const q=explicit?'“'+explicit[i].quote+'”':phrase(r,image?29:72);
        if(image){
          p.pic(r,22,y,346,208,'bottom',9);
          p.t(34,y+104,short(r)+(r.star?'  '+r.star+' 星':''),16.2,520,C.white,321);
          p.t(34,y+137,q,19,620,C.white,320,'left',2,1.38);
        }else{
          p.t(22,y,short(r)+(r.star?'  '+r.star+' 星':''),18.6,600,C.high);
          p.t(22,y+40,q,19.3,510,C.ink,346,'left',5,1.45);
          p.divider(y+201);
          p.detail(r,22,y,346,196);
        }
      });
    }else if(said.length){
      const p=deck.page('你留下的那句话');
      p.heading('你留下的那句话');
      p.quote(said[0],110,340);
    }
  }

  // The editor may replace the automatic reading with six evidence-linked observations.
  const notes=[];
  const idea=(title,body,ids)=>notes.push({title,body,ids:ids.filter(Boolean).map(r=>r.id)});
  const say=rows.filter(r=>r.comment);
  const again=say.filter(r=>/重看|再看|重温|二刷|重映|三刷/.test(r.comment));
  const letters=say.filter(r=>/想起|记得|小时候|那时候|从前|回忆|小学|高中/.test(r.comment));
  const sound=say.filter(r=>/音乐|配乐|琴声|旋律|民谣|原声|插曲|乐队|唱片/.test(r.comment));
  const seen=say.filter(r=>/镜头|光影|画面|取景|长镜头|调度|构图|布景|摄影/.test(r.comment));
  const friends=say.filter(r=>/一起看|和朋友|陪我|和爸|和妈|和家人|带娃/.test(r.comment));
  const five=rows.filter(r=>r.star===5);
  const quiet=liked(say).filter(r=>/克制|平淡|含蓄|细腻|安静|日常|平静|朴素|生活流/.test(r.comment));
  const craft=say.filter(r=>r.star&&r.star<=2&&/刻意|煽情|用力|尴尬|做作|套路|生硬/.test(r.comment));
  const walk=say.filter(r=>/旅行|街道|城市|故乡|小镇|家乡|海边|故里/.test(r.comment));
  if(again.length)idea('你愿意再看一次。','翻到'+short(again[0],8)+'，你又提到了重看。你大概也想知道，上回坐在这里的自己，如今会在哪一幕停下来。',again);
  if(letters.length)idea('你偶尔会在银幕上遇见自己。','写'+short(letters[0],8)+'时，你把过去也写了进去。有些门平时关着，一段对白就能打开。',letters);
  if(quiet.length&&craft.length)idea('越想打动你，越要藏好用心。','你肯给'+short(quiet[0],8)+'时间，却在'+short(craft[0],8)+'里看见了用力的痕迹。也许你更喜欢自己察觉的那一刻。',[quiet[0],craft[0]]);
  if(sound.length)idea('有些片，你是用耳朵记住的。','写'+short(sound[0],8)+'时，你提到了声音。我猜以后某天，那几秒旋律响起来，你还会记得当时坐在哪里。',sound);
  if(seen.length)idea('沉浸其中时，你也会往后退半步。','你在'+short(seen[0],8)+'旁记下了画面。一个故事吸引你，你还会想，看的人是怎么被带到这里的。',seen);
  if(friends.length)idea('你会给身边的人留一个位置。','在'+short(friends[0],8)+'的短评里，银幕外的人也入了镜。以后想起那一晚，你大概先记得谁坐在旁边。',friends);
  if(walk.length)idea('有些地方，你像是去过两次。','你在'+short(walk[0],8)+'里写到一处地方。灯亮以后，它可能还在你的记忆里多留了一会儿。',walk);
  if(five.length)idea('第五颗星，有你自己的理由。','你给了 '+five.length+' 部作品五星。以后有人想了解你，我猜从'+short(five[0],8)+'问起，会比问你喜欢哪一类更有意思。',five);
  if(list('genre').length>=3){
    const a=list('genre')[0];
    idea('你有一条熟悉的回家路。','你偶尔换口味，也一次次回到'+a.label+'。'+num(a.n)+' 次选择里，可能藏着一种你始终觉得亲切的情绪。',a.rows);
  }
  const aged=item('age','20 年及以上');
  if(aged?.n)idea('你和老故事之间，隔着刚好的时间。','你标记'+short(aged.rows[0],8)+'时，离它问世至少有二十年。晚一点遇见，有时恰好能看懂。',aged.rows);
  if(say.length>0){
    const longest=[...say].sort((a,b)=>b.comment.length-a.comment.length)[0];
    idea('你愿意替散场多留一会儿。','写得最长的那次是'+short(longest,8)+'，留下了 '+Array.from(longest.comment).length+' 个字符。我猜你有时也得说出来，才知道自己在意什么。',[longest]);
  }
  if(years.length>=2)idea('你有自己的纪念册。','从 '+old.watch+' 年的'+short(old,6)+'翻到 '+recent.watch+' 年的'+short(recent,6)+'，有些日子只要念出片名，就有了画面。',[old,recent]);
  if(rows.length>=3&&all.rated>=2&&rows.some(r=>r.star&&r.star<=2))idea('你愿意把失望也记下来。','你给 '+all.low+' 部作品打过一两星。多年后再看，你可能更容易从这些失望里，看懂自己当初在期待什么。',disliked(rows));
  if(rows.length>=2)idea('有些日子，多了一个记号。',recent.date+' 的日历旁，留着'+short(recent,9)+'。也许有一天，你会顺着它想起那天回去的路。',[recent]);
  if(!notes.length)idea('第一条记录，给了这部作品。',short(recent,10)+'留下了日期。关于你的口味，等多几部再猜。',[recent]);
  const checks=(value,ids)=>{
    const quotes=String(value).matchAll(/“([^”]*)”/g);
    for(const m of quotes)ensure(m[1]&&ids.some(id=>book.get(id).comment.includes(m[1])),'洞察里的引文必须出现在所列作品的短评中。');
  };
  let points=notes.slice(0,6);
  if(narrative.points){
    ensure(Array.isArray(narrative.points)&&narrative.points.length>0&&narrative.points.length<=6,'请给出 1–6 条有依据的洞察。');
    points=narrative.points.map(p=>{
      ensure(Array.isArray(p.ids)&&p.ids.length&&p.ids.every(id=>book.has(String(id))),'洞察必须关联本次记录中的条目编号。');
      const ids=p.ids.map(String),title=text(p.title),body=text(p.body);
      ensure(title&&body&&width(title)<=18&&width(body)<=58,'标题控制在 18 个汉字内，正文控制在 58 个汉字内。');
      checks(title+' '+body,ids);
      return {title,body,ids};
    });
  }
  for(let i=0;i<points.length;i+=3){
    const chunk=points.slice(i,i+3),label=i?'对你的猜测':'我眼里的你';
    const p=deck.page(label);
    p.heading(label,19,33);
    p.portrait(i?'summit':'terrace');
    const related=unique(chunk.flatMap(note=>note.ids.map(id=>book.get(id))));
    const have=related.filter(hasPic);
    const art=choosePic(have)||have[0];
    if(art){
      used.add(art.id);
      if(input.art[art.id].wide)p.pic(art,265,8,103,58);
      else p.pic(art,322,6,46,64);
    }
    const step=chunk.length===3?134:170;
    const top=chunk.length===3?100:chunk.length===2?126:168;
    chunk.forEach((note,j)=>p.point(top+j*step,note.title,note.body,note.ids));
  }
  function defaultLetter(){
    const paras=[];
    if(rows.length>=2&&old.date!==recent.date){
      paras.push('从 '+old.date+' 的'+short(old,8)+'到 '+recent.date+' 的'+short(recent,8)+'，你在豆瓣留下了 '+num(rows.length)+' 次标记'+(all.comments?'、'+num(all.comments)+' 条短评。':'。'));
    }else{
      paras.push(recent.date+'，你在豆瓣记下了'+short(recent,10)+'。很多长长的片单，都是从这样安静的一笔开始的。');
    }
    if(rated){
      const tail=all.low?'，也诚实地留过 '+num(all.low)+' 次一两星。':'，几乎把耐心都留给了值得的作品。';
      if(thisYear.n){
        paras.push(year+' 年你看了 '+num(thisYear.n)+' 部'+(pref?'，偏爱落在'+clean(pref.g.label,8):'')+'。全部打过分的作品均分 '+avg(all)+' 星，你点亮过 '+num(all.stars[5])+' 次五星'+tail);
      }else{
        paras.push('在打过分的 '+num(rated)+' 部作品里，你的均分停在 '+avg(all)+' 星，点亮过 '+num(all.stars[5])+' 次五星'+tail);
      }
    }else{
      paras.push('你没有用星级给作品排座次，只是把看过的日子'+(all.comments?'和当时的感受':'')+'安静留在条目旁边。');
    }
    if(say.length){
      paras.push(again.length?'你会在重看旧片时留意自己的变化。愿新的一年，银幕亮起时，仍有让你想在散场后多写几句的瞬间。':'那些散场后随手写下的短句，替你存住了当时的心情。愿新的一年，灯暗下去时，仍有让你舍不得快进的故事。');
    }else{
      paras.push('愿新的一年，银幕亮起时，仍有让你愿意停下来记上一笔的好故事。');
    }
    return {title:'给你的一封信',salutation:clean(name,12)+'：',paras,sign:'陪你翻完这本片单的人'};
  }
  function parseLetter(raw){
    if(raw===undefined||raw===null)return defaultLetter();
    let title='给你的一封信',salutation=clean(name,12)+'：',sign='陪你翻完这本片单的人',body=raw;
    if(typeof raw==='object'&&!Array.isArray(raw)){
      const extra=Object.keys(raw).filter(k=>!['title','salutation','body','sign'].includes(k));
      ensure(!extra.length,'信件仅支持 title、salutation、body 和 sign 字段。');
      if('title' in raw){title=text(raw.title);ensure(title&&width(title)<=14,'信件标题控制在 14 字内。')}
      if('salutation' in raw){salutation=text(raw.salutation);ensure(salutation&&width(salutation)<=20,'信件称呼控制在 20 字内。')}
      if('sign' in raw){sign=text(raw.sign);ensure(sign&&width(sign)<=22,'信件落款控制在 22 字内。')}
      body=raw.body;
    }
    let paras;
    if(typeof body==='string')paras=body.split(/\r?\n/).map(text).filter(Boolean);
    else if(Array.isArray(body)&&body.every(x=>typeof x==='string'))paras=body.map(text).filter(Boolean);
    else ensure(false,'信件正文须为字符串或段落数组。');
    const totalW=paras.reduce((s,p)=>s+width(p),0);
    ensure(paras.length>=1&&paras.length<=3&&paras.every(p=>width(p)<=120)&&totalW<=210,
           '信件请控制在 1–3 段、单段 120 字内、总计 210 字以内，保持一页简洁留白。');
    return {title,salutation,paras,sign};
  }
  const letter=parseLetter(narrative.letter);
  {
    const p=deck.page('给你的一封信');
    p.heading(letter.title,20,31);
    p.t(22,82,letter.salutation,18.2,620,C.ink,346);
    p.divider(114);
    const totalW=letter.paras.reduce((s,x)=>s+width(x),0);
    p.t(22,136,letter.paras.join('\n\n'),totalW>178?16.8:17.5,440,C.copy,346,'left',14,1.56);
    p.t(22,574,letter.sign,16.2,560,C.blue,346,'right');
    const stamp=year+' · 读自 '+num(rows.length)+' 部标记'+(all.comments?'与 '+num(all.comments)+' 条短评':'');
    p.t(22,604,stamp,14.6,470,C.secondary,346,'right');
  }
  const publicFacts=g=>({label:g.label,count:g.n,rated:g.rated,stars:g.stars,mean:g.mean,high:g.high,low:g.low});
  return {cards,rows,book,groups,dimensions,all,thisYear,coverage,art,year,name,points,letter,
          evidence:(ids,label)=>measure(ids.map(id=>book.get(id)),label),
          summary:{coverage,year,overall:publicFacts(all),annual:publicFacts(thisYear),
            preference:pref?{year:publicFacts(pref.g),previous:publicFacts(pref.prev)}:null}};
}

if(typeof module!=='undefined'&&module.exports)module.exports=prepareReview;
