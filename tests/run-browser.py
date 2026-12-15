"""Optional offline integration tests. Linux, Python 3.9+, WebKitGTK 4.1, X11.
Uses a fresh ephemeral profile, the built local file and simulated file controls.
Run python3 tests/run-browser.py [recovery|volume|interruption] after node build.mjs.
"""
import ctypes as C, os, sys, json, pathlib
os.environ['WEBKIT_DISABLE_DMABUF_RENDERER']='1'
os.environ['LIBGL_ALWAYS_SOFTWARE']='1'
os.environ['NO_AT_BRIDGE']='1'
os.environ['GDK_BACKEND']='x11'
os.environ['XDG_CURRENT_DESKTOP']='test'
P=C.c_void_p
S=C.c_char_p
I=C.c_int
V=None
W=C.CDLL('libwebkit2gtk-4.1.so.0')
def api(n,t,*args):
    f=getattr(W,n)
    f.restype=t
    f.argtypes=args
    return f
cb=C.CFUNCTYPE
class Error(C.Structure):
    _fields_=[('domain',I),('code',I),('message',S)]
api('gtk_init',V,P,P)(None,None)
loop=api('gtk_main',V)
quitmain=api('gtk_main_quit',V)
win=api('gtk_window_new',P,I)(0)
api('gtk_window_set_default_size',V,P,I,I)(win,1024,768)
ctx=api('webkit_web_context_new_ephemeral',P)()
view=api('webkit_web_view_new_with_context',P,P)(ctx)
api('gtk_container_add',V,P,P)(win,view)
api('gtk_widget_show_all',V,P)(win)
status=1
round_no=0
root=pathlib.Path(__file__).resolve().parent
scenario=sys.argv[1] if len(sys.argv)>1 else "recovery"
if scenario not in ("recovery","interruption","volume"):
    raise ValueError("Choose recovery, interruption or volume")
js="const scenario="+json.dumps(scenario)+"; return await ("+(root/"recovery.browser.js").read_text().rstrip().removesuffix(";")+"\n)"
script=('try { const test = async()=>{'+js+'\n}; return JSON.stringify({ok:true,result:await test()});} catch(e){return JSON.stringify({ok:false,error:String(e),stack:e.stack,body:document.body.innerText.slice(-2000)});}').encode()
@cb(V,P,P,P)
def final(v,res,data):
    global status, round_no
    err=C.POINTER(Error)()
    value=api('webkit_web_view_call_async_javascript_function_finish',P,P,P,P)(v,res,C.byref(err))
    if value:
        text=api('jsc_value_to_string',S,P)(value).decode()
        print(text,flush=True)
        status=0 if json.loads(text)['ok'] else 1
        if status==0 and isinstance(json.loads(text).get("result"),dict) and json.loads(text)['result'].get('reload') and round_no < 5:
            round_no+=1
            status=1
            api('webkit_web_view_reload',V,P)(view)
            return
    elif err:
        print(err.contents.message.decode(),flush=True)
    quitmain()
@cb(I,P)
def go(data):
    api('webkit_web_view_call_async_javascript_function',V,P,S,C.c_long,P,P,P,P,P,P)(view,('const round_no='+str(round_no)+';').encode()+script,-1,None,None,None,None,final,None)
    return 0
timeout=api('g_timeout_add',I,I,P,P)
@cb(V,P,I,P)
def loaded(v,event,data):
    if event==3: timeout(400,go,None)
@cb(I,P)
def abort(data):
    print('Timeout',flush=True)
    quitmain()
    return 0
@cb(V,P,I,P)
def failed(v,why,data):
    print('Web process terminated',why,flush=True)
    quitmain()
connect=api('g_signal_connect_data',C.c_long,P,S,P,P,P,I)
connect(view,b'load-changed',loaded,None,None,0)
connect(view,b'web-process-terminated',failed,None,None,0)
timeout(120000,abort,None)
filename=root.parent/"docs"/"JUICE-OS.html"
assert filename.is_file()
api('webkit_web_view_load_uri',V,P,S)(view,filename.as_uri().encode())
loop()
sys.exit(status)
