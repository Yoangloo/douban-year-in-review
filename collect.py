"""Read the visible Douban movie grid. No API keys, cookie import or write operations."""
from __future__ import annotations

import html
import json
import math
import random
import re
import sys
import time
from contextlib import contextmanager
from datetime import date
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.error import HTTPError, URLError

ROOT = 'https://movie.douban.com'
ASK = '请发你的豆瓣个人主页链接或豆瓣号。'
NAME = re.compile(r'[A-Za-z0-9_][A-Za-z0-9._-]{0,79}')
HOSTS = {'douban.com', 'www.douban.com', 'movie.douban.com', 'm.douban.com'}
MIN_DELAY = 3.5
MAX_DELAY = 6.0
HUMAN_TIMEOUT = 600
LOAD_TIMEOUT_MS = 60_000
GATE_HOSTS = {'accounts.douban.com', 'sec.douban.com'}
GATE_TITLE = re.compile(r'人机验证|安全验证|访问验证|验证码|访问受限|异常请求|异常访问|访问异常|(?:访问|请求|操作)(?:过于|太)?频繁|登录豆瓣|请先登录|captcha|too many requests',re.I)


class ReviewError(ValueError):
    """Actionable, non-secret error suitable for a chat or terminal."""


class AccessPause(ReviewError):
    """Stop this run. Only a user-initiated resume may issue another request."""
    def __init__(self,message,retry_at=None):
        self.retry_at=retry_at
        super().__init__(message)


def pause_after_save(delay=MIN_DELAY):
    """Only the caller that has finished writing the page starts the clock."""
    low=max(MIN_DELAY,delay)
    time.sleep(random.uniform(low,low+(MAX_DELAY-MIN_DELAY)))


def retry_deadline(value):
    """Retry-After can be a delay in seconds or an HTTP date."""
    value=(value or '').strip()
    if not value:
        return None
    if re.fullmatch(r'[0-9]{1,18}',value):
        return math.ceil(time.time())+int(value)
    try:
        stamp=parsedate_to_datetime(value)
        return math.ceil(stamp.timestamp()) if stamp.tzinfo else None
    except (ValueError,TypeError,OverflowError,OSError):
        return None


def http_pause(status,retry_after=None):
    deadline=retry_deadline(retry_after)
    wait=max(0,math.ceil(deadline-time.time())) if deadline else 0
    hint=f'至少等待 {wait} 秒。' if wait else ''
    return AccessPause(f'豆瓣返回 HTTP {status}，已停止访问。{hint}请按站点提示处理后再续读。',deadline)


def gate_title(text):
    return '看过的' not in text and bool(GATE_TITLE.search(text))


def account(value):
    if not isinstance(value, str):
        raise ReviewError(ASK)
    value = value.strip()
    if NAME.fullmatch(value) and '..' not in value and value.lower() not in HOSTS:
        return value
    if value.startswith(('douban.com/', 'www.douban.com/', 'movie.douban.com/', 'm.douban.com/')):
        value = 'https://' + value
    try:
        u = urlsplit(value)
    except ValueError:
        raise ReviewError(ASK) from None
    if u.scheme not in ('http', 'https') or u.netloc.lower() not in HOSTS:
        raise ReviewError(ASK)
    path = unquote(u.path)
    if path.rstrip('/') == '/doubanapp/dispatch':
        path = parse_qs(u.query).get('uri',[''])[0]
    match = re.fullmatch(r'/(?:people|user)/([^/]+)(?:/collect)?/?', path)
    if not match or not NAME.fullmatch(match[1]) or '..' in match[1]:
        raise ReviewError(ASK)
    return match[1]


def page_url(uid, start=0):
    return (f'{ROOT}/people/{account(uid)}/collect?start={int(start)}'
            '&sort=time&mode=grid&filter=all&type=all')


