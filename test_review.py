"""Offline, synthetic tests. No browser profile or Douban account is required."""
import contextlib
import io
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock,call,patch
from urllib.error import HTTPError

from collect import (ASK, AccessPause, BrowserReader, PublicReader, ReviewError, account,
                     collect, collection_link, from_file, from_file_pages, from_pages,
                     normalized, page_from_parts, page_url, parse_grid, poster_url,
                     read_json, retry_deadline, save_host_page, single_run, write_json)
from run import ROOT, analysis, build, check_notes, example, main, make_html, node_bin, pick_images


def row(n, star=4, year=2025):
    return dict(subject_id=str(910000+n), title=f'雨后的桥 {n}', watch_date=f'{year}-03-15',
                rating=star, intro='1999-01-01(日本) / 日本 / 法国 / 剧情 / 爱情 / 剧情',
                comment='雨停了，又是一条街。')


def page(offset=0, total=5):
    return dict(owner='example_id',name='小禾',start=offset,total=total,page=1+offset//2,
                pages=(total+1)//2, next=offset+2 if offset+2<total else None,
                rows=[row(i) for i in range(offset,min(total,offset+2))])


def html_grid():
    return """<!doctype html><html><body><h1>小禾看过的影视(1)</h1>
      <a href="/people/example_id/collect">看过</a>
      <div class="item comment-item" data-cid="99">
      <div class="pic"><a href="https://movie.douban.com/subject/910001/">
      <img src="https://img1.doubanio.com/view/photo/s_ratio_poster/public/p910001.jpg"></a></div>
      <ul><li class="title"><a href="/subject/910001/"><em>夜船 / Last Ferry</em></a></li>
      <li class="intro">1994-02-01 / 法国 / 动画</li>
      <li><span class="rating5-t"></span><span class="date">2025-03-15</span></li>
      <li><span class="comment">白色的船。<br>光 &amp; 影</span></li></ul>
      </div></body></html>"""


