#!/usr/bin/env python3
"""Turns photo-scanned trees (millions of triangles) into light game trees. Needs numpy, scikit-learn, Pillow, playwright and node with three + meshoptimizer.
   python3 tools/bake_trees.py <sources> <node_modules>
Per tree: a simplified trunk, leaf-cluster cards cut from the real leaves, and two far-away pictures."""
import sys, json, glob, os, math, threading, http.server, functools, io, base64
import numpy as np
from PIL import Image
from sklearn.cluster import MiniBatchKMeans
from playwright.sync_api import sync_playwright
SRC, NM = sys.argv[1:3]; WORK = '/tmp/bk'; rnd = np.random.default_rng(4)
TREES = {'neem': ('tree_small_02', 10.5), 'rain': ('jacaranda_tree', 13.5), 'peepal': ('island_tree_01', 11.5)}
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}
def gltf(path):
    g = json.load(open(path)); d = os.path.dirname(path); bufs = [np.fromfile(os.path.join(d, b['uri']), np.uint8) for b in g['buffers']]
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = CT[a['componentType']]
        return bufs[v['buffer']][o:o + a['count'] * n * np.dtype(t).itemsize].view(t).reshape(-1, n)
    return [(g['materials'][p['material']], acc(p['attributes']['POSITION']).copy(), acc(p['attributes']['NORMAL']), acc(p['attributes']['TEXCOORD_0']), acc(p['indices']).reshape(-1, 3).astype(np.uint32)) for m in g['meshes'] for p in m['primitives']], g, d
