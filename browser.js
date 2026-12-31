/**
 * Single-page browser adapter. This function only reads the visible Douban movie grid.
 * In a browser agent, pass the body as a read-only DOM evaluation, then call
 * readDoubanGrid(document). For a split page, read the SAME document again
 * at next_row. No navigation here. Save the full page, then wait 3.5–6 s.
 */
function readDoubanGrid(doc,rowStart) {
  'use strict';
  if(rowStart===undefined)rowStart=0;
  if(doc.readyState && doc.readyState!=='complete')
    throw new Error('请等当前页加载完成，留在本页，不要刷新。');
  const trim = s => String(s || '').replace(/\s+/g,' ').trim();
  const txt = (root, selector) => trim(root.querySelector(selector)?.textContent);
  const heading=txt(doc,'h1');
  const limit=/访问受限|异常请求|异常访问|访问异常|(?:访问|请求|操作)(?:过于|太)?频繁|登录豆瓣|请先登录|登录跳转|安全验证|访问验证|too many requests/i;
  const visible=el=>typeof el.getClientRects==='function' && el.getClientRects().length>0;
  const signIn=doc.querySelectorAll('form input[type=password]');
  const dialogs=Array.from(doc.querySelectorAll('[role=dialog]')).filter(visible);
  let leftMovie=false;
  if(doc.URL?.startsWith('http')){
    try{leftMovie=new URL(doc.URL).origin!=='https://movie.douban.com'}catch{leftMovie=true}
  }
  if (leftMovie ||
      [heading,txt(doc,'title')].some(s=>!s.includes('看过的')&&limit.test(s)) ||
      Array.from(signIn).some(visible) || dialogs.some(el=>limit.test(el.textContent)))
    throw new Error('已暂停，请本人处理登录或访问限制。不要自动刷新或重试。');
  const header = heading.match(/^(.*?)看过的(?:影视|电影|作品|影片)\s*[（(]\s*([\d,]+)\s*[)）]/);
  if (!header) throw new Error('未找到带总数的看过网格，请检查登录状态和页面。');
  const total = Number(header[2].replace(/,/g,''));
  const now = doc.querySelector('.paginator .thispage');
  const page = Number(now?.textContent || 1);
  const pages = Number(now?.getAttribute('data-total-page') || 1);
  const nextHref = doc.querySelector('.paginator .next a[href],.paginator [rel=next][href]')?.getAttribute('href');
  const previous = doc.querySelector('.paginator .prev a[href]')?.getAttribute('href');
  const collection = doc.querySelector('a[href$="/collect"],a[href$="/collect/"]')?.getAttribute('href');
  const getOwner = s => (s || '').match(/\/people\/([A-Za-z0-9_.-]+)\/collect/)?.[1] || '';
  const offset = s => {
    const m=(s || '').match(/[?&]start=(\d+)/);
    return m ? Number(m[1]) : null;
  };
  function checkUrl(raw){
    if(!raw)return;
    const link=new URL(raw,'https://movie.douban.com');
    const q=link.searchParams;
    const expected={sort:'time',mode:'grid',filter:'all',type:'all'};
    if(link.origin!=='https://movie.douban.com'||link.username||link.password||
       !/^\/people\/[A-Za-z0-9_.-]+\/collect\/?$/.test(link.pathname)||
       Object.entries(expected).some(([k,v])=>q.has(k)&&(q.get(k)!==v||q.getAll(k).length>1))||
       ['tag','rating','year','country','genre','date'].some(k=>q.get(k))||
       q.getAll('start').length>1||(q.has('start')&&!/^\d+$/.test(q.get('start'))))
      throw new Error('请在豆瓣电影的「看过」里清除筛选，按时间打开全部作品。');
  }
  if(doc.URL?.startsWith('http'))checkUrl(doc.URL);
  checkUrl(nextHref);
  checkUrl(previous);
  const owner = getOwner(collection) || getOwner(nextHref) || getOwner(previous) || getOwner(doc.URL);
  if ((nextHref && (getOwner(nextHref)!==owner || offset(nextHref)===null)) ||
      (previous && getOwner(previous)!==owner))
    throw new Error('后页链接和账号不匹配。');
  let start = getOwner(doc.URL) ? offset(doc.URL) : null;
  if (start===null && page===1) start=0;
  if (start===null && nextHref && page>1) start=offset(nextHref)*(page-1)/page;
  if (start===null && previous && page>2) start=offset(previous)*(page-1)/(page-2);
  if (start===null && page===2 && pages===2) start=15;
  const rows=Array.from(doc.querySelectorAll('.item.comment-item,.item[data-cid]'), card=>{
    const href=card.querySelector('.title a[href*="/subject/"],.pic a[href*="/subject/"]')?.getAttribute('href');
    const subject_id=(href || '').match(/\/subject\/(\d+)(?:\/|$|\?)/)?.[1];
    const watch_date=txt(card,'.date');
    const title=txt(card,'.title em') || txt(card,'.title a');
    const score=card.querySelector('.rating1-t,.rating2-t,.rating3-t,.rating4-t,.rating5-t')?.getAttribute('class')?.match(/(?:^|\s)rating([1-5])-t(?:\s|$)/);
    if (!subject_id || !title || !/^\d{4}-\d\d-\d\d$/.test(watch_date))
      throw new Error('有一条记录缺少编号、日期或片名，请检查网格。');
    const img=card.querySelector('.pic img');
    const src=img?.getAttribute('data-original') || img?.getAttribute('data-src') || img?.getAttribute('src') || '';
    const poster=/^https:\/\/img\d*\.doubanio\.com\/view\/photo\/[\w/-]+\/p\d+\.(jpg|jpeg|png|webp)$/.test(src)?src:'';
    const comment=card.querySelector('.comment');
    const lineBreaks=element=>Array.from(element.childNodes,c=>c.nodeName==='BR'?' ':c.nodeType===3?c.textContent:lineBreaks(c)).join('');
    return {subject_id,title,watch_date,rating:score?Number(score[1]):null,
            comment:comment?trim(lineBreaks(comment)):'',intro:txt(card,'.intro'),poster};
  });
  if (!rows.length && total>0 && !now) throw new Error('页面没有显示条目。');
  if ((page<pages)!==Boolean(nextHref)) throw new Error('页数与后页链接不一致。');
  if (!now && total>Math.max(15,rows.length)) throw new Error('检测到多页记录，缺少分页栏。');
  const meta={name:header[1].trim() || '我',owner,total,start,page,pages,next:offset(nextHref)};
  const whole={...meta,rows};
  // Offline HTML imports use an inert DocumentFragment without a tool transport.
  if(doc.nodeType===11)return whole;
  if(!Number.isInteger(rowStart)||rowStart<0||(rowStart>0&&rowStart>=rows.length))
    throw new Error('本页的行号不正确，未翻页。');
  const encoder=new TextEncoder();
  const fits=x=>encoder.encode(JSON.stringify(x)).byteLength<=8192;
  if(!rowStart&&fits(whole))return whole;
  // Never expose a partial page as a valid rows array.
  const part={...meta,subject_ids:rows.map(r=>r.subject_id),row_start:rowStart,part_rows:[],next_row:rowStart};
  for(let i=rowStart;i<rows.length;i++){
    const next=i+1<rows.length?i+1:null;
    if(!fits({...part,part_rows:[...part.part_rows,rows[i]],next_row:next}))break;
    part.part_rows.push(rows[i]);
    part.next_row=next;
  }
  if(!part.part_rows.length)throw new Error('单条记录过长，请在原页分字段保存，不要刷新或翻页。');
  return part;
}