class Local(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root=Path(t.name)


class Accounts(Local):
    def test_ask_first(self):
        for stdin in (io.StringIO(),None):
            stream=io.StringIO()
            with patch('sys.stdin',stdin),contextlib.redirect_stdout(stream):
                self.assertEqual(main([]),0)
            self.assertEqual(stream.getvalue().strip(),ASK)

    def test_id_profile_and_share(self):
        for value in ['alpha_3','www.douban.com/people/alpha_3',
                      'https://www.douban.com/people/alpha_3/?from=link',
                      'https://movie.douban.com/people/alpha_3/collect?start=60',
                      'https://m.douban.com/user/alpha_3/',
                      'https://www.douban.com/doubanapp/dispatch?uri=%2Fuser%2Falpha_3%2F']:
            self.assertEqual(account(value),'alpha_3')
        self.assertEqual(account(' 001230 '),'001230')
        self.assertEqual(collection_link(page_url('alpha_3',15)),('alpha_3',15))

    def test_reject_non_profiles(self):
        for bad in ('',None,'../x','a/b','https://movie.douban.com/subject/810231/',
                    'https://github.com/owner/repo','https://www.douban.com@outside.invalid/people/me/',
                    'https://movie.douban.com.attacker.invalid/people/a','file:///home/me',
                    'https://www.douban.com/people/abc%2Fdef/','请用旧的账号','a&b','..','http://['):
            with self.subTest(bad=bad),self.assertRaises(ReviewError):
                account(bad)

    def test_no_external_links_filters_or_invalid_offsets(self):
        for bad in ('https://other.invalid/people/abc/collect?start=15','/people/test/wish',
                    '/people/test/collect?tag=xx','/people/test/collect?sort=rating',
                    '/people/test/collect?start=-1','/people/test/collect?start=0&start=15'):
            with self.assertRaises(ReviewError):
                collection_link(bad)
        self.assertFalse(poster_url('https://other.invalid/a.jpg'))
        self.assertFalse(poster_url('data:text/html,hi'))

    def test_grid_star_comment_and_title(self):
        html=html_grid()
        p=parse_grid(html)
        self.assertEqual((p['owner'],p['name'],p['total']),('example_id','小禾',1))
        r=p['rows'][0]
        self.assertEqual((r['subject_id'],r['title'],r['rating']),('910001','夜船 / Last Ferry',5))
        self.assertEqual(r['comment'],'白色的船。 光 & 影')
        self.assertTrue(r['poster'].endswith('p910001.jpg'))
        self.assertEqual(parse_grid(html.replace('rating5-t','blank'))['rows'][0]['rating'],None)
        with self.assertRaises(ReviewError):
            parse_grid('<title>请先登录</title><input type="password">')

    def test_incomplete_grid(self):
        for bad in (html_grid().split('</ul>')[0],html_grid().replace('2025-03-15',''),
                    html_grid().replace('910001/','x/')):
            with self.assertRaises(ReviewError):
                parse_grid(bad)
        for patch_ in (dict(watch_date='2025-02-29'),dict(rating=True),dict(rating=6),
                       dict(title=''),dict(subject_id='../../foo')):
            with self.assertRaises(ReviewError):
                normalized({**row(0),**patch_})


class Pacing(Local):
    def setUp(self):
        super().setUp()
        log=contextlib.redirect_stdout(io.StringIO())
        log.__enter__()
        self.addCleanup(log.__exit__,None,None,None)
        clock=patch('collect.time.sleep')
        self.sleep=clock.start()
        self.addCleanup(clock.stop)

    def test_wait_after_full_save_only(self):
        seen=[]
        def quiet(seconds):
            s=read_json(self.root/'progress.json')
            self.assertTrue((self.root/'pages'/f"page_{s['next']-2}.json").is_file())
            seen.append((s['page'],seconds))
        self.sleep.side_effect=quiet
        with patch('collect.random.uniform',side_effect=[3.5,6.0]) as rng:
            collect('example_id',self.root,delay=0,reader=lambda uid,start:page(start))
        self.assertEqual(seen,[(1,3.5),(2,6.0)])
        self.assertEqual(rng.call_args_list,[call(3.5,6.0)]*2)
        self.sleep.reset_mock()
        with patch('collect.BrowserReader') as browser:
            self.assertEqual(collect('example_id',self.root,resume=True),from_pages(self.root/'pages'))
            browser.assert_not_called()
        self.sleep.assert_not_called()

    def test_timer_is_offline_and_honors_longer_wait(self):
        with patch('collect.BrowserReader') as browser,patch('collect.random.uniform',return_value=9) as rng:
            main(['--wait-after-page','2','--delay','8'])
            rng.assert_called_once_with(8,10.5)
            self.sleep.assert_called_once_with(9)
            browser.assert_not_called()
        for opt in (['--wait-after-page','0'],['--delay','nan'],['--delay','-1']):
            with self.assertRaises(ReviewError):
                main(opt)

    def test_only_one_reader_per_folder(self):
        reader=Mock()
        with single_run(self.root),self.assertRaisesRegex(ReviewError,'独占'):
            collect('example_id',self.root,reader=reader)
        reader.assert_not_called()

    def test_rate_limit_stops_and_early_resume_does_not_connect(self):
        reader=PublicReader()
        reader.opener=Mock()
        reader.opener.open.side_effect=HTTPError(page_url('example_id',2),429,'',{'Retry-After':'120'},io.BytesIO())
        def fetch(uid,start):
            return page(0) if not start else reader(uid,start)
        with patch('collect.time.time',return_value=100),self.assertRaisesRegex(ReviewError,'HTTP 429'):
            collect('example_id',self.root,via='public',reader=fetch)
        reader.opener.open.assert_called_once()
        state=read_json(self.root/'progress.json')
        self.assertEqual((state['page'],state['next'],state['retry_at']),(1,2,220))
        self.assertTrue(state['paused'])
        again=Mock(side_effect=lambda uid,start:page(start))
        with patch('collect.time.time',return_value=219),self.assertRaisesRegex(ReviewError,'未联网'):
            collect('example_id',self.root,via='public',reader=again,resume=True)
        with self.assertRaisesRegex(ReviewError,'读取方式'):
            collect('example_id',self.root,reader=again,resume=True)
        again.assert_not_called()
        with patch('collect.time.time',return_value=221):
            collect('example_id',self.root,via='public',reader=again,resume=True)
        self.assertEqual(again.call_args_list,[call('example_id',2),call('example_id',4)])
        self.assertNotIn('paused',read_json(self.root/'progress.json'))
        self.assertEqual(retry_deadline('Thu, 01 Jan 1970 00:05:00 GMT'),300)
        self.assertIsNone(retry_deadline('tomorrow'))

    def test_fragments_require_all_ids_same_page_and_no_overlap(self):
        p=page(0)
        rows=p.pop('rows')
        p.update(subject_ids=[r['subject_id'] for r in rows])
        a={**p,'row_start':0,'part_rows':rows[:1],'next_row':1}
        b={**p,'row_start':1,'part_rows':rows[1:],'next_row':None}
        f=self.root/'first.json'
        g=self.root/'second.json'
        write_json(f,dict(ok=True,value=a))
        for change in [dict(row_start=0),dict(owner='other'),dict(page=2),dict(part_rows=rows[:1]),dict(next_row=2)]:
            write_json(g,{**b,**change})
            with self.assertRaises(ReviewError):
                save_host_page([f,g],self.root)
        with self.assertRaises(ReviewError):
            save_host_page([f],self.root)
        self.sleep.assert_not_called()
        self.assertFalse((self.root/'progress.json').exists())
        write_json(g,dict(ok=True,value=json.dumps(b)))
        self.assertEqual(page_from_parts([g,f])['rows'],rows)
        main(['--save-page',str(g),str(f),'--out',str(self.root)])
        with self.assertRaises(ReviewError):
            save_host_page([g,f],self.root)
        for offset in [2,4]:
            write_json(g,page(offset))
            save_host_page([g],self.root)
        self.assertEqual(self.sleep.call_count,2)
        self.assertEqual(len(from_pages(self.root/'pages')['rows']),5)

    def test_challenge_is_not_a_grid_or_a_keyword_in_comments(self):
        with self.assertRaises(AccessPause):
            parse_grid('<title>豆瓣安全验证</title>'+html_grid())
        self.assertEqual(parse_grid(html_grid().replace('白色的船','验证码'))['total'],1)


class Navigation(Local):
    """Playwright's public calls with a local tab double. No site requests."""
    def setUp(self):
        super().setUp()
        reader=self.reader=BrowserReader.__new__(BrowserReader)
        reader.previous=reader.document=None
        reader.covers={}
        reader.headless=False
        tab=self.tab=reader.page=Mock()
        tab.url=page_url('example_id',0)
        tab.title.return_value='看过'
        tab.content.return_value=html_grid()
        tab.goto.return_value=Mock(status=200,headers={})
        link=self.link=Mock()
        link.count.return_value=1
        link.get_attribute.return_value=page_url('example_id',2)
        heading,empty=Mock(),Mock()
        heading.count.return_value=1
        empty.count.return_value=0
        empty.all_inner_texts.return_value=[]
        def locator(css):
            if css=='.paginator .next a[href]:visible':
                return link
            return heading if css in ('h1','h1:visible') else empty
        tab.locator.side_effect=locator

    def test_goto_once_then_click_a_checked_link_and_wait_for_load(self):
        self.reader('example_id',0)
        self.assertEqual(self.tab.goto.call_args.kwargs['wait_until'],'load')
        self.link.click.side_effect=lambda **kw:setattr(self.tab,'url',page_url('example_id',2))
        self.reader.navigate('example_id',2)
        self.tab.goto.assert_called_once()
        self.link.click.assert_called_once()
        self.assertEqual(self.tab.wait_for_url.call_args.kwargs['wait_until'],'load')
        self.assertTrue(self.tab.wait_for_url.call_args.args[0](self.tab.url))

    def test_never_guess_another_link(self):
        self.reader.previous=('example_id',0)
        link=page_url('example_id',2)
        for href,n in [(link,0),(link,2),(link+'&rating=all',1),(page_url('other',2),1),
                       (page_url('example_id',300),1),(None,1)]:
            self.link.count.return_value=n
            self.link.get_attribute.return_value=href
            with self.assertRaises(ReviewError):
                self.reader.navigate('example_id',2)
        self.tab.goto.assert_not_called()
        self.link.click.assert_not_called()

    def test_non_tty_human_return_must_match_both_account_and_offset(self):
        self.tab.url='https://sec.douban.com/'
        self.tab.goto.return_value.status=403
        urls=iter(['https://accounts.douban.com/',page_url('other',0),page_url('example_id',2),
                   page_url('example_id',0)])
        def advance(ms):
            self.tab.url=next(urls)
        self.tab.wait_for_timeout.side_effect=advance
        with patch('sys.stdin',io.StringIO()),patch('builtins.input',side_effect=AssertionError),\
                contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(self.reader('example_id',0)['total'],1)
        self.assertEqual(self.tab.wait_for_timeout.call_args_list,[call(2000)]*4)
        self.tab.goto.assert_called_once()
        self.tab.reload.assert_not_called()
        self.tab.content.assert_called_once()
        self.link.click.assert_not_called()

    def test_verification_timeout_leaves_first_unsaved_page(self):
        self.tab.url='https://accounts.douban.com/'
        with patch('collect.time.monotonic',return_value=0),patch('collect.time.sleep'),\
                contextlib.redirect_stdout(io.StringIO()),self.assertRaisesRegex(ReviewError,'超时'):
            collect('example_id',self.root,reader=lambda u,s:page(0) if not s else self.reader(u,s))
        self.assertEqual(self.tab.wait_for_timeout.call_args_list,[call(2000)]*300)
        self.tab.reload.assert_not_called()
        state=read_json(self.root/'progress.json')
        self.assertEqual((state['paused'],state['page'],state['next']),(True,1,2))
        self.assertFalse((self.root/'pages'/'page_2.json').exists())
        again=Mock(side_effect=lambda uid,start:page(start))
        with patch('collect.time.sleep'),contextlib.redirect_stdout(io.StringIO()):
            collect('example_id',self.root,resume=True,reader=again)
        self.assertEqual(again.call_args_list,[call('example_id',2),call('example_id',4)])

    def test_stop_on_rate_limit_even_on_verification_host(self):
        self.tab.url='https://sec.douban.com/'
        self.tab.goto.return_value=Mock(status=429,headers={'retry-after':'180'})
        with patch('collect.time.time',return_value=100),self.assertRaises(AccessPause) as err:
            self.reader('example_id',0)
        self.assertEqual(err.exception.retry_at,280)
        self.tab.wait_for_timeout.assert_not_called()
        self.tab.goto.assert_called_once()

    def test_rate_limit_during_human_wait_stops_without_requesting_again(self):
        self.tab.url='https://sec.douban.com/'
        response=Mock(status=429,headers={'retry-after':'180'},frame=self.tab.main_frame)
        response.request.is_navigation_request.return_value=True
        self.tab.wait_for_timeout.side_effect=lambda ms:self.reader.observe(response)
        with patch('collect.time.time',return_value=100),contextlib.redirect_stdout(io.StringIO()),\
                self.assertRaisesRegex(ReviewError,'HTTP 429'):
            collect('example_id',self.root,reader=self.reader)
        self.tab.wait_for_timeout.assert_called_once_with(2000)
        self.tab.goto.assert_called_once()
        self.assertEqual(read_json(self.root/'progress.json')['retry_at'],280)

    def test_browser_reader_falls_back_to_installed_chrome(self):
        pw=Mock()
        browser=Mock()
        pw.chromium.launch.side_effect=[RuntimeError('no bundled chromium'),browser]
        fake_mod=Mock(sync_playwright=Mock(return_value=Mock(start=Mock(return_value=pw))))
        with patch.dict('sys.modules',{'playwright':Mock(),'playwright.sync_api':fake_mod}):
            reader=BrowserReader(self.root/'art',headless=False)
            self.assertIs(reader.browser,browser)
            self.assertEqual(pw.chromium.launch.call_args_list,
                             [call(headless=False),call(channel='chrome',headless=False)])
            reader.close()
            pw.chromium.launch.side_effect=[RuntimeError('a'),RuntimeError('b')]
            with self.assertRaisesRegex(ReviewError,'浏览器无法启动'):
                BrowserReader(self.root/'art',headless=False)
            pw.stop.assert_called()


class Pages(Local):
    def test_all_pages_in_any_input_order(self):
        p=from_file_pages([page(2),page(4),page(0)])
        self.assertEqual((len(p['rows']),p['pages'],p['status'],p['gap']),(5,3,'complete',0))

    def test_hidden_rows_and_duplicate_ids(self):
        a,b,c=page(0),page(2),page(4)
        a['rows'].pop()
        b['rows'][0]=a['rows'][0]
        data=from_file_pages([a,b,c])
        self.assertEqual((len(data['rows']),data['gap'],data['duplicates'],data['status']),(3,2,1,'visible'))

    def test_missing_jumped_mixed_repeated(self):
        for change in [dict(owner='other_id'),dict(total=4),dict(page=1),dict(next=2),
                       dict(next=3),dict(next=None),dict(start=1),dict(rows=page(0)['rows']),
                       dict(pages=4),dict(page=2.5),dict(owner='')]:
            with self.subTest(change=change),self.assertRaises(ReviewError):
                from_file_pages([page(0),{**page(2),**change},page(4)])
        for values in [[],[page(0)],[page(0),page(2),page(2),page(4)],
                       [page(0),page(4)],[dict(total=20,rows=[row(1)],page=1,pages=1,start=0,next=None)]]:
            with self.assertRaises(ReviewError):
                from_file_pages(values)

    def test_resume_never_mixes_accounts(self):
        seen=[]
        def broken(uid,start):
            seen.append(start)
            if start==2:
                raise ReviewError('当前不可见。')
            return page(start)
        def resume(uid,start):
            seen.append(start)
            return page(start)
        with contextlib.redirect_stdout(io.StringIO()),patch('collect.time.sleep'):
            with self.assertRaises(ReviewError):
                collect('123',self.root,reader=broken)
            self.assertEqual(read_json(self.root/'progress.json')['next'],2)
            self.assertFalse((self.root/'pages/page_2.json').exists())
            with self.assertRaises(ReviewError):
                collect('other',self.root,reader=resume,resume=True)
            result=collect('123',self.root,reader=resume,resume=True)
        self.assertEqual(seen,[0,2,2,4])
        self.assertEqual(result,from_pages(self.root/'pages'))

    def test_page_and_json_files_are_distinct(self):
        p=self.root/'page_0.json'
        write_json(p,page(0))
        with self.assertRaises(ReviewError):
            from_file(p)
        write_json(p,[row(1),row(1)])
        self.assertEqual(from_file(p)['status'],'imported')
        self.assertEqual(from_file(p)['duplicates'],1)
        (self.root/'page_0.html').write_text(html_grid(),encoding='utf-8')
        with self.assertRaises(ReviewError):
            from_pages(self.root)

    def test_pure_html_page(self):
        (self.root/'page_0.html').write_text(html_grid(),encoding='utf-8')
        self.assertEqual(from_pages(self.root)['status'],'complete')
        (self.root/'page_15.html').write_text(html_grid(),encoding='utf-8')
        with self.assertRaises(ReviewError):
            from_pages(self.root)


class Edit(Local):
    def test_real_quotes_only(self):
        rows=[row(1),row(2)]
        data={'pair':[dict(id='910001',quote='雨停了'),dict(id='910002',quote='又是一条街')],
              'points':[dict(ids=['910001'],title='街角',body='你说“雨停了”。')],
              'letter':'第一段，你总在雨停后多留一会儿。\n\n第二段，愿明年还有好电影。'}
        self.assertEqual(check_notes(data,rows),data)
        self.assertEqual(check_notes({'letter':{'salutation':'小禾：','body':['一段话。'],'sign':'读片单的人'}},rows)['letter']['sign'],'读片单的人')
        for bad_letter in ('',[],['a','b','c','d'],'长'*121,['甲'*80,'乙'*80,'丙'*60],{'body':'好','extra':1},{'salutation':'','body':'好'}):
            with self.subTest(bad_letter=bad_letter),self.assertRaises(ReviewError):
                check_notes({'letter':bad_letter},rows)
        data['pair'][0]['quote']='没有写过的话'
        with self.assertRaises(ReviewError):
            check_notes(data,rows)
        for ids,body in [(['910001'],'“编的原话”'),(['910000'],'一句话'),([], '一句话'),(['910002'],'长'*59)]:
            with self.assertRaises(ReviewError):
                check_notes({'points':[dict(ids=ids,title='街角',body=body)]},rows)

    def test_output_is_offline_and_quotes_are_inert(self):
        data={'rows':[dict(row(0),comment='</script><script>throw 1</script>')]}
        output=make_html(data)
        self.assertNotIn('<script src=',output)
        self.assertNotIn('<script>throw 1</script>',output)
        self.assertNotIn('id="setup"',output)
        self.assertIn('connect-src \'none\'',output)
        payload=re.search(r'<script id="payload" type="application/json">(.*?)</script>',output)[1]
        self.assertEqual(data,json.loads(payload))
        self.assertIn('id="setup"',make_html())

    def test_editorial_images_require_actual_files(self):
        data={'rows':[row(1)],'year':2025}
        with self.assertRaises(ReviewError):
            pick_images(data,self.root,{'cover':'910001'})
        (self.root/'910001.jpg').write_text('<html>not a jpeg</html>',encoding='utf-8')
        with self.assertRaises(ReviewError):
            pick_images(data,self.root,{})

    def test_command_without_node(self):
        with patch('run.shutil.which',return_value=None),contextlib.redirect_stdout(io.StringIO()):
            dest=build(example(2025),self.root,2025)
        self.assertTrue(dest.exists())
        self.assertTrue((self.root/'records.json').is_file())
        self.assertFalse((self.root/'summary.json').is_file())


@unittest.skipUnless(node_bin(),'Install Node.js to test the shared renderer')
class Rendering(Local):
    def test_film_is_self_contained_with_room_for_the_globe(self):
        data=example(2026)
        rendered=make_html(data)
        self.assertNotIn('<main id="phone" class="dark" aria-label="我的豆瓣年度总结" hidden>',rendered)
        track_markup=rendered.split('<div id="track">',1)[1].split('</main>',1)[0]
        self.assertEqual(track_markup.count('<section class="slide'),14)
        self.assertEqual(track_markup.count('class="sheet-plate"'),14)
        self.assertIn('xmlns="http://www.w3.org/2000/svg"',track_markup)
        self.assertIn('scroll-snap-type:y mandatory',rendered)
        self.assertIn('scroll-snap-stop:always',rendered)
        self.assertIn('id="nojs-bgm"',rendered)
        self.assertNotIn('#bfd4d2',rendered)
        for html in (rendered,make_html()):
            self.assertEqual(html.count('function createFilm('),1)
            self.assertNotIn('<script src=',html)
            self.assertEqual(html.count('id="sound"'),1)
            for removed in ('id="picture"','id="library"','id="open-library"','openFilm','openGroup'):
                self.assertNotIn(removed,html)
            self.assertIn('touch-action:none',html)
        program="""const assert=require('assert'),review=require('./review.js');
        const data=JSON.parse(require('fs').readFileSync(0,'utf8'));
        const palette=require('./film.js')().palette.map(p=>p[0]);
        assert.strictEqual(new Set(palette).size,13);
        assert(!palette.includes('#ffffff'));
        for(const n of [1,4,9]){
          const regions=['法国','意大利','美国','德国','日本','丹麦','韩国','泰国','新西兰'];
          const rows=data.rows.map((r,i)=>({...r,countries:[regions[i%n]]}));
          const pages=review({...data,rows}).cards.filter(p=>p.globe);
          assert.strictEqual(pages.length,1);
          const [geo]=pages;
          assert.strictEqual(geo.label,'地区与评分');
          assert.strictEqual(geo.nodes.filter(node=>node.k==='hit').length,Math.min(n,7));
          assert(geo.globe<=520);
          assert(geo.nodes.every(node=>node.y+(node.h||node.size||0)<geo.globe));
        }
        assert(!review({...data,rows:[{...data.rows[0],countries:[]}]}).cards.some(p=>p.globe));"""
        subprocess.run([node_bin(),'-e',program],cwd=ROOT,input=json.dumps(data),text=True,check=True)

    def test_continuous_film_and_reduced_motion(self):
        subprocess.run([node_bin(),'test_film.js'],cwd=ROOT,check=True,timeout=10)

    def test_portraits_keep_evidence_clear_of_the_reel(self):
        program="""const assert=require('assert'),review=require('./review.js');
        const data=JSON.parse(require('fs').readFileSync(0,'utf8'));
        for(let k=1;k<=6;k++){
          const points=Array.from({length:k},(_,i)=>({
            ids:[String(data.rows[i].subject_id)],title:'观察',body:'猜'.repeat(58)
          }));
          const {cards}=review({...data,notes:{points}});
          const pages=cards.filter(c=>c.portrait);
          assert.deepStrictEqual(pages.map(c=>[c.label,c.portrait]),
            [['我眼里的你','terrace'],['对你的猜测','summit']].slice(0,Math.ceil(k/3)));
          assert.deepStrictEqual(pages.flatMap(c=>c.nodes.filter(n=>n.k==='evidence').map(n=>n.ids)),
            points.map(p=>p.ids));
          for(const {nodes} of pages)for(const n of nodes){
            const height=n.k==='text'?n.size*(1+(n.lines-1)*n.lead):n.h;
            assert(n.y+height<500);
          }
        }"""
        subprocess.run([node_bin(),'-e',program],cwd=ROOT,input=json.dumps(example(2026)),text=True,check=True)

    def test_copy_prompt_is_identical_to_readme_and_forgets_previous_id(self):
        program="""const fs=require('fs'),vm=require('vm'),assert=require('assert');
        const fields={},copies=[];
        const get=q=>fields[q]??={value:'',textContent:'null',focus(){},removeAttribute(k){delete this[k]}};
        const document={querySelector:get};
        const navigator={clipboard:{writeText:s=>copies.push(s)}};
        vm.runInNewContext(fs.readFileSync('reader.js','utf8'),{URL,document,navigator});
        const submit=()=>get('#begin').onsubmit({preventDefault(){}});
        const edit=id=>{get('#account').value=id;get('#account').oninput()};
        submit();
        assert.strictEqual(copies[0],fs.readFileSync('README.md','utf8').split('```text')[1].split('```')[0].trim());
        assert(copies[0].includes('先问我的豆瓣号或个人主页链接，等我回复'));
        edit('example_id');submit();
        assert(copies[1].includes('https://www.douban.com/people/example_id/'));
        edit('https://other.invalid/people/example_id/');submit();
        assert.strictEqual(copies.length,2);
        assert(!get('#prompt').value&&!get('#check').href);
        edit('');submit();
        assert.strictEqual(copies[2],copies[0]);"""
        subprocess.run([node_bin(),'-e',program],cwd=ROOT,check=True)

    def test_browser_utf8_chunks_use_one_loaded_document(self):
        source=(ROOT/'browser.js').read_text(encoding='utf-8')
        for forbidden in ('captcha','验证码','人机验证'):
            self.assertNotIn(forbidden,source.lower())
        program="""const fs=require('fs'),assert=require('assert');
        const read=new Function(fs.readFileSync('browser.js','utf8')+';return readDoubanGrid')();
        const card=id=>({querySelector(q){
          if(q.startsWith('.title a'))return {getAttribute:()=>'/subject/'+id+'/'};
          if(q==='.date')return {textContent:'2025-03-15'};
          if(q==='.title em')return {textContent:'河岸'};
          if(q==='.intro')return {textContent:'雪🌊'.repeat(680)};
        }});
        const doc={URL:'https://movie.douban.com/people/example_id/collect',readyState:'interactive',
          querySelector:q=>q==='h1'?{textContent:'小禾看过的影视(2)'}:null,
          querySelectorAll:q=>q.startsWith('.item')?[card(910001),card(910002)]:[]};
        assert.throws(()=>read(doc),/加载/);
        doc.readyState='complete';
        const first=read(doc),last=read(doc,first.next_row);
        assert.strictEqual(first.next_row,1);
        assert.strictEqual(last.next_row,null);
        for(const part of [first,last]){
          assert(!('rows' in part)&&Buffer.byteLength(JSON.stringify(part))<=8192);
        }
        const offline=read({...doc,nodeType:11});
        assert.deepStrictEqual(offline.rows,first.part_rows.concat(last.part_rows));
        assert.throws(()=>read({...doc,URL:doc.URL+'?rating=all'}),/筛选/);
        assert.throws(()=>read({...doc,URL:'https://sec.douban.com/'}),/暂停/);
        assert.throws(()=>read({...doc,URL:'https://accounts.douban.com/passport/login'}),/暂停/);
        assert.throws(()=>read({...doc,URL:'https://www.douban.com/misc/sorry'}),/暂停/);
        assert.throws(()=>read({...doc,querySelector:q=>q==='title'?{textContent:'请求过于频繁'}:null}),/暂停/);
        assert.throws(()=>read({...doc,querySelectorAll:q=>q.includes('password')?[{getClientRects:()=>[1]}]:[]}),/暂停/);"""
        subprocess.run([node_bin(),'-e',program],cwd=ROOT,check=True)

    def test_personal_distribution_and_cross_tables(self):
        rows=[row(1,5),row(2,4),row(3,2),row(4,None),row(5,1,2024)]
        stats=analysis(dict(rows=rows,year=2025))
        self.assertEqual(stats['overall']['stars'],[1,1,1,0,1,1])
        self.assertEqual(stats['overall']['mean'],3)
        self.assertEqual(stats['annual']['count'],4)
        for dim,count in [('region',2),('genre',2),('pair',4),('cross',2),('decade',1)]:
            data=stats['groups'][dim]
            self.assertEqual(len(data),count)
            self.assertTrue(all(g['count']==5 and g['rated']==4 and
                                g['lowRate']==.5 and g['highRate']==.5 for g in data))

    def test_sparse_unrated_and_empty_year(self):
        result=analysis(dict(rows=[dict(row(0,None),comment='',intro='')],year=2030))
        self.assertEqual(result['annual']['count'],0)
        self.assertIn('2030 年的偏爱',result['pages'])
        self.assertIsNone(result['overall']['mean'])
        self.assertNotIn('两段原话',result['pages'])
        self.assertEqual(result['groups']['genre'],[])

    def test_prior_years_exclude_future(self):
        rows=[row(i,4 if i<4 else 2,y) for i,y in enumerate([2025]*4+[2024]*5+[2026]*3)]
        data=analysis(dict(rows=rows,year=2025,notes=dict(preference='爱情')))
        self.assertEqual((data['preference']['year']['count'],data['preference']['previous']['count']),(4,5))
        with self.assertRaises(ReviewError):
            analysis(dict(rows=rows,year=2025,notes=dict(preference='科幻')))

    def test_full_book_no_false_placeholders(self):
        s=analysis(example(2025))
        self.assertEqual(len(s['pages']),14)
        self.assertEqual(s['pages'][-1],'给你的一封信')
        self.assertEqual(s['annual']['count'],32)
        self.assertEqual(s['referenced'],[])
        self.assertEqual(len(s['examples']),6)
        self.assertTrue(all(p['ids'] for p in s['examples']))
        custom=analysis({**example(2025),'notes':{'letter':{'salutation':'老友：','body':['第一段写你的四星与短评。','第二段祝明年好戏不断。'],'sign':'陪你看片的人'}}})
        self.assertEqual(custom['pages'][-1],'给你的一封信')

    def test_repeated_comments_and_small_changes(self):
        rows=[row(i,4 if i<24 else 3,2025 if i<12 else 2024) for i in range(25)]
        program="""const run=require('./review.js'),fs=require('fs'),assert=require('assert');
        const r=run(JSON.parse(fs.readFileSync(0,'utf8')));
        const annual=r.cards[1].nodes.filter(n=>n.k==='text').map(n=>n.s).join(' ');
        assert(annual.includes('与此前相近'));
        assert.strictEqual(annual.split('雨停了').length,2);
        assert(!r.cards.some(c=>c.label==='两段原话'));
        """
        subprocess.run([node_bin(),'-e',program],input=json.dumps(dict(rows=rows,year=2025)),
                       cwd=ROOT,check=True,text=True,timeout=12)

    def test_explains_comparison_thresholds(self):
        for n,k in [(23,3),(24,5),(79,5),(80,10)]:
            rows=[row(i) for i in range(n)]
            with self.subTest(n=n),self.assertRaisesRegex(ReviewError,f'至少 {k} 部'):
                analysis(dict(rows=rows,year=2025,notes=dict(preference='爱情')))

    def test_javascript_validation_and_links(self):
        program="""const run=require('./review.js'),fs=require('fs'),assert=require('assert');
        const data=JSON.parse(fs.readFileSync(0,'utf8'));
        const report=run(data);
        for (const page of report.cards)for (const n of page.nodes) {
          if(n.k==='hit')assert(report.groups[n.dim].get(n.label));
          if(n.k==='detail')assert(report.book.has(n.id));
          if(n.k==='evidence')assert(n.ids.length && n.ids.every(id=>report.book.has(id)));
          if(n.k==='photo')throw Error('unexpected illustration');
          assert(n.x>=0 && n.x+(n.w||0)<=390.5 && n.y>=0 && n.y+(n.h||0)<=680.5);
        }
        const make=(a,b)=>({...data,notes:{pair:[{id:'910001',quote:a},{id:'910002',quote:b}]}});
        assert.throws(()=>run(make('invented','invented')));
        assert.throws(()=>run({rows:[{...data.rows[0],rating:true}]}));
        assert.throws(()=>run({...data,notes:{points:[{title:'x',body:'“invented”',ids:['910001']}]}}));
        """
        subprocess.run([node_bin(),'-e',program],input=json.dumps(example(2025)),cwd=ROOT,
                       check=True,text=True,timeout=12)


if __name__=='__main__':
    unittest.main()
