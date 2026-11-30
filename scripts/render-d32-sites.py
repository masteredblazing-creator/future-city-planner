"""Original D3.2 sites, baked with the same projection and lighting as D2."""
from pathlib import Path
from runpy import run_path
from PIL import Image

HERE = Path(__file__).resolve().parent
kit = run_path(str(HERE / "render-d2-models.py"))
Model, bake = kit["Model"], kit["bake"]
front, rear, side, west = (kit[name] for name in ("front", "rear", "side", "west"))
flat, paving, hedge = (kit[name] for name in ("flat", "paving", "hedge"))
bake.__globals__.update(WIDTH=288,HEIGHT=264,AX=144,AY=116)


def base(m, size, entrance, tint="98a36b"):
    m.box(.025,.025,size-.05,size-.05,0,.014,tint,"leaf")
    paving(m,entrance+.31,size-.60,.38,.60,"baad96")


def block(m, x, y, w, d, floors, wall, roof):
    h = .20 + .33*floors
    m.box(x,y,w,d,.04,h,wall,"wall")
    flat(m,x-.04,y-.04,w+.08,d+.08,h+.03,roof,"c9bb9f")
    for i in range(floors):
        z = .20+i*.33
        for j in range(2):
            offset = x+.13+j*(w-.25)/2
            front(m,offset,y+d-.012,(w-.46)/2,z,z+.19,2)
            rear(m,offset,y+.01,(w-.46)/2,z,z+.19,2)
        side(m,x+w-.014,y+.16,d-.32,z,z+.20)
        west(m,x+.012,y+.16,d-.32,z,z+.20)
    m.shadows.append((x,y,w,d,h))
    return h


def midrise(m):
    base(m,2,1)
    h = block(m,.20,.28,1.60,1.11,4,"b28e71","687879")
    m.box(.40,.43,.53,.40,h+.05,h+.21,"b1a899")
    for i in range(3):
        z=.50+i*.33
        m.box(.40,1.36,.91,.225,z,z+.042,"cbbb9d")
        m.box(.414,1.56,.887,.019,z+.041,z+.135,"719097","glass")
    front(m,1.345,1.38,.31,.055,.365,2)
    m.box(1.24,1.39,.52,.34,.37,.434,"5d7770")
    paving(m,1.28,1.43,.45,.56)
    hedge(m,.20,1.83,.85,.105)
    m.tree(.30,1.58,.66,6)
    m.tree(1.78,.26,.54,8)


def shops(m):
    base(m,2,0,"b6a991")
    for x,tint in ((.12,"a76147"),(1.00,"4c7872")):
        block(m,x,.46,.83,.89,1,"d4b99a","8b8980")
        front(m,x+.07,1.34,.69,.055,.38,4)
        m.box(x+.06,1.35,.72,.06,.414,.49,tint)
        for n in range(6):
            m.box(x+.06+n*.12,1.38,.115,.23,.35,.396,tint if n%2 else "dec8a4")
        m.box(x+.15,.60,.18,.28,.564,.63,"7f8783")
    paving(m,.08,1.62,1.81,.32)
    m.tree(1.78,1.68,.48,7)


def campus(m):
    base(m,4,1)
    block(m,.29,.38,3.43,1.05,2,"ceb28a","718483")
    block(m,.32,1.52,.83,1.18,1,"b19b78","738483")
    block(m,2.85,1.51,.83,1.10,1,"b19b78","738483")
    paving(m,1.24,1.50,1.51,1.20,"c4b399")
    front(m,1.365,1.42,.47,.05,.37,2)
    m.box(1.29,1.43,.67,.40,.40,.48,"649384")
    paving(m,1.32,2.69,.38,1.29)
    paving(m,2.06,2.89,1.57,.88,"8a9b74")
    paving(m,2.14,2.96,1.41,.73,"ae8568")
    for x in (2.20,2.83,3.47):
        m.box(x,3.04,.018,.56,.019,.022,"ded2b4")
    for x,y in ((.47,3.55),(.83,3.19),(3.71,2.78),(.19,1.35),(3.65,.26)):
        m.tree(x,y,.63,int(x*23))
    hedge(m,.15,3.82,1.08,.10)
    hedge(m,2.01,3.84,1.83,.10)


def park(m):
    base(m,3,1)
    paving(m,.30,1.12,2.39,.25,"c6b492")
    paving(m,1.28,.26,.42,2.71,"c6b492")
    paving(m,.28,.40,.89,.55,"b6a484")
    m.box(.40,.44,.65,.38,.02,.095,"baae96")
    m.box(.46,.50,.53,.26,.09,.103,"4b9198","glass")
    paving(m,1.89,1.75,.85,.79,"bf9e78")
    for i in range(3):
        m.box(2.03+i*.24,2.04,.04,.15,.022,.24,"a46d4f")
    for x,y in ((.27,.29),(.86,2.20),(.34,2.64),(2.60,.42),(2.39,.79),(2.60,2.70)):
        m.tree(x,y,.60,int(x*23))
    for x,y in ((.61,1.50),(2.03,1.47),(1.08,.68),(1.75,2.67)):
        m.box(x,y,.26,.07,.05,.11,"8d6c4b")
    hedge(m,.16,2.84,1.02,.10)


def main():
    width,height = 576,528
    atlas = Image.new("RGBA",(4*width,4*height))
    for row,(maker,size) in enumerate(((midrise,2),(shops,2),(campus,4),(park,3))):
        m=Model()
        maker(m)
        for facing in range(4):
            frame=bake(m,(size,size),facing,2)
            x,y,right,bottom=frame.getbbox()
            assert 0<x<right<width and 0<y<bottom<height, (row,facing,frame.getbbox())
            assert frame.getchannel("A").getextrema()==(0,255)
            atlas.paste(frame,(facing*width,row*height))
    out=HERE.parent/"src/visual-d32/sites.webp"
    out.parent.mkdir(exist_ok=True)
    atlas.save(out,lossless=True,method=6)
    print(out,atlas.size)


if __name__=="__main__":
    main()
