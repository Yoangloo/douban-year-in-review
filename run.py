#!/usr/bin/env python3
"""Build an offline Douban report from browser-visible records. Python 3.9+."""
from __future__ import annotations

import argparse
import base64
import html as html_lib
import json
import math
import os
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from collect import (ASK, MIN_DELAY, ReviewError, account, collect, from_file, from_pages,
                     image_type, page_url, pause_after_save, plain, read_json, save_host_page, write_json)

ROOT=Path(__file__).resolve().parent
SCRIPTS=('browser.js','review.js','film.js','reader.js')


def make_html(data=None):
    page=(ROOT/'index.html').read_text(encoding='utf-8')
    for script in SCRIPTS:
        source=(ROOT/script).read_text(encoding='utf-8')
        if '</script' in source.lower():
            raise ReviewError('请检查脚本中的结束标签。')
        tag=f'<script src="{script}"></script>'
        if page.count(tag)!=1:
            raise ReviewError(f'模板缺少 {script}。')
        page=page.replace(tag,'<script>\n'+source+'\n</script>')
    if data is not None:
        value=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)
        value=value.replace('<',r'\u003c').replace('>',r'\u003e').replace('&',r'\u0026')
        page=page.replace('<script id="payload" type="application/json">null</script>',
                          '<script id="payload" type="application/json">'+value+'</script>')
        page=re.sub(r'<section id="setup" hidden>.*?</section>',lambda m:'',page,count=1,flags=re.S)
        static_view=static_deck(data)
        if static_view:
            title=html_lib.escape(static_view['title'])
            first_bg=static_view.get('firstBg','#dae9df')
            music=static_view.get('music','')
            bgm_tag=f'<audio id="nojs-bgm" autoplay loop preload="auto" src="{music}"></audio>' if music else ''
            page=page.replace('<html lang="zh-Hans">',f'<html lang="zh-Hans" style="background:{first_bg}">',1)
            page=page.replace('<body>',f'<body style="background:{first_bg}">',1)
            page=re.sub(r'<title>.*?</title>',lambda m:f'<title>{title}</title>',page,count=1,flags=re.S)
            cls=' class="dark"' if static_view.get('dark') else ''
            page=page.replace('<main id="phone" class="dark" aria-label="我的豆瓣年度总结" hidden>',
                              f'{bgm_tag}<main id="phone"{cls} style="background:{first_bg}" aria-label="{title}">',1)
            page=page.replace('<div id="track"></div>','<div id="track">'+static_view['slides']+'</div>',1)
    return page