def collection_link(href):
    u = urlsplit(urljoin(ROOT, html.unescape(href)))
    if u.scheme != 'https' or u.netloc != 'movie.douban.com':
        raise ReviewError('分页链接离开了豆瓣电影。')
    m = re.fullmatch(r'/people/([^/]+)/collect/?', u.path)
    if not m:
        raise ReviewError('请打开个人电影页的「看过」，按时间排序，选择全部类型。')
    q = parse_qs(u.query)
    for k,v in [('sort','time'),('mode','grid'),('type','all'),('filter','all')]:
        if q.get(k,[v]) != [v]:
            raise ReviewError('请切回按时间排序、全部作品的看过网格。')
    if any(q.get(k) for k in ('tag','rating','year','genre','date','country')):
        raise ReviewError('看过页仍开着筛选条件，请先清除筛选。')
    if len(q.get('start', []))>1:
        raise ReviewError('分页链接带有多个偏移量。')
    offset = q.get('start',['0'])[0]
    if not re.fullmatch(r'[0-9]{1,9}',offset):
        raise ReviewError('无法识别当前页偏移。')
    return account(m[1]), int(offset)


def poster_url(url):
    if not isinstance(url,str):
        return ''
    try:
        u=urlsplit(url)
        return ('https://'+u.netloc+u.path if u.scheme=='https'
                and re.fullmatch(r'img\d*\.doubanio\.com',u.netloc)
                and re.fullmatch(r'/view/photo/[a-zA-Z0-9_/-]+/p\d+\.(?:jpg|jpeg|png|webp)',u.path) else '')
    except ValueError:
        return ''


def plain(s):
    return re.sub(r'\s+', ' ', str(s or '')).strip()


def normalized(raw):
    if not isinstance(raw,dict):
        raise ReviewError('条目格式不对。')
    sid = str(raw.get('subject_id',''))
    if not re.fullmatch(r'[0-9]{1,18}',sid):
        raise ReviewError('有记录缺少有效的豆瓣条目编号。')
    title = plain(raw.get('title'))
    if not title:
        raise ReviewError('条目缺少片名。')
    stamp = str(raw.get('watch_date','')).strip()
    try:
        if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', stamp):
            raise ValueError
        stamp = date.fromisoformat(stamp).isoformat()
    except ValueError:
        raise ReviewError(f'条目 {sid} 缺少可核实的标记日期。') from None
    star = raw.get('rating')
    if isinstance(star,bool):
        raise ReviewError(f'条目 {sid} 的星级不能用布尔值。')
    if star in ('',None,0,'0'):
        star=None
    elif not re.fullmatch('[1-5]',str(star)):
        raise ReviewError(f'条目 {sid} 的星级无效，须为 1–5 或空。')
    else:
        star=int(star)
    row = dict(subject_id=sid, title=title, watch_date=stamp, rating=star,
               comment=plain(raw.get('comment')),intro=plain(raw.get('intro')),
               poster=poster_url(raw.get('poster') or ''))
    for k in ('countries','genres'):
        if isinstance(raw.get(k),list):
            row[k]=list(dict.fromkeys(plain(v) for v in raw[k] if plain(v)))
    if re.fullmatch(r'(18|19|20)[0-9]{2}',str(raw.get('release_year',''))):
        row['release_year']=int(raw['release_year'])
    return row