def tex(g, d, m): return os.path.join(d, g['images'][g['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['uri'])
def dump(name, **k): 
    for a, v in k.items(): v.tofile(f'{WORK}/{name}.{a}')
meta = {}
for name, (a, height) in TREES.items():
    P, g, d = gltf(glob.glob(f'{SRC}/*/{a}/1k/{a}_1k.gltf')[0]); top = max(p[1][:, 1].max() for p in P); low = min(p[1][:, 1].min() for p in P); s = height / top; parts = {}
    for m, p, n, u, ix in P:
        kind = 'leaves' if 'leaves' in m['name'] else 'branches' if 'branch' in m['name'] else 'trunk'; p = p * s; parts[kind] = (p, ix); f = f'{name}_{kind}'
        dump(f, pos=p.astype(np.float32), nor=n.astype(np.float32), uv=u.astype(np.float32), idx=ix); Image.open(tex(g, d, m)).convert('RGB').save(f'{WORK}/{f}.jpg', quality=92)
    lp, li = parts['leaves']; c = lp[li].mean(1); w = c[rnd.choice(len(c), 60000)]; lv = {}
    for L, k in (('0', 230), ('1', 64)):
        km = MiniBatchKMeans(k, random_state=1, n_init=2, batch_size=4096).fit(w); r = np.array([np.percentile(np.linalg.norm(w[km.labels_ == i] - q, axis=1), 82) for i, q in enumerate(km.cluster_centers_)]); lv[L] = np.c_[km.cluster_centers_, r]
    mid = np.median(w, 0); R = float(np.median(lv['0'][:, 3])) * 1.7; order = np.argsort(-np.linalg.norm((lv['0'][:, :3] - mid) * [1, .6, 1], axis=1)); tiles = []
    dens = [(np.linalg.norm(w - q[:3], axis=1) < R * .8).sum() for q in lv['0']]; order = [i for i in order[:170] if dens[i] > np.percentile(dens, 62)]
    for i in np.array(order)[[1, len(order) // 4, len(order) // 2, 3 * len(order) // 4]]:  # four leaf clusters, cut out of the crown as a ball of leaves and twigs
        q = lv['0'][i, :3]; f = f'{name}_t{len(tiles)}'
        for kind in ('leaves', 'branches'):
            p, ix = parts[kind]; ct = p[ix].mean(1); dump(f'{f}_{kind}', sel=ix[np.linalg.norm(ct - q, axis=1) < R * (1 if kind == 'leaves' else .8)].astype(np.uint32))
        tiles.append([*map(float, q), R])
    rad = float(np.percentile(np.linalg.norm((w - mid)[:, [0, 2]], axis=1), 99)); meta[name] = {'h': height, 'low': float(low * s), 'mid': mid.tolist(), 'rad': rad, 'tiles': tiles, 'c0': lv['0'].round(3).tolist(), 'c1': lv['1'].round(3).tolist(), 'half': float(max(np.abs(lp[:, [0, 2]]).max(), height / 2) * 1.02)}
    print(name, 'scale', round(s, 2), 'crown radius', round(rad, 1), 'cluster', round(R, 2), len(li), 'leaf tris', flush=True)
json.dump(meta, open(f'{WORK}/meta.json', 'w'))
open(f'{WORK}/index.html', 'w').write('''<script type="importmap">{"imports":{"three":"/nm/three/build/three.module.js"}}</script><script type="module">
import * as T from 'three'; import {MeshoptSimplifier as S} from '/nm/meshoptimizer/meshopt_simplifier.js'; await S.ready;
const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setClearColor(0,0);const M=await(await fetch('meta.json')).json();const F=async(f,C)=>new C(await(await fetch(f)).arrayBuffer());
const load=async f=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(await F(f+'.pos',Float32Array),3));g.setAttribute('normal',new T.BufferAttribute(await F(f+'.nor',Float32Array),3));g.setAttribute('uv',new T.BufferAttribute(await F(f+'.uv',Float32Array),2));g.full=await F(f+'.idx',Uint32Array);const t=await new T.TextureLoader().loadAsync(f+'.jpg');t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return [g,t]};
const mat=(t,mid,leaf,red)=>new T.ShaderMaterial({side:T.DoubleSide,uniforms:{t:{value:t},mid:{value:new T.Vector3(...mid)},leaf:{value:leaf},red:{value:red||0}},vertexShader:'varying vec2 u;varying vec3 p,n;void main(){u=uv;p=position;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 u;varying vec3 p,n;uniform sampler2D t;uniform vec3 mid;uniform float leaf,red;float h(vec3 q){return fract(sin(dot(floor(q),vec3(12.9,78.2,37.7)))*43758.5);}void main(){vec3 c=texture2D(t,u).rgb;if(leaf>.5&&max(c.r,c.g)<.012)discard;float k=.62+.38*abs(normalize(n).z);if(red>0.&&leaf>.5&&h(p*2.2)*.6+h(p*7.)*.4<red*smoothstep(-1.5,3.,p.y-mid.y+1.))c=mix(c,vec3(.62,.05,.02)*(.5+c.g*3.),.9);gl_FragColor=vec4(c*k,1.);\\n#include <colorspace_fragment>\\n}`});
window.go=async()=>{const out={};for(const n in M){const m=M[n],s=new T.Scene(),G={};for(const k of['trunk','branches','leaves']){const[g,t]=await load(n+'_'+k);g.setIndex(new T.BufferAttribute(g.full,1));G[k]=new T.Mesh(g,mat(t,m.mid,k=='leaves'?1:0));G[k].frustumCulled=false;s.add(G[k])}
 const shot=(w,h,c)=>{r.setPixelRatio(1);r.setSize(w,h,false);r.render(s,c);return r.domElement.toDataURL('image/png')};
 const far=(name,red)=>{G.leaves.material.uniforms.red.value=red;for(let v=0;v<2;v++){const c=new T.OrthographicCamera(-m.half,m.half,m.half*2,0,-60,60);const a=v*1.9;c.position.set(Math.sin(a),0,Math.cos(a));c.lookAt(0,0,0);out[name+'_far'+v]=shot(1024,1024,c)}};far(n,0);if(n=='rain')far('gulmohar',.62);
 G.trunk.visible=false;const L=G.leaves.geometry,B=G.branches.geometry;for(let i=0;i<4;i++){const[x,y,z,R]=m.tiles[i];L.setIndex(new T.BufferAttribute(await F(`${n}_t${i}_leaves.sel`,Uint32Array),1));B.setIndex(new T.BufferAttribute(await F(`${n}_t${i}_branches.sel`,Uint32Array),1));const c=new T.OrthographicCamera(-R,R,R,-R,-30,30);const d=new T.Vector3(x-m.mid[0],(y-m.mid[1])*.4,z-m.mid[2]).normalize();c.position.set(x,y,z).add(d);c.lookAt(x,y,z);for(const q of[0,.45]){G.leaves.material.uniforms.red.value=q&&n=='rain'?q:0;if(q&&n!='rain')continue;out[(q?'gulmohar':n)+'_t'+i]=shot(1024,1024,c)}}
 // simplified wood
 const simp=(k,targets)=>{const g=G[k].geometry,p=g.attributes.position.array,ix=g.full;return targets.map(t=>{let[i]=S.simplify(ix,p,3,t*3,.08,['Prune']);if(i.length>t*4.5){const m=new Map(),w=new Uint32Array(ix.length),e2=k=='branches'?28:200;for(let q=0;q<ix.length;q++){const o=ix[q]*3,key=(p[o]*e2|0)+','+(p[o+1]*e2|0)+','+(p[o+2]*e2|0);let e=m.get(key);if(e===undefined)m.set(key,e=ix[q]);w[q]=e}const c=[];for(let q=0;q<w.length;q+=3)if(w[q]!=w[q+1]&&w[q+1]!=w[q+2]&&w[q]!=w[q+2])c.push(w[q],w[q+1],w[q+2]);[i]=S.simplify(new Uint32Array(c),p,3,t*3,.3,['Prune']);if(i.length>t*4.5)[i]=S.simplifySloppy(new Uint32Array(c),p,3,null,t*3,1)}return i})};
 for(const[k,ts]of[['trunk',[1300,260]],['branches',[1500,200]]])simp(k,ts).forEach((ix,l)=>{const g=G[k].geometry,map=new Map(),v=[],id=[];for(const i of ix){if(!map.has(i)){map.set(i,map.size);for(const[a,z]of[['position',3],['normal',3],['uv',2]])for(let q=0;q<z;q++)v.push(g.attributes[a].array[i*z+q])}id.push(map.get(i))}out[`${n}_${k}${l}`]={v,id}});
 console.log(n,Object.entries(out).filter(([q,o])=>o.id&&q.startsWith(n)).map(([q,o])=>q+':'+o.id.length/3).join(' '));for(const k in G){G[k].geometry.dispose()}}
return out};window.ready=1</script>''')
os.makedirs(f'{WORK}/nm', exist_ok=True)
for q in ('three', 'meshoptimizer'):
    if not os.path.exists(f'{WORK}/nm/{q}'): os.symlink(f'{NM}/{q}', f'{WORK}/nm/{q}')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=WORK)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(); pg.set_default_timeout(1500000); pg.on('console', lambda m: print(m.text[:300], flush=True)); pg.on('pageerror', lambda e: print('ERR', e))
    pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html'); pg.wait_for_function('window.ready', timeout=60000); out = pg.evaluate('go()'); b.close()
def img(k, s):
    im = Image.open(io.BytesIO(base64.b64decode(out[k].split(',')[1]))).convert('RGBA').resize((s, s), Image.LANCZOS); a = np.asarray(im).astype(np.float32); al = a[..., 3:] / 255; c = a[..., :3]
    import cv2
    acc, w = c * (al > .3), (al > .3).astype(np.float32)[..., 0]
    for q in (2, 4, 8, 16, 32, 64): # fill the clear area with nearby leaf colour, so edges do not turn dark
        bc, bw = cv2.GaussianBlur(acc, (0, 0), q), cv2.GaussianBlur(w, (0, 0), q); hole = w < .05; f = bc / np.maximum(bw, 1e-4)[..., None]; use = hole & (bw > .004); acc[use] = f[use]; w[use] = 1
    acc[w < .05] = c[al[..., 0] > .5].mean(0); keep = al[..., 0] > .6; acc[keep] = c[keep]; return np.dstack([np.clip(acc, 0, 255), a[..., 3]]).astype(np.uint8)
names = ['neem', 'rain', 'peepal', 'gulmohar']; leaf, far = np.zeros((1024, 2048 * 2, 4), np.uint8), np.zeros((512, 512 * 8, 4), np.uint8)
leaf = np.zeros((2048, 2048, 4), np.uint8)
for i, n in enumerate(names):
    for t in range(4): leaf[i * 512:i * 512 + 512, t * 512:t * 512 + 512] = img(f'{n}_t{t}', 512)
    for v in range(2): far[:, (i * 2 + v) * 512:(i * 2 + v + 1) * 512] = img(f'{n}_far{v}', 512)
Image.fromarray(leaf).save('assets/trees/leaves.webp', quality=82, exact=True, method=6); Image.fromarray(far).save('assets/trees/far.webp', quality=82, exact=True, method=6)
blob, idx = [], {}; off = 0
def put(a):
    global off
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = off; blob.append(b); off += len(b); return [o, int(a.size)]
for n in TREES:
    m = meta[n]; e = {k: m[k] for k in ('h', 'mid', 'rad', 'half')}; e['tileR'] = m['tiles'][0][3]
    for L in '01':
        V, I, base = [], [], 0
        for kind in ('trunk', 'branches'):
            o = out[f'{n}_{kind}{L}']; v = np.array(o['v'], np.float32).reshape(-1, 8); V.append(v); I.append(np.array(o['id'], np.uint32) + base); base += len(v)
        V = np.concatenate(V); I = np.concatenate(I); e['wood' + L] = [put(V), put(I.astype(np.uint16) if base < 65536 else I), len(V)]; e['leaf' + L] = put(np.array(m['c' + L], np.float32))
    idx[n] = e
open('assets/trees/trees.mesh', 'wb').write(b''.join(blob)); json.dump(idx, open('assets/trees/trees.json', 'w'), separators=(',', ':'))
print({f: os.path.getsize('assets/trees/' + f) for f in os.listdir('assets/trees')})