def example(year):
    rows=[]
    titles=['临港七点','电车慢慢开','白塔边的夏天','山间电台','旧书散场','灯亮以后','秋日来信','另一座桥']
    words=['海边那个长镜头，想起旧日子。','重看，还是喜欢结尾。','解释得太用力了。','音乐停下后那场戏真好。',
           '在小镇的街道上慢慢走。','和朋友一起看，散场时刚好下雨。','几句台词，有点生硬。','安静的日常。']
    for i in range(160):
        j,k=divmod(i,8)
        score=[5,4,2,5,3,4,1,4][k]-int(j%4==2 and k<2)
        rows.append(dict(subject_id=str(910000+i),title=titles[k]+' '+str(j+1),
                         watch_date=date(year-4+i//32,1+(i*7+j)%12,1+(i*3)%27).isoformat(),
                         rating=score if i!=3 else None,comment=words[k] if i%7 else '',
                         countries=[['法国','日本','美国','中国大陆'][(i+j)%4]],
                         genres=['爱情' if i>=128 and k<2 else ['剧情','纪录片','动作','动画'][k%4]],
                         release_year=year-((j*3+k)%58)))
    return dict(rows=rows,name='虚构示例',status='demo',year=year,total=None,pages=None,gap=None,duplicates=0)


def note_width(s):
    return sum(.32 if c.isspace() else .59 if re.fullmatch(r"""[a-zA-Z0-9,.'":()%-]""",c)
               else 1 for c in s)


def check_notes(candidate,rows):
    book={r['subject_id']:r for r in rows}
    allowed={'cover','preference','pair','pairTitle','points','letter'}
    if not isinstance(candidate,dict) or set(candidate)-allowed:
        raise ReviewError('请按 SKILL.md 的格式填写编辑文件。')
    def check_quotes(value,ids):
        if value.count('“')!=value.count('”'):
            raise ReviewError('短评引用缺少成对的引号。')
        for quote in re.findall('“([^”]*)”',value):
            if not quote or not any(quote in book[sid]['comment'] for sid in ids):
                raise ReviewError('引用必须能在相应条目的短评中逐字找到。')
    if 'cover' in candidate and str(candidate['cover']) not in book:
        raise ReviewError('封面条目不在本次记录里。')
    if 'pair' in candidate:
        pair=candidate['pair']
        if not isinstance(pair,list) or len(pair)!=2 or not all(isinstance(p,dict) for p in pair):
            raise ReviewError('两段短评需来自两部作品。')
        ids=[str(p.get('id','')) for p in pair]
        if ids[0]==ids[1] or not all(sid in book for sid in ids):
            raise ReviewError('两段短评需要两个不同的有效条目编号。')
        for p,sid in zip(pair,ids):
            q=p.get('quote')
            if not isinstance(q,str) or not q.strip() or q not in book[sid]['comment'] or note_width(q)>30:
                raise ReviewError('每段引用须是对应短评中连续的原文，控制在 30 个汉字内。')
    if 'pairTitle' in candidate:
        title=plain(candidate['pairTitle'])
        if 'pair' not in candidate or not title or note_width(title)>22:
            raise ReviewError('请先提供两段原话，对读标题控制在 22 个汉字内。')
        check_quotes(title,ids)
    if 'points' in candidate:
        points=candidate['points']
        if not isinstance(points,list) or not 1<=len(points)<=6:
            raise ReviewError('请给出 1–6 条有依据的洞察。')
        for p in points:
            if not isinstance(p,dict) or not isinstance(p.get('ids'),list):
                raise ReviewError('请为每一点列出对应条目编号。')
            ids=[str(x) for x in p['ids']]
            if not ids or not all(sid in book for sid in ids):
                raise ReviewError('洞察中有不属于本次记录的条目编号。')
            title,body=plain(p.get('title')),plain(p.get('body'))
            if not title or not body or note_width(title)>18 or note_width(body)>58:
                raise ReviewError('洞察标题控制在 18 字以内，正文控制在 58 字以内。')
            check_quotes(title+' '+body,ids)
    if 'letter' in candidate:
        raw=candidate['letter']
        if isinstance(raw,dict):
            if set(raw)-{'title','salutation','body','sign'}:
                raise ReviewError('信件仅支持 title、salutation、body 和 sign 字段。')
            for k,lim in (('title',14),('salutation',20),('sign',22)):
                if k in raw:
                    val=plain(raw.get(k)) if isinstance(raw.get(k),str) else ''
                    if not val or note_width(val)>lim:
                        raise ReviewError(f'信件 {k} 须为非空文字且控制在 {lim} 字内。')
            body=raw.get('body')
        else:
            body=raw
        if isinstance(body,str):
            paras=[plain(x) for x in body.splitlines() if plain(x)]
        elif isinstance(body,list) and all(isinstance(x,str) for x in body):
            paras=[plain(x) for x in body if plain(x)]
        else:
            raise ReviewError('信件正文须为字符串或段落数组。')
        if not 1<=len(paras)<=3 or any(note_width(p)>120 for p in paras) or sum(note_width(p) for p in paras)>210:
            raise ReviewError('信件请控制在 1–3 段、单段 120 字内、总计 210 字以内，保持一页简洁留白。')
    return candidate


def pick_images(data,folder,notes):
    """Only include matching local image files. Keep large histories comfortable on phones."""
    if not folder:
        return {}
    folder=Path(folder)
    if not folder.is_dir():
        raise ReviewError('找不到配图目录。')
    credits=read_json(folder/'credits.json') if (folder/'credits.json').is_file() else {}
    if not isinstance(credits,dict):
        raise ReviewError('credits.json 须以豆瓣条目编号为键。')
    paths={}
    for p in sorted(folder.iterdir()):
        if (p.is_file() and not p.is_symlink()
                and re.fullmatch(r'\d{1,18}\.(jpg|jpeg|png|webp)',p.name,re.I)):
            paths.setdefault(p.stem,p)
    rows=sorted(data['rows'],key=lambda r:r['watch_date'],reverse=True)
    rows=[r for r in rows if r['subject_id'] in paths]
    ids={r['subject_id'] for r in rows}
    if 'cover' in notes and str(notes['cover']) not in ids:
        raise ReviewError('封面条目没有同名的本地图片。')
    priority=[str(notes.get('cover',''))]+[str(x['id']) for x in notes.get('pair',[])]
    priority+= [str(sid) for point in notes.get('points',[]) for sid in point['ids']]
    priority+= [k for k in credits if k in ids]
    def by_score(r):
        return (bool(r['comment']),r['rating'] or 0)
    if rows:
        priority.extend([rows[0]['subject_id'],rows[-1]['subject_id'],rows[len(rows)//2]['subject_id']])
        year=str(data['year'])
        latest=[r for r in rows if r['watch_date'].startswith(year)]
        priority.extend(r['subject_id'] for r in sorted(latest,key=by_score,reverse=True)[:7])
        for points in ((5,4),(1,2),(3,None)):
            eligible=[r for r in rows if r['rating'] in points]
            step=max(1,len(eligible)//8)
            priority.extend(r['subject_id'] for r in eligible[::step][:8])
        priority.extend(r['subject_id'] for r in sorted(rows,key=by_score,reverse=True))
    output={}
    size=0
    for sid in dict.fromkeys(priority):
        if sid not in ids:
            continue
        path=paths[sid]
        if path.stat().st_size>6000000:
            raise ReviewError(f'{sid} 配图超过 6 MB，请压缩。')
        body=path.read_bytes()
        mime=image_type(body)
        if not mime:
            raise ReviewError(f'{sid} 图片格式不受支持，须为 JPEG、PNG 或 WebP。')
        credit=credits.get(sid,{})
        if not isinstance(credit,dict):
            raise ReviewError('图片出处须包含 source，可选 wide 和 focus。')
        source=credit.get('source','')
        if source:
            u=urlsplit(source)
            if (u.scheme!='https' or not u.hostname or u.username or u.password):
                raise ReviewError('配图来源需要公开的 HTTPS 链接。')
        focus=credit.get('focus',[.5,.42])
        if (not isinstance(focus,list) or len(focus)!=2 or
                not all(isinstance(x,(float,int)) and math.isfinite(x) and 0<=x<=1 for x in focus)):
            raise ReviewError('图片焦点应为 0 至 1 的两个数字。')
        if size+len(body)>24000000 or len(output)>=40:
            break
        size+=len(body)
        output[sid]=dict(source=source,wide=credit.get('wide') is True,focus=focus,
                         data=f'data:image/{mime};base64,'+base64.b64encode(body).decode('ascii'))
    return output


def node_bin():
    home=Path.home()
    extra=[Path('/opt/homebrew/bin'),Path('/usr/local/bin'),home/'.local/bin',
           home/'.volta/bin',home/'.asdf/shims']
    for pattern in ('.local/share/node*/bin','.nvm/versions/node/*/bin',
                    '.fnm/node-versions/*/installation/bin'):
        extra.extend(sorted(home.glob(pattern),reverse=True))
    paths=[os.environ.get('PATH','')]+[str(p) for p in extra if p.is_dir()]
    return shutil.which('node',path=os.pathsep.join(p for p in paths if p))


def static_deck(data):
    node=node_bin()
    if not node:
        return None
    script="""
    const review=require('./review.js'),createFilm=require('./film.js'),fs=require('fs');
    try{
      const report=review(JSON.parse(fs.readFileSync(0,'utf8')));
      process.stdout.write(JSON.stringify(createFilm().staticDeck(report)));
    }catch{process.exitCode=2}
    """
    proc=subprocess.run([node,'-e',script],cwd=ROOT,input=json.dumps(data,ensure_ascii=False),
                         capture_output=True,text=True,encoding='utf-8',timeout=75)
    return None if proc.returncode else json.loads(proc.stdout)


def analysis(data):
    """Use exactly the same engine as the HTML, when Node is present."""
    node=node_bin()
    if not node:
        return None
    script="""
    const run=require('./review.js'),fs=require('fs');
    try{
      const report=run(JSON.parse(fs.readFileSync(0,'utf8')));
      const facts=g=>({label:g.label,count:g.n,rated:g.rated,stars:g.stars,mean:g.mean,high:g.high,low:g.low,
                       highRate:g.highRate,lowRate:g.lowRate,comments:g.comments});
      const groups={};
      for(const [key,map] of Object.entries(report.groups))groups[key]=[...map.values()].map(facts).sort((a,b)=>b.count-a.count);
      const pages=report.cards.map(c=>c.label);
      const referenced=[...new Set(report.cards.flatMap(c=>c.nodes.filter(n=>n.k==='photo').map(n=>n.id)))];
      console.log(JSON.stringify({...report.summary,groups,pages,referenced,
        examples:report.points.map(p=>({...p,ids:p.ids.slice(0,8)}))}));
    }catch(error){console.error(error.message);process.exitCode=2}
    """
    proc=subprocess.run([node,'-e',script],cwd=ROOT,input=json.dumps(data,ensure_ascii=False),
                         capture_output=True,text=True,encoding='utf-8',timeout=75)
    if proc.returncode:
        raise ReviewError('分析校验未通过。'+proc.stderr.strip()[:160])
    return json.loads(proc.stdout)


def write_text(dest,value):
    temp=dest.with_name(dest.name+'.tmp')
    temp.write_text(value,encoding='utf-8')
    temp.replace(dest)


def build(data,folder,year,notes=None,art=None):
    folder=Path(folder)
    folder.mkdir(parents=True,exist_ok=True)
    data=dict(data,year=year)
    data['notes']=check_notes(notes or {},data['rows'])
    data['art']=pick_images(data,art,data['notes'])
    if data['notes'].get('cover') and not data['art']:
        raise ReviewError('指定了封面，请用 --art 提供同编号的图片。')
    brief=analysis(data)
    if brief:
        write_json(folder/'summary.json',brief)
    write_json(folder/'records.json',{k:v for k,v in data.items() if k not in ('notes','art')})
    dest=folder/'report.html'
    write_text(dest,make_html(data))
    print(f"已读 {len(data['rows'])} 条，{sum(bool(r['comment']) for r in data['rows'])} 条短评。")
    if data.get('total') is not None:
        print(f"已核验 {data['pages']} 页，页面标有 {data['total']} 条，差额 {data['gap']} 条，合并重复 {data['duplicates']} 条。")
    elif data.get('status')=='demo':
        print('预览使用虚构数据。')
    else:
        print('仅使用导入记录，未核验线上总量。')
    if brief:
        print(f"生成 {len(brief['pages'])} 页，{year} 年有 {brief['annual']['count']} 条标记，正文配图 {len(brief['referenced'])} 幅。")
    elif not node_bin():
        print('未发现 Node。请打开 HTML 让浏览器计算，并检查图文。')
    print(dest.resolve())
    return dest


def main(args=None):
    p=argparse.ArgumentParser(description='豆瓣 年度总结 skill')
    p.add_argument('profile',nargs='?',help='豆瓣个人主页或豆瓣号')
    source=p.add_mutually_exclusive_group()
    source.add_argument('--pages',type=Path,help='保存的连续网格分页目录')
    source.add_argument('--data',type=Path,help='记录或分页 JSON 文件')
    source.add_argument('--demo',action='store_true',help='使用虚构数据，在本地试读')
    source.add_argument('--starter',action='store_true',help='只生成一个可离线打开的输入页')
    source.add_argument('--wait-after-page',type=int,metavar='N',help='宿主浏览器保存第 N 页后调用。仅计时，不联网')
    source.add_argument('--save-page',type=Path,nargs='+',metavar='JSON',help='合并宿主浏览器返回的同页分段，保存后静默，不联网')
    p.add_argument('--via',choices=['browser','public'],default='browser',help='默认使用有界面的浏览器')
    p.add_argument('--out',type=Path,default=Path('out'),help='本次单独的本机目录')
    p.add_argument('--art',type=Path,help='用条目编号命名的本地 JPEG、PNG 或 WebP')
    p.add_argument('--notes',type=Path,help='可选的个性化编辑 JSON')
    p.add_argument('--name',help='报告上显示的昵称')
    p.add_argument('--year',type=int,default=date.today().year)
    p.add_argument('--resume',action='store_true',help='从同账号上次中断的页继续')
    p.add_argument('--delay',type=float,default=MIN_DELAY,help='保存后静默 3.5–6 秒，可增大下限，保留 2.5 秒随机区间')
    p.add_argument('--plan',action='store_true',help='仅输出该账号第一张网格的链接')
    opt=p.parse_args(args)
    if not 1888<=opt.year<=9999:
        raise ReviewError('年份无效。')
    if opt.profile and (opt.demo or opt.pages or opt.data or opt.starter or opt.save_page or opt.wait_after_page is not None):
        raise ReviewError('在线账号和离线输入请分开使用。')
    if not math.isfinite(opt.delay) or opt.delay<0:
        raise ReviewError('翻页间隔无效。')
    if opt.save_page:
        page=save_host_page(opt.save_page,opt.out,opt.delay)
        action='静默结束，若页面正常可点一次「后页」。' if page['next'] is not None else '已到末页，请合并本地记录。'
        print(f"已保存 {page['page']}/{page['pages']} 页。{action}")
        return 0
    if opt.wait_after_page is not None:
        if opt.wait_after_page<1:
            raise ReviewError('页码须从 1 开始。')
        pause_after_save(opt.delay)
        print(f'第 {opt.wait_after_page} 页静默结束。若页面正常，可点一次「后页」。')
        return 0
    if opt.starter:
        opt.out.mkdir(parents=True,exist_ok=True)
        dest=opt.out/'index.html'
        if dest.resolve()==(ROOT/'index.html').resolve():
            raise ReviewError('请选择与源文件不同的目录。')
        write_text(dest,make_html())
        print(dest.resolve())
        return 0
    folder=opt.out
    if opt.pages:
        data=from_pages(opt.pages)
    elif opt.data:
        data=from_file(opt.data)
    elif opt.demo:
        data=example(opt.year)
    else:
        profile=opt.profile
        if not profile:
            if not sys.stdin or not sys.stdin.isatty():
                print(ASK)
                return 0
            profile=input(ASK+' ')
        uid=account(profile)
        if opt.plan:
            print(page_url(uid))
            return 0
        data=collect(uid,folder,opt.via,opt.resume,delay=opt.delay)
        if not opt.art and (folder/'art').is_dir():
            opt.art=folder/'art'
    if plain(opt.name):
        data['name']=plain(opt.name)
    build(data,folder,opt.year,read_json(opt.notes) if opt.notes else None,opt.art)
    return 0


if __name__=='__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print('已停止。已保存的分页可用原命令加 --resume 续读。',file=sys.stderr)
        sys.exit(130)
    except (ReviewError,ValueError,TypeError,KeyError,OSError,EOFError,subprocess.TimeoutExpired) as err:
        print('未完成。'+str(err)[:260],file=sys.stderr)
        sys.exit(2)
