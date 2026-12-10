# Round 3 textures: detailed skin (A cool/pale, B slightly warmer), detailed pore normal map, black hair/bangs and dark brows for B.
import numpy as np
from PIL import Image
D='/home/box/.config/blender/4.3/extensions/.user/user_default/mpfb/data/'; O='tex/'
L=lambda p: np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)/255
S=lambda a,p: Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(O+p)
def box(a,r):
    for ax in (0,1):
        c=np.cumsum(np.pad(a,[(r+1,r) if i==ax else (0,0) for i in range(2)],mode='edge'),axis=ax)
        a=(np.take(c,range(2*r+1,c.shape[ax]),axis=ax)-np.take(c,range(0,c.shape[ax]-2*r-1),axis=ax))/(2*r+1)
    return a
rng=np.random.default_rng(31)
base=L(D+'skins/young_caucasian_female/young_lightskinned_female_diffuse.png'); H,W=base.shape[:2]
pores=box((rng.random((H,W))>0.975).astype(np.float32),1)            # pore dots ~2-3 px
mott=box(rng.random((H//4,W//4)),3); mott=np.kron(mott,np.ones((4,4)))[:H,:W]; mott=(mott-mott.mean())/mott.std()
fine=box(rng.random((H,W)),1)-0.5
dirt=box(rng.random((H//8,W//8)),2); dirt=np.kron(dirt,np.ones((8,8)))[:H,:W]
frk=box((rng.random((H,W))>0.9965).astype(np.float32),1)
for var,tint,mix in (('A',(0.95,0.90,0.96),0.45),('B',(1.0,0.92,0.92),0.30)):
    rgb=base[...,:3].copy(); l=rgb.mean(-1,keepdims=True)
    rgb=(rgb*(1-mix)+l*mix)*np.array(tint)+0.04
    rgb=rgb*(1+0.018*mott[...,None]*np.array((1.0,0.6,0.7)))           # subtle redness mottling
    rgb=rgb*(1-0.06*pores[...,None])*(1+0.025*fine[...,None])
    rgb=rgb*(1-0.25*frk[...,None]*np.array((0.6,0.8,0.9)))             # faint freckles
    d=np.clip((dirt-0.48)*3,0,1)[...,None]*0.28; rgb=rgb*(1-d)+np.array((0.30,0.24,0.22))*d
    out=base.copy(); out[...,:3]=rgb; out[...,3]=1; S(out,f'skin3_{var}.png')
h=0.25*fine-0.9*pores
gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); k=1.6
n=np.stack([-gx*k,gy*k,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
Image.fromarray(((n*0.5+0.5)*255).astype(np.uint8)).save(O+'skin3_n.png')
def fade(a):
    n=a.shape[0]; g=np.clip(np.arange(n)/(0.22*n),0,1)**1.5; a=a.copy(); a[...,3]*=g[:,None]; return a
S(fade(L(O+'hair_bangs.png')),'hair_bangs_soft.png')
# B: black hair + bangs (keep strand luminance detail), dark brows
for src,dst in (('hair_long01.png','hair_long01_black.png'),('hair_bangs.png','hair_bangs_black.png')):
    a=L(O+src); l=a[...,:3].mean(-1,keepdims=True); a[...,:3]=0.015+0.16*l*np.array((0.9,0.85,1.05)); S(fade(a) if 'bangs' in src else a,dst)
b=L(D+'eyebrows/eyebrow002/eyebrow002.png'); b[...,:3]=np.array((0.05,0.04,0.05)); S(b,'brow_dark.png')
print('ok')
