"""Isolated headless Chromium; never attaches to the user's browser/profile."""
import argparse
import json
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'outputs'
OUT.mkdir(exist_ok=True)

def touch_drag(cdp, page, start, end, steps=24):
    def point(x, y):
        return {'x': x, 'y': y, 'id': 0, 'radiusX': 5, 'radiusY': 5, 'force': .7}
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[point(*start)]})
    for i in range(1, steps+1):
        t=i/steps
        cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':[point(start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t)]})
        page.wait_for_timeout(12)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})

def review(browser, url, width, height, prefix):
    context = browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=True,has_touch=True,locale='ko-KR',timezone_id='Asia/Seoul',reduced_motion='no-preference')
    page = context.new_page()
    errors=[]
    page.on('pageerror', lambda error: errors.append(str(error)))
    started=time.monotonic()
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function('window.crisisMateDiagnostics?.renderer === "webgl"')
    assert page.evaluate('innerWidth')==width and page.evaluate('innerHeight')==height
    assert page.locator('.work button, .work [role=slider]').count()==0
    assert page.locator('#afterimage').get_attribute('aria-hidden')=='true'
    page.screenshot(path=str(OUT/f'{prefix}-{width}-initial.png'))
    cdp=context.new_cdp_session(page)
    touch_drag(cdp,page,(width*.18,height*.25),(width*.78,height*.51))
    touch_drag(cdp,page,(width*.78,height*.27),(width*.22,height*.59))
    # A genuinely vertical stroke must remain a 2D artwork input, not a slider or page swipe.
    touch_drag(cdp,page,(width*.50,height*.25),(width*.50,height*.62))
    assert page.evaluate('scrollY')<2
    page.wait_for_function('JSON.parse(document.querySelector("canvas").dataset.review || "{}").pointerTypes?.includes("touch")',timeout=20000)
    page.screenshot(path=str(OUT/f'{prefix}-{width}-touch.png'))
    before=page.evaluate('window.crisisMateDiagnostics.pigmentMass')
    page.wait_for_timeout(2200)
    after=page.evaluate('window.crisisMateDiagnostics.pigmentMass')
    assert before>0 and abs(after-before)<.1, (before,after)
    page.wait_for_function('document.querySelector("#afterimage").classList.contains("visible")',timeout=20000)
    page.wait_for_timeout(2600)
    page.screenshot(path=str(OUT/f'{prefix}-{width}-residue.png'))
    metrics=json.loads(page.locator('#surfaceCanvas').get_attribute('data-review'))
    # Native browser scrolling from the bottom seam, with actual Chromium touch input.
    touch_drag(cdp,page,(width*.5,height-28),(width*.5,height*.52))
    page.wait_for_timeout(450)
    scrolled=page.evaluate('scrollY')
    assert scrolled>50, f'touch scrolling did not progress: {scrolled}'
    page.locator('#meaning').scroll_into_view_if_needed()
    page.screenshot(path=str(OUT/f'{prefix}-{width}-meaning.png'))
    page.locator('#weave').scroll_into_view_if_needed()
    page.wait_for_timeout(250)
    page.screenshot(path=str(OUT/f'{prefix}-{width}-weave-initial.png'))
    touch_drag(cdp,page,(width*.2,height*.35),(width*.8,height*.56))
    touch_drag(cdp,page,(width*.75,height*.3),(width*.25,height*.62))
    page.wait_for_function('JSON.parse(document.querySelector("#weaveCanvas").dataset.review || "{}").pointerTypes?.includes("touch")',timeout=10000)
    assert page.evaluate('window.crisisMateWeaveDiagnostics.energy')>10
    page.screenshot(path=str(OUT/f'{prefix}-{width}-weave-touch.png'))
    page.wait_for_function('document.querySelector("#weaveMessage").classList.contains("visible")',timeout=13000)
    page.wait_for_timeout(2100)
    page.screenshot(path=str(OUT/f'{prefix}-{width}-weave-message.png'))
    weave=json.loads(page.locator('#weaveCanvas').get_attribute('data-review'))
    old_scroll=page.evaluate('scrollY')
    touch_drag(cdp,page,(width*.5,height-28),(width*.5,height*.52))
    page.wait_for_timeout(350)
    assert page.evaluate('scrollY')>old_scroll+50
    page.locator('.response').scroll_into_view_if_needed()
    page.screenshot(path=str(OUT/f'{prefix}-{width}-response.png'))
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')==0
    assert not errors, errors
    result={'viewport':[width,height],'renderer':metrics['renderer'],'pointerTypes':metrics['pointerTypes'],'massBefore':before,'massAfter':after,'touchScrollPx':scrolled,'metrics':metrics,'weave':weave,'errors':errors,'durationSec':round(time.monotonic()-started,1)}
    context.close()
    print(json.dumps(result,ensure_ascii=False),flush=True)
    return result

