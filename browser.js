/**
 * Single-page browser adapter. This function only reads the visible Douban movie grid.
 * In a browser agent, pass the body as a read-only DOM evaluation, then call
 * readDoubanGrid(document). Let the agent follow the *visible* next link.
 */
function readDoubanGrid(doc) {
  'use strict';
  const trim = s => String(s || '').replace(/\s+/g,' ').trim();
  const txt = (root, selector) => trim(root.querySelector(selector)?.textContent);
  const header = txt(doc,'h1').match(/^(.*?)看过的(?:影视|电影|作品|影片)\s*[（(]\s*([\d,]+)\s*[)）]/);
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
  return {name:header[1].trim() || '我',owner,total,start,page,pages,next:offset(nextHref),rows};
}
