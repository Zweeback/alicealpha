import numpy as np
from PIL import Image
D='/home/box/.config/blender/4.3/extensions/.user/user_default/mpfb/data/'; O='tex/'
L=lambda p: np.asarray(Image.open(D+p).convert('RGBA')).astype(np.float32)/255
S=lambda a,p: Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(O+p)
def box(a,r):
    for ax in (0,1):
        c=np.cumsum(np.pad(a,[(r+1,r) if i==ax else (0,0) for i in range(2)],mode='edge'),axis=ax)
        a=(np.take(c,range(2*r+1,c.shape[ax]),axis=ax)-np.take(c,range(0,c.shape[ax]-2*r-1),axis=ax))/(2*r+1)
    return a
rng=np.random.default_rng(1)
# skin: paler, cooler, faint dirt smudges, keep detail
s=L('skins/young_caucasian_female/young_lightskinned_female_diffuse.png'); rgb=s[...,:3]; l=rgb.mean(-1,keepdims=True)
rgb=(rgb*0.55+l*0.45)*np.array((0.95,0.90,0.96))+0.05
H,W=rgb.shape[:2]; dirt=box(rng.random((H//8,W//8)),2); dirt=np.kron(dirt,np.ones((8,8)))[:H,:W]
d=np.clip((dirt-0.48)*3,0,1)[...,None]*0.30; rgb=rgb*(1-d)+np.array((0.30,0.24,0.22))*d
s[...,:3]=rgb; S(s,'skin.png')
# pore normal map 2048
h=0.5*box(rng.random((H,W)),1)-0.5*box((rng.random((H,W))>0.99).astype(np.float32),1)
gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); k=1.0
n=np.stack([-gx*k,gy*k,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
Image.fromarray(((n*0.5+0.5)*255).astype(np.uint8)).resize((1024,1024)).save(O+'skin_n.png')
# eyes: green iris -> violet, emissive iris map
e=L('eyes/materials/ice_eye.png'); rgb=e[...,:3]; mx,mn=rgb.max(-1),rgb.min(-1); sat=mx-mn
iris=np.clip((sat-0.08)/0.12,0,1)*(rgb[...,1]>rgb[...,0]-0.02)
iris=box(iris,2); l=rgb.mean(-1)
vio=np.stack([0.55*l+0.25, 0.25*l+0.05, 0.9*l+0.35],-1)
e[...,:3]=rgb*(1-iris[...,None])+np.clip(vio,0,1)*iris[...,None]; S(e,'eye.png')
em=np.zeros_like(e); em[...,3]=1; em[...,:3]=np.array((0.62,0.28,1.0))*(iris*(0.4+0.8*l))[...,None]; S(em,'eye_em.png')
# hair: bright silver-white, keep strands/alpha
h2=L('hair/bob02/bob02_diffuse.png'); l=h2[...,:3].mean(-1,keepdims=True)
h2[...,:3]=np.clip(0.35+0.75*l,0,1)*np.array((0.97,0.96,1.0)); S(h2,'hair.png')
b=L('eyebrows/eyebrow001/eyebrow001.png'); b[...,:3]=np.array((0.33,0.30,0.33)); S(b,'brow.png')
la=L('eyelashes/eyelashes01/eyelashes01.png'); la[...,:3]=np.array((0.08,0.07,0.09)); S(la,'lashes.png')
c=L('clothes/female_sportsuit01/female_sportsuit01_diffuse.png'); l=c[...,:3].mean(-1,keepdims=True)
c[...,:3]=0.04+l*np.array((0.22,0.21,0.25)); S(c,'suit.png')
print('ok')
# v2: bob01 hair (white, with fringe) + casual suit (charcoal tee without logo, black jeans)
h2=L('hair/bob01/bob01_diffuse.png'); l=h2[...,:3].mean(-1,keepdims=True)
lo,hi=np.percentile(l[h2[...,3]>0.5],[2,98]); ln=np.clip((l-lo)/(hi-lo),0,1)
h2[...,:3]=(0.50+0.50*ln)*np.array((0.96,0.95,1.0)); S(h2,'hair_bob01.png')
c=L('clothes/female_casualsuit01/female_casualsuit01_diffuse.png'); H,W=c.shape[:2]; l=c[...,:3].mean(-1)
hp=l-box(l,6); yy,xx=np.mgrid[0:H,0:W]
top=(yy<H*0.47)|((xx>W*0.72)&(yy>H*0.72))
tee=np.clip(0.075+hp*0.6,0,1)[...,None]*np.array((1.0,0.97,1.08))
jeans=(0.03+l*0.16)[...,None]*np.array((0.95,0.95,1.05))
c[...,:3]=np.where(top[...,None],tee,jeans); S(c,'suit_cs01.png')
h3=L('hair/ponytail01/ponytail01_diffuse.png'); l=h3[...,:3].mean(-1,keepdims=True)
lo,hi=np.percentile(l[h3[...,3]>0.5],[2,98]); ln=np.clip((l-lo)/(hi-lo),0,1)
h3[...,:3]=(0.50+0.50*ln)*np.array((0.96,0.95,1.0)); S(h3,'hair_pony.png')
for nm in ('short02','long01'):
    h4=L(f'hair/{nm}/{nm}_diffuse.png'); l=h4[...,:3].mean(-1,keepdims=True)
    lo,hi=np.percentile(l[h4[...,3]>0.5],[2,98]); ln=np.clip((l-lo)/(hi-lo),0,1)
    h4[...,:3]=(0.50+0.50*ln)*np.array((0.96,0.95,1.0)); S(h4,f'hair_{nm}.png')
print('ok2')
# round 2: bang-card strand texture (white strands, alpha gaps, tapered tips, darker roots); top row = root
Hh,Wh=512,256; a=np.zeros((Hh,Wh,4),np.float32); rng2=np.random.default_rng(9)
for _ in range(420):
    x=rng2.random()*Wh; tip=0.72+0.28*rng2.random(); w=0.5+rng2.random()*0.7; br=0.78+0.22*rng2.random(); dr=(rng2.random()-0.5)*5
    for yi in range(int(Hh*tip)):
        t=yi/(Hh*tip); xc=x+dr*t*t; al=min(1,(1-t)*3)*(0.7+0.3*rng2.random())
        for xi in range(int(xc-w-1),int(xc+w+2)):
            if 0<=xi<Wh:
                c=max(0,1-abs(xi-xc)/w)*al
                if c>a[yi,xi,3]: a[yi,xi,:3]=br*(0.72+0.28*t)*np.array((0.96,0.95,1.0)); a[yi,xi,3]=c
Image.fromarray((a*255).astype(np.uint8)).save(O+'hair_bangs.png'); print('ok3')