def accessibility_review(browser,url,prefix):
    context=browser.new_context(viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True,is_mobile=True)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(url,wait_until='networkidle')
    assert page.locator('#afterimage.visible').count()==1
    first=page.evaluate('window.crisisMateDiagnostics.frames')
    page.wait_for_timeout(500)
    assert page.evaluate('window.crisisMateDiagnostics.frames')==first
    page.locator('#surfaceCanvas').focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Space')
    page.wait_for_timeout(100)
    assert page.evaluate('window.crisisMateDiagnostics.pigmentMass')>0
    page.screenshot(path=str(OUT/f'{prefix}-reduced-motion-keyboard.png'))
    result={'reducedMotion':'ambient frame loop stopped','keyboard':'pigment deposited','errors':errors}
    assert not errors
    context.close()
    print(json.dumps(result),flush=True)
    return result

def edge_review(browser,url,prefix):
    context=browser.new_context(viewport={'width':390,'height':844},reduced_motion='no-preference',permissions=['clipboard-read','clipboard-write'])
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function('window.crisisMateDiagnostics?.renderer === "webgl"')
    page.evaluate('''() => {
      window.reviewLossExtension=document.querySelector('canvas').getContext('webgl').getExtension('WEBGL_lose_context');
      window.reviewLossExtension.loseContext();
    }''')
    page.wait_for_function('document.querySelector(".work").classList.contains("fallback")')
    page.wait_for_timeout(250)
    page.evaluate('window.reviewLossExtension.restoreContext()')
    page.wait_for_function('window.crisisMateDiagnostics.renderer === "webgl" && !document.querySelector(".work").classList.contains("fallback")')
    assert page.locator('#afterimage').get_attribute('aria-hidden')=='true'
    page.wait_for_function('document.querySelector("#afterimage").classList.contains("visible")',timeout=18000)
    idle=page.evaluate('({elapsed:window.crisisMateDiagnostics.elapsed, reason:window.crisisMateDiagnostics.revealReason})')
    assert 14<=idle['elapsed']<17 and idle['reason']=='elapsed',idle
    page.locator('#share').click()
    assert page.evaluate('navigator.clipboard.readText()').rstrip('/')==url.rstrip('/')
    assert not errors,errors
    result={'contextRestoration':'passed without premature reveal','idleReveal':idle,'clipboardShare':'passed','errors':errors}
    context.close()
    print(json.dumps(result),flush=True)
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--url',default='http://localhost:8000/')
    parser.add_argument('--prefix',default='headless')
    parser.add_argument('--size',choices=['all','390','edges'],default='all')
    args=parser.parse_args()
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--use-gl=angle','--use-angle=swiftshader'])
        print(json.dumps({'browser':browser.version,'headless':True}),flush=True)
        sizes=[] if args.size=='edges' else [(390,844)] if args.size=='390' else [(360,800),(390,844),(430,932)]
        results=[review(browser,args.url,w,h,args.prefix) for w,h in sizes]
        results.append(accessibility_review(browser,args.url,args.prefix))
        results.append(edge_review(browser,args.url,args.prefix))
        browser.close()
    (OUT/f'{args.prefix}-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