class MovieGrid(HTMLParser):
    VOID = set('area base br col embed hr img input link meta param source track wbr'.split())

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows=[]
        self.stack=[]
        self.active=None
        self.heading=[]
        self.title=[]
        self.owner=''
        self.next_href=''
        self.page_no=0
        self.page_count=0
        self.chunks=0

    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        css=(a.get('class') or '').split()
        field=self.stack[-1][1] if self.stack else ''
        if tag in ('script','style','noscript','template'):
            field='ignore'
        if field!='ignore':
            if tag=='title':
                field='document_title'
            elif tag=='h1':
                field='heading'
            if 'thispage' in css and (a.get('data-total-page') or '').isdigit():
                self.page_count=int(a['data-total-page'])
                field='page_no'
            if 'next' in css:
                field='next'
            href=a.get('href') or ''
            if href and (field=='next' or a.get('rel')=='next'):
                self.next_href=href
            if 'item' in css and ('comment-item' in css or a.get('data-cid')):
                if self.active is not None:
                    raise ReviewError('条目边界异常，请保存完整网格。')
                self.chunks+=1
                self.active=(len(self.stack),{'title':'','full':'','intro':'','comment':'','watch_date':''})
                field=''
            if self.active:
                row=self.active[1]
                if href:
                    match=re.search(r'/subject/([0-9]+)(?:/|$|\?)',href)
                    if match:
                        row['subject_id']=match[1]
                if tag=='img' and not row.get('poster'):
                    row['poster']=next((v for v in (a.get('data-original'),a.get('data-src'),a.get('src')) if v and poster_url(v)),'')
                if 'title' in css:
                    field='full'
                elif tag=='em' and field=='full':
                    field='title'
                elif 'intro' in css:
                    field='intro'
                elif 'date' in css:
                    field='watch_date'
                elif 'comment' in css:
                    field='comment'
                elif tag=='br' and field=='comment':
                    row[field]+=' '
                for c in css:
                    if re.fullmatch('rating[1-5]-t',c):
                        row['rating']=int(c[6])
            elif re.fullmatch(r'(?:https://movie\.douban\.com)?/people/[^/]+/collect/?',href):
                self.owner=collection_link(href)[0]
        if tag not in self.VOID:
            self.stack.append((tag,field))

    def handle_startendtag(self,tag,attrs):
        self.handle_starttag(tag,attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_endtag(self,tag):
        if tag in self.VOID:
            return
        index=next((i for i in range(len(self.stack)-1,-1,-1) if self.stack[i][0]==tag),None)
        if index is None:
            return
        del self.stack[index:]
        if self.active and len(self.stack)<=self.active[0]:
            row=self.active[1]
            row['title']=row['title'] or row['full']
            self.rows.append(normalized(row))
            self.active=None

    def handle_data(self,data):
        field=self.stack[-1][1] if self.stack else ''
        if field=='document_title':
            self.title.append(data)
        elif field=='heading':
            self.heading.append(data)
        elif field=='page_no' and data.strip().isdigit():
            self.page_no=int(data.strip())
        elif self.active and field in self.active[1] and field in ('title','full','intro','watch_date','comment'):
            self.active[1][field]+=data

    def page(self,start):
        h=plain(''.join(self.heading))
        if gate_title(plain(''.join(self.title))) or gate_title(h):
            raise AccessPause('遇到登录、验证或访问限制。已停止，请本人按豆瓣提示操作。')
        m=re.search(r'^(.*?)看过的(?:影视|电影|影片|作品)\s*[（(]\s*([\d,]+)\s*[)）]',h)
        if not m:
            raise ReviewError('没有识别到「看过」和总数。请在浏览器检查登录、访问提示或页面布局。')
        if self.active or self.chunks!=len(self.rows):
            raise ReviewError('当前页不完整，尚未记入进度。')
        total=int(m[2].replace(',',''))
        if total and not self.rows and not self.page_no:
            raise ReviewError('列表为空，可能未公开或需要本人在浏览器登录。')
        next_start=None
        if self.next_href:
            owner,next_start=collection_link(self.next_href)
            if self.owner and owner!=self.owner:
                raise ReviewError('当前分页链接指向另一账号。')
            self.owner=owner
        return dict(name=m[1].strip() or '我',owner=self.owner,total=total,
                    start=start,page=self.page_no or 1,pages=self.page_count or 1,
                    next=next_start,rows=self.rows)


def grid_parser(content):
    parser=MovieGrid()
    parser.feed(content)
    parser.close()
    return parser


def parse_grid(content,start=0):
    return grid_parser(content).page(start)


def write_json(dest,value):
    dest=Path(dest)
    dest.parent.mkdir(parents=True,exist_ok=True)
    tmp=dest.with_name(dest.name+'.tmp')
    tmp.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    tmp.replace(dest)


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def validate_page(value, expected, start):
    if not isinstance(value,dict) or not isinstance(value.get('rows'),list):
        raise ReviewError('浏览器返回的单页没有 rows 数组。')
    try:
        for key in ('start','page','pages','total','next'):
            if not (key=='next' and value.get(key) is None) and not re.fullmatch('[0-9]{1,9}',str(value[key])):
                raise ValueError
        page={k:int(value[k]) for k in ('start','page','pages','total')}
        page['next']=None if value.get('next') is None else int(value['next'])
    except (KeyError,TypeError,ValueError):
        raise ReviewError('分页计数不完整。') from None
    if page['start']!=start or page['page']!=expected or page['pages']<expected or page['total']<0:
        raise ReviewError(f'期望第 {expected} 页、start={start}，收到不同页码。')
    page['name']=plain(value.get('name')) or '我'
    page['owner']=account(value['owner']) if value.get('owner') else ''
    page['rows']=[normalized(x) for x in value['rows']]
    if page['next'] is not None and (page['next']<=start or page['next']>=page['total']):
        raise ReviewError('后页偏移没有前进，或已超出页面声明的记录量。')
    if (expected<page['pages']) != (page['next'] is not None):
        raise ReviewError(f'第 {expected} 页的后页链接和总页数不一致。')
    if len(page['rows']) > (page['next'] or page['total'])-start:
        raise ReviewError('记录数超过当前分页的容量。')
    if page['pages']==1 and page['total']>max(15,len(page['rows'])):
        raise ReviewError('总量超过一页，但没有发现后页。请检查浏览器里的网格和分页栏。')
    if not page['rows'] and page['total'] and page['pages']==1:
        raise ReviewError('没有可读条目，请检查访问范围。')
    return page


def replay(get_page,save=None):
    """Require a contiguous chain through the actual last page. Never infer hidden rows."""
    first=None
    seen=set()
    page_signatures=set()
    records=[]
    duplicates=0
    start=0
    count=0
    while True:
        try:
            p=validate_page(get_page(start),count+1,start)
        except (OSError,ReviewError,ValueError) as e:
            raise ReviewError(f'已核验 {count} 页。停在 start={start}。{e}') from None
        if first is None:
            first=p
            if first['pages']>1:
                step=first['next']
                if not first['owner'] or (first['total']+step-1)//step!=first['pages']:
                    raise ReviewError('账号或分页间距与总数不符。')
        if any(p[k]!=first[k] for k in ('owner','total','pages','name')):
            raise ReviewError('账号或列表在翻页期间变化，请用新的输出目录重新开始。')
        if first['pages']>1 and (start!=count*step or (p['next'] is not None and p['next']!=(count+1)*step)):
            raise ReviewError('分页有跳跃，请核实后页链接。')
        signature=tuple(r['subject_id'] for r in p['rows'])
        if signature and signature in page_signatures:
            raise ReviewError('发现整页重复，已停止。请检查分页是否跳回首页。')
        if signature:
            page_signatures.add(signature)
        for r in p['rows']:
            if r['subject_id'] in seen:
                duplicates+=1
                continue
            seen.add(r['subject_id'])
            records.append(r)
        count+=1
        if save:
            save(p)
        if p['next'] is None:
            break
        start=p['next']
    if count!=first['pages'] or len(records)>first['total']:
        raise ReviewError('页数或条数矛盾，未生成全量结论。')
    if not records:
        raise ReviewError('目前没有可读的看过记录，无法生成观影总结。')
    return dict(name=first['name'],total=first['total'],pages=count,duplicates=duplicates,
                gap=first['total']-len(records),rows=records,
                status='visible' if len(records)!=first['total'] or duplicates else 'complete')


def from_pages(folder):
    folder=Path(folder)
    names=[p for p in folder.iterdir() if re.fullmatch(r'page_\d+\.(?:json|html?)',p.name)]
    offsets=[int(p.stem[5:]) for p in names]
    if len(offsets)!=len(set(offsets)):
        raise ReviewError('同一偏移有多份文件，请一次只处理一个采集批次。')
    def page(start):
        for ext in ('json','html','htm'):
            f=folder/f'page_{start}.{ext}'
            if f.is_file():
                if ext=='json':
                    return read_json(f)
                return parse_grid(f.read_text(encoding='utf-8-sig'),start)
        raise ReviewError(f'缺少 page_{start}.json 或 page_{start}.html，请补齐后继续。')
    result=replay(page)
    if len(names)!=result['pages']:
        raise ReviewError('目录含多余分页，请检查是否混入旧文件。')
    return result


def page_from_parts(files):
    """Accept a single page or consecutive chunks returned by browser.js."""
    parts=[]
    for path in files:
        obj=read_json(path)
        if isinstance(obj,dict) and obj.get('ok') is True and 'value' in obj:
            obj=obj['value']
            if isinstance(obj,str):
                obj=json.loads(obj)
        if not isinstance(obj,dict):
            raise ReviewError('需要当前页的完整 JSON 或同一页的连续分段。')
        parts.append(obj)
    if len(parts)==1 and 'rows' in parts[0] and 'part_rows' not in parts[0]:
        return parts[0]
    if not parts or any(type(p.get('row_start')) is not int for p in parts):
        raise ReviewError('请只传这一页的各段，勿混入其他文件。')
    parts.sort(key=lambda p:p['row_start'])
    base=parts[0]
    ids=base.get('subject_ids')
    if not isinstance(ids,list) or not ids:
        raise ReviewError('分段缺少整页条目编号。')
    rows=[]
    for p in parts:
        if any(p.get(k)!=base.get(k) for k in ('name','owner','start','next','page','pages','total','subject_ids')):
            raise ReviewError('分段来自不同页面或列表已变化，未保存。')
        batch=p.get('part_rows')
        if p['row_start']!=len(rows) or not isinstance(batch,list) or not batch:
            raise ReviewError('分段缺失或重复。请在原页补齐，不要刷新。')
        rows.extend(batch)
        if 'next_row' not in p or p['next_row']!=(len(rows) if len(rows)<len(ids) else None):
            raise ReviewError('分段结束位置不一致，未保存。')
    if [r.get('subject_id') if isinstance(r,dict) else None for r in rows]!=ids:
        raise ReviewError('本页记录尚未收齐或顺序变化，请留在原页。')
    return dict(base,rows=rows)


def save_host_page(files,folder,delay=MIN_DELAY):
    """The browser cannot write into the host workspace. Save first, then wait."""
    folder=Path(folder)
    value=page_from_parts(files)
    with single_run(folder):
        checkpoint=folder/'progress.json'
        state=read_json(checkpoint) if checkpoint.is_file() else dict(via='host',page=0,next=0)
        if state.get('via')!='host' or state.get('next') is None:
            raise ReviewError('此目录来自其他采集方式或已经读完，请核对进度。')
        p=validate_page(value,state['page']+1,state['next'])
        if state['page'] and any(state[k]!=p[k] for k in ('owner','name','total','pages')):
            raise ReviewError('账号或列表已经变化，未保存。')
        step=state.get('step',p['next'])
        if p['pages']>1 and (not step or not p['owner'] or (p['total']+step-1)//step!=p['pages']
                            or (p['next'] is not None and p['next']!=p['page']*step)):
            raise ReviewError('分页不连续，未保存。')
        dest=folder/'pages'/f"page_{p['start']}.json"
        if dest.exists() and read_json(dest)!=p:
            raise ReviewError('同一位置已有不同记录，未覆盖。')
        write_json(dest,p)
        write_json(checkpoint,dict(via='host',step=step,**{k:p[k] for k in ('owner','name','page','pages','next','total')}))
        if p['next'] is not None:
            pause_after_save(delay)
        return p


def from_file(path):
    obj=read_json(path)
    if isinstance(obj,dict) and 'page' in obj and 'rows' in obj:
        return from_file_pages([obj])
    if isinstance(obj,dict) and 'pages' in obj and isinstance(obj['pages'],list):
        return from_file_pages(obj['pages'])
    if isinstance(obj,list) and obj and isinstance(obj[0],dict) and 'rows' in obj[0]:
        return from_file_pages(obj)
    if isinstance(obj,list):
        obj={'rows':obj}
    if not isinstance(obj,dict) or not obj.get('rows'):
        raise ReviewError('请提供记录数组或连续的分页记录。')
    rows=[]
    seen=set()
    for record in obj['rows']:
        item=normalized(record)
        if item['subject_id'] not in seen:
            rows.append(item)
            seen.add(item['subject_id'])
    return dict(name=plain(obj.get('name')) or '我',rows=rows,total=None,pages=None,
                duplicates=len(obj['rows'])-len(rows),gap=None,status='imported')


def from_file_pages(items):
    try:
        by_start={int(p['start']):p for p in items}
    except (TypeError,KeyError,ValueError):
        raise ReviewError('请输入完整的分页对象。') from None
    if len(by_start)!=len(items):
        raise ReviewError('分页偏移重复。')
    def get(start):
        if start not in by_start:
            raise ReviewError('缺少后续分页。')
        return by_start[start]
    result=replay(get)
    if result['pages']!=len(items):
        raise ReviewError('存在不属于本分页链的页面。')
    return result


def image_type(data):
    if not 150 < len(data) <= 6_000_000:
        return ''
    if data.startswith(b'\xff\xd8\xff'):
        return 'jpeg'
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'png'
    if data.startswith(b'RIFF') and data[8:12]==b'WEBP':
        return 'webp'
    return ''


def save_image(folder,sid,data,source=''):
    ext=image_type(data)
    if ext:
        folder.mkdir(parents=True,exist_ok=True)
        (folder/f'{sid}.{ext}').write_bytes(data)
        if poster_url(source):
            path=folder/'credits.json'
            credits=read_json(path) if path.is_file() else {}
            credits[sid]={'source':poster_url(source),'wide':False}
            write_json(path,credits)


class _DoubanRedirects(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        # Do not follow sign-in, challenges or arbitrary redirects.
        if urlsplit(newurl).hostname in GATE_HOSTS:
            raise AccessPause('豆瓣要求登录或验证，已停止。请本人在浏览器处理。',retry_deadline(headers.get('Retry-After')))
        collection_link(newurl)
        return super().redirect_request(req,fp,code,msg,headers,newurl)


class PublicReader:
    """Explicit public-HTML option for environments without interactive browser support."""
    def __init__(self):
        self.opener=build_opener(_DoubanRedirects())
        self.next_url=None

    def __call__(self,uid,start):
        url=self.next_url or page_url(uid,start)
        if collection_link(url)!=(uid,start):
            raise ReviewError('页面给出的后页不匹配，已停止。')
        req=Request(url,headers={'Accept':'text/html', 'Accept-Language':'zh-CN,zh;q=0.9'})
        try:
            with self.opener.open(req,timeout=25) as response:
                real,offset=collection_link(response.geturl())
                if offset!=start:
                    raise ReviewError('豆瓣未返回指定页。')
                parser=grid_parser(response.read(8_000_000).decode('utf-8'))
                page=parser.page(start)
                self.next_url=urljoin(response.geturl(),parser.next_href) if parser.next_href else None
                if page['owner'] and page['owner'] not in {uid,real} and not (uid.isdigit() and not page['owner'].isdigit() and start==0):
                    raise ReviewError('返回了不同的看过列表。')
                if not page['owner']:
                    page['owner']=real
                return page
        except HTTPError as e:
            with e:
                raise http_pause(e.code,(e.headers or {}).get('Retry-After')) from None
        except URLError:
            raise ReviewError('未连接到豆瓣电影，请检查网络。') from None


class BrowserReader:
    """Isolated visible browser. Uses only the rendered list and displayed poster responses."""
    def __init__(self,art_dir,headless=False):
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            raise ReviewError('此环境没有 Python Playwright。可用现有浏览器和 --pages，或在独立环境安装 Playwright。') from None
        self.manager=sync_playwright().start()
        try:
            self.browser=self.manager.chromium.launch(headless=headless)
        except Exception:
            try:
                self.browser=self.manager.chromium.launch(channel='chrome',headless=headless)
            except Exception:
                self.manager.stop()
                raise ReviewError('浏览器无法启动。请检查 Chromium 安装和显示环境，或使用已有浏览器导入。') from None
        self.page=self.browser.new_page(locale='zh-CN')
        self.art=art_dir
        self.headless=headless
        self.covers={}
        self.previous=None
        self.document=None
        self.page.on('response',self.observe)

    def observe(self,response):
        if response.request.is_navigation_request() and response.frame==self.page.main_frame:
            self.document=response
            return
        url=poster_url(response.url)
        if url and response.status==200:
            self.covers[url]=response

    def close(self):
        self.browser.close()
        self.manager.stop()

    def needs_user(self):
        if urlsplit(self.page.url).hostname in GATE_HOSTS:
            return True
        selector=('form input[type=password]:visible, input[name*=captcha i]:visible, '
                  'iframe[src*=captcha i]:visible, [role=dialog] [id*=captcha i]:visible')
        if self.page.locator(selector).count():
            return True
        titles=[self.page.title()]+self.page.locator('h1:visible, [role=dialog]:visible').all_inner_texts()
        if any(re.search('频繁|too many requests',t,re.I) and gate_title(t) for t in titles):
            raise AccessPause('页面提示访问频繁。已停止，不会自动重试。')
        return any(gate_title(t) for t in titles)

    def wait_for_user(self,uid,start):
        if self.headless:
            raise AccessPause('需要本人在可见浏览器完成登录或验证。已停止。')
        print(f'已暂停。请本人在原窗口完成登录或验证，回到同一页看过记录（start={start}）。'
              '最多等待 10 分钟，无需回车。',flush=True)
        deadline=time.monotonic()+HUMAN_TIMEOUT
        # Pump browser events locally. Never navigate, reload or submit a challenge.
        for _ in range(HUMAN_TIMEOUT//2):
            left=deadline-time.monotonic()
            if left<=0:
                break
            self.page.wait_for_timeout(min(2000,max(1,int(left*1000))))
            # A new response may impose a longer pause before we leave the sign-in host.
            self.check_response(self.document)
            try:
                current=collection_link(self.page.url)
            except (ReviewError,ValueError):
                continue
            if current!=(uid,start):
                continue
            if not self.needs_user() and self.page.locator('h1:visible').count():
                self.page.wait_for_load_state('load',timeout=LOAD_TIMEOUT_MS)
                if not self.needs_user() and collection_link(self.page.url)==current:
                    return
        raise AccessPause('等待本人验证超时。已保留进度，请按网站提示处理后用原命令加 --resume 继续。')

    def check_response(self,response):
        if response is None or response.status<400:
            return
        after=response.headers.get('retry-after')
        if response.status in (401,403,418) and not after and self.needs_user():
            return
        raise http_pause(response.status,after)

    def navigate(self,uid,start):
        if self.previous is None:
            # Only the first live page (including a resume) needs a direct URL.
            return self.page.goto(page_url(uid,start),wait_until='load',timeout=LOAD_TIMEOUT_MS)
        if self.needs_user():
            self.wait_for_user(*self.previous)
        before=self.page.url
        if collection_link(before)!=self.previous:
            raise ReviewError('原标签页的位置已变，未点击后页。')
        link=self.page.locator('.paginator .next a[href]:visible')
        if link.count()!=1:
            raise ReviewError('无法确定唯一可见的后页，未尝试拼接网址。')
        href=link.get_attribute('href')
        if not href or collection_link(urljoin(before,href))!=(uid,start):
            raise ReviewError('后页与预期账号或偏移不符，已停止。')
        self.document=None
        link.click(timeout=LOAD_TIMEOUT_MS)
        if self.page.url==before and self.needs_user():
            self.check_response(self.document)
            self.wait_for_user(uid,start)
        self.page.wait_for_url(lambda url:url!=before,wait_until='load',timeout=LOAD_TIMEOUT_MS)
        return self.document

    def __call__(self,uid,start):
        self.covers.clear()
        try:
            response=self.navigate(uid,start)
            self.check_response(response)
            if self.needs_user():
                self.wait_for_user(uid,start)
            real,offset=collection_link(self.page.url)
            if offset!=start or (real!=uid and not (uid.isdigit() and not real.isdigit() and start==0)):
                raise ReviewError('页面已跳到其他账号或分页。')
            self.page.locator('h1').first.wait_for(state='visible',timeout=7500)
            if self.needs_user():
                self.wait_for_user(real,start)
            result=parse_grid(self.page.content(),start)
            if result['owner'] and result['owner'] not in {uid,real} and not (uid.isdigit() and not result['owner'].isdigit() and start==0):
                raise ReviewError('浏览器当前账号与目标不一致。')
            if not result['owner']:
                result['owner']=real
            for row in result['rows']:
                poster=self.covers.get(row['poster'])
                if poster is not None:
                    try:
                        save_image(self.art,row['subject_id'],poster.body(),row['poster'])
                    except Exception:
                        # Missing pictures never invalidate verified comments.
                        continue
            self.previous=(real,offset)
            return result
        except ReviewError:
            raise
        except Exception:
            raise ReviewError('浏览器没能确认看过页。请检查当前登录状态、网络或页面布局。') from None


@contextmanager
def single_run(folder):
    """Keep two launches in one output directory from reading the same pages."""
    folder.mkdir(parents=True,exist_ok=True)
    with (folder/'.reading.lock').open('a+b') as lock:
        try:
            if sys.platform=='win32':
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError:
            raise ReviewError('无法独占此目录。请检查是否已有采集任务在运行，不要重复启动。') from None
        yield


def collect(uid,folder,via='browser',resume=False,headless=False,delay=MIN_DELAY,reader=None):
    folder=Path(folder)
    uid=account(uid)
    if not math.isfinite(delay) or delay<0:
        raise ReviewError('翻页间隔无效。')
    with single_run(folder):
        return _collect(uid,folder,via,resume,headless,delay,reader)


def _collect(uid,folder,via,resume,headless,delay,reader):
    checkpoint=folder/'progress.json'
    cache=folder/'pages'
    if checkpoint.exists():
        state=read_json(checkpoint)
        if state.get('requested')!=uid:
            raise ReviewError('目录属于另一个账号，请另设 --out。')
        if not resume:
            raise ReviewError('此目录已有进度。继续用 --resume，重新采集请另设 --out。')
        if state.get('via',via)!=via:
            raise ReviewError('请使用原来的读取方式续读，不要在中断后切换通道。')
        remaining=math.ceil(state.get('retry_at',0)-time.time())
        if remaining>0:
            raise ReviewError(f'豆瓣要求继续等待至少 {remaining} 秒。本次未联网，请稍后手动续读。')
    else:
        if resume:
            raise ReviewError('没有找到 progress.json。请核对上次的 --out 目录。')
        if cache.exists() and any(cache.iterdir()):
            raise ReviewError('这个目录已有无法核验来源的页面，请使用新的输出目录。')
        state=dict(requested=uid,via=via,page=0,next=0)
        write_json(checkpoint,state)
    fresh=reader is None
    cached=False
    previous=0
    owner=uid
    def read(start):
        nonlocal reader,cached,owner
        dest=cache/f'page_{start}.json'
        cached=resume and dest.is_file()
        if cached:
            page=read_json(dest)
        else:
            # replay() has validated and saved the prior page. Never deduct I/O
            # or model time. A cached prefix incurs one wait, at the network edge.
            if previous or resume:
                pause_after_save(delay)
            if reader is None:
                reader=BrowserReader(folder/'art',headless) if via=='browser' else PublicReader()
            try:
                page=reader(owner,start)
            except AccessPause as exc:
                state.update(via=via,next=start,paused=True)
                if exc.retry_at:
                    state['retry_at']=exc.retry_at
                write_json(checkpoint,state)
                raise
        if start==0 and page.get('owner'):
            owner=page['owner']
        return page

    def save(page):
        nonlocal previous,state
        previous=page['page']
        if cached:
            return
        write_json(cache/f"page_{page['start']}.json",page)
        state=dict(requested=uid,via=via,page=previous,pages=page['pages'],next=page['next'])
        write_json(checkpoint,state)
        if previous==1 or previous%10==0 or page['next'] is None:
            print(f"已核验 {previous}/{page['pages']} 页",flush=True)
    try:
        return replay(read,save)
    finally:
        if fresh and hasattr(reader,'close'):
            reader.close()
