import sys,os
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else "http://localhost:8787/"
OUT="reports"; errs=[]; res={}
def btn(p,t): p.locator(".btns button:not([disabled])",has_text=t).last.click()
def lst(p,label,row): p.locator("button[data-list]",has_text=label).last.click(); p.locator("#rows button.row",has_text=row).first.click()
def addi(p,i):
    p.evaluate("id=>{const b=[...document.querySelectorAll('.carousel')].pop().querySelector(`[data-add=${id}]`);const c=b.closest('.carousel');c.scrollLeft=b.closest('.pc').offsetLeft-c.offsetLeft}",i); p.wait_for_timeout(500)
    p.locator(".carousel").last.locator(f"[data-add={i}]").click()
def idle(p): p.wait_for_timeout(300); p.wait_for_function("!+document.body.dataset.busy",timeout=20000); p.wait_for_timeout(400)
def overflow(p): return p.evaluate("document.documentElement.scrollWidth>innerWidth || [...document.querySelectorAll('.m,.btns')].some(e=>e.getBoundingClientRect().right>innerWidth+1)")
def shot(p,n):
    f=f"{OUT}/bot-v2-{n}.png"; p.screenshot(path=f,type="png")
    from PIL import Image; im=Image.open(f).convert("RGB"); im.quantize(colors=256,method=2).save(f,optimize=True); res[n]=os.path.getsize(f)//1024
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True)
    p=c.new_page(); p.on("console",lambda m: m.type=="error" and errs.append(m.text)); p.on("pageerror",lambda e: errs.append(str(e)))
    p.goto(URL); idle(p)
    # carta
    btn(p,"Ver la carta"); idle(p); lst(p,"Ver categorías","Fondos"); idle(p)
    assert p.locator(".carousel .pc").count()>=4; res["carta_ok"]=True; shot(p,"01-carta")
    # pedido
    addi(p,"lomo"); p.wait_for_timeout(200)
    addi(p,"ceviche"); idle(p)
    btn(p,"Ver carrito"); idle(p); btn(p,"Confirmar pedido"); idle(p); btn(p,"Delivery"); idle(p)
    p.fill("#inp","Jr. Las Magnolias 123, frente al parque"); p.press("#inp","Enter"); idle(p)
    lst(p,"Método de pago","Yape"); idle(p)
    t=p.locator("#log").inner_text(); assert "Pedido confirmado" in t and "S/ 86.00" in t, t[-400:]; res["pedido_ok"]=True; shot(p,"02-pedido")
    # reserva
    p.fill("#inp","quiero reservar"); p.press("#inp","Enter"); idle(p)
    lst(p,"Elegir fecha","Mañana"); idle(p)
    lst(p,"Elegir hora","20:00"); idle(p); btn(p,"4 personas"); idle(p)
    p.fill("#inp","Andrea Quispe"); p.press("#inp","Enter"); idle(p); btn(p,"Confirmar reserva"); idle(p)
    assert "Reserva confirmada" in p.locator("#log").inner_text(); res["reserva_ok"]=True; shot(p,"03-reserva")
    # horario + humano
    p.fill("#inp","horario"); p.press("#inp","Enter"); idle(p)
    assert "Horario de atención" in p.locator("#log").inner_text(); res["horario_ok"]=True
    lst(p,"Más opciones","Hablar con una persona") if p.locator("button[data-list]",has_text="Más opciones").count() else None
    p.fill("#inp","quiero hablar con una persona"); p.press("#inp","Enter"); idle(p); p.wait_for_timeout(1500); idle(p)
    assert "Lucía" in p.locator("#log").inner_text(); res["humano_ok"]=True
    res["read_ticks"]=p.locator(".tk.read").count()
    shot(p,"04-humano")
    res["overflow"]=overflow(p)
    # desktop frame
    d=b.new_page(viewport={"width":1280,"height":900}); d.goto(URL); d.wait_for_timeout(2500); d.screenshot(path=f"{OUT}/bot-v2-desktop.png")
    b.close()
print(res); print("console errors:",errs)
