"""Bake original orthographic architecture meshes to transparent Phaser frames.

Run with Python 3, NumPy and Pillow. The generated WebP is checked into assets;
players and the Vite build do not need this renderer.
"""
from pathlib import Path
from math import cos, sin, tau

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WIDTH, HEIGHT = 188, 184
AX, AY = 94, 102
SS = 2
KINDS = ("home_small", "home_row", "shop_local", "school_local", "park_local")
LIGHT = np.array((-0.65, 0.20, 0.74))
LIGHT /= np.linalg.norm(LIGHT)


def color(value):
    return tuple(bytes.fromhex(value))


class Model:
    def __init__(self):
        self.faces = []
        self.shadows = []

    def add(self, vertices, material, pattern=""):
        self.faces.append((np.array(vertices), np.array(color(material)), pattern))

    def box(self, x, y, w, d, base, top, material, pattern=""):
        a, b, c, e = [(x, y), (x+w, y), (x+w, y+d), (x, y+d)]
        self.add([(*p, top) for p in (a, b, c, e)], material, pattern)
        for p, q in ((a, b), (b, c), (c, e), (e, a)):
            self.add([(*p, base), (*q, base), (*q, top), (*p, top)], material, pattern)

    def roof(self, x, y, w, d, eave, ridge, material):
        a, b, c, e = [(x, y, eave), (x+w, y, eave), (x+w, y+d, eave), (x, y+d, eave)]
        f, g = (x, y+d/2, ridge), (x+w, y+d/2, ridge)
        self.add([a, b, g, f], material, "roof")
        self.add([f, g, c, e], material, "roof")
        self.add([b, c, g], "798177")
        self.add([e, a, f], "798177")
        self.box(x, y+d/2-.018, w, .036, ridge-.02, ridge+.016, material)

    def tree(self, x, y, height, seed):
        self.box(x-.021, y-.021, .042, .042, .02, height*.76, "77664e")
        rings = [(-.05, 0), (.03, .11), (.20, .145), (.34, .085), (.40, 0)]
        layers = []
        for layer, (dz, radius) in enumerate(rings):
            layers.append([(x+radius*(1+.18*sin(i*11+seed))*cos(i*tau/8),
                            y+radius*(1+.18*sin(i*11+seed))*sin(i*tau/8),
                            height*.72+dz*height/.63+.024*sin(i*2+layer+seed)) for i in range(8)])
        for lower, upper in zip(layers, layers[1:]):
            for i in range(8):
                j = (i+1) % 8
                self.add([lower[i], lower[j], upper[j], upper[i]],
                         ("708b4d", "678548", "839a52", "739453")[(i+seed) % 4], "leaf")
        self.shadows.append((x-.09, y-.09, .18, .18, height))


def facade(model, x, y, w, d, floors, levels, glass):
    for base in levels:
        for i in range(floors):
            start = (i+.32)*w/floors
            width = .44*w/floors
            for side in (y-.012, y+d-.011):
                model.box(x+start, side, width, .024, base, base+.125, "b8b5a4")
                model.box(x+start+.012, side-.006, width-.024, .036, base+.017, base+.109, glass, "glass")
                model.box(x+start+width/2-.007, side-.009, .014, .043, base+.017, base+.109, "d1ccb4")
            start = (i+.32)*d/floors
            width = .44*d/floors
            for side in (x-.012, x+w-.011):
                model.box(side, y+start, .024, width, base, base+.125, "b8b5a4")
                model.box(side-.006, y+start+.012, .036, width-.024, base+.017, base+.109, glass, "glass")


def build(kind, variant):
    m = Model()
    span = 2 if kind == "home_row" else 1
    m.box(.026, .028, span-.052, .944, 0, .026, "8f9f61", "leaf")
    if kind.startswith("home"):
        for i in range(span):
            x, y, w, d = i+.14, .13, .64, .57
            wall = ("e1d5b8", "dbbb9c", "d8ddca", "c3d0d0")[(variant+i) % 4]
            roof = ("65777c", "a26d58", "5d6f76", "82655e")[(variant+i) % 4]
            m.shadows.append((x,y,w,d,.94))
            m.box(x-.034,y-.034,w+.068,d+.068,.02,.085,"93918a")
            m.box(x,y,w,d,.08,.68,wall,"wall")
            facade(m,x,y,w,d,2,[.19,.43],"3c646e")
            m.roof(x-.052,y-.048,w+.104,d+.096,.68,.94,roof)
            m.box(x+w*.66,y+d*.64,.09,.085,.75,1.02,"bd9778","wall")
            m.box(x+w*.66-.012,y+d*.64-.012,.114,.109,1.012,1.04,"686961")
            m.box(i+.26,.69,.16,.286,.026,.04,"c6bb9f","wall")
            m.box(i+.27,.695,.14,.028,.045,.27,"5b5650")
            m.box(i+.53,.76,.41,.034,.026,.119,"758449","leaf")
            m.tree(i+.85,.80,.45,variant+i)
    elif kind == "park_local":
        for x,y,w,d in ((.20,.10,.10,.80),(.20,.47,.67,.10),(.69,.49,.10,.40)):
            m.box(x,y,w,d,.026,.035,"cec3a0","wall")
        m.box(.39,.28,.24,.16,.026,.045,"bdc4a8")
        m.box(.43,.31,.16,.101,.045,.054,"5c989d","glass")
        for i,(x,y,h) in enumerate(((.42,.12,.43),(.76,.26,.53),(.49,.76,.54),(.87,.75,.49),(.12,.75,.38))):
            m.tree(x,y,h,variant+i)
    else:
        school = kind == "school_local"
        x,y,w,d = (.12,.15,.73,.61) if school else (.12,.15,.73,.54)
        top = .77 if school else .59
        m.shadows.append((x,y,w,d,top))
        m.box(.04,.065,.92,.86,.025,.049,"b8aea0","wall")
        m.box(x,y,w,d,.047,top,("b4b09d" if school else "d9c6ac"),"wall")
        facade(m,x,y,w,d,3,[.19,.44] if school else [.20],"456c76")
        m.box(x-.018,y-.018,w+.036,d+.036,top-.065,top-.037,"b5ad84" if school else "8aaca5")
        m.box(x+.05,y+.06,w-.10,d-.12,top,top+.013,"818787","wall")
        for xx,yy,ww,dd in ((x,y,w,.04),(x,y+d-.04,w,.04),(x,y,.04,d),(x+w-.04,y,.04,d)):
            m.box(xx,yy,ww,dd,top,top+.053,"d3c8aa")
        for xx in (x+.14,x+.37,x+.57):
            m.box(xx,y+.15,.12,.20,top+.015,top+.058,"a2a49e","roof")
            m.box(xx+.016,y+.166,.087,.16,top+.058,top+.065,"5b717a","roof")
        m.box(x+.25,y+d-.018,.22,.23,top-.41,top-.368,"557e7b" if school else "b67153")
        m.box(x+.30,y+d-.004,.12,.027,.06,.29,"3c5861","glass")
        m.tree(.14,.84,.46,variant+2)
        if school:
            m.box(.83,.82,.018,.018,.025,.81,"d8d7bd")
            m.box(.84,.82,.16,.014,.68,.80,"568479")
    return m, span


def bake(model, span, facing, output_scale=1):
    def turn(vertices):
        points = vertices.copy()
        width, height = span if isinstance(span, tuple) else (span, 1)
        for _ in range(facing):
            points[:, :2] = np.column_stack((height-points[:, 1], points[:, 0]))
            width, height = height, width
        return points

    def project(points):
        x,y,z = points.T
        return np.column_stack(((AX+32*(x-y))*SS, (AY+16*(x+y)-39*z)*SS))

    size = (WIDTH*SS, HEIGHT*SS)
    shadow = Image.new("RGBA", size)
    draw = ImageDraw.Draw(shadow)
    for x,y,w,d,h in model.shadows:
        base = turn(np.array([(x,y,0.),(x+w,y,0.),(x+w,y+d,0.),(x,y+d,0.)]))
        base[:, 0] += h*.39
        base[:, 1] -= h*.08
        draw.polygon([tuple(point) for point in project(base)], fill=(39,49,35,105))
    image = np.zeros((size[1], size[0], 4), dtype=np.uint8)
    depth = np.full(image.shape[:2], -np.inf)
    for vertices, tint, pattern in model.faces:
        v = turn(vertices)
        normal = np.cross(v[1]-v[0], v[2]-v[0])
        length = np.linalg.norm(normal)
        if length <= 1e-9:
            continue
        normal /= length
        light = .63 + .39*max(0, np.dot(normal,LIGHT))
        screen = project(v)
        for i in range(1, len(v)-1):
            idx = [0,i,i+1]
            a,b,c = screen[idx]
            low = np.maximum(0, np.floor(np.min([a,b,c],axis=0)).astype(int))
            high = np.minimum(size, np.ceil(np.max([a,b,c],axis=0)).astype(int)+1)
            px,py = np.meshgrid(np.arange(low[0],high[0])+.5,np.arange(low[1],high[1])+.5)
            u,j = b-a
            s,t = c-a
            determinant = u*t-j*s
            if abs(determinant) < 1e-9:
                continue
            p = ((px-a[0])*t-(py-a[1])*s)/determinant
            q = ((py-a[1])*u-(px-a[0])*j)/determinant
            world = v[0] + p[:,:,None]*(v[i]-v[0]) + q[:,:,None]*(v[i+1]-v[0])
            z = world @ np.array((1,1,32/39))
            area = np.s_[low[1]:high[1],low[0]:high[0]]
            mask = (p >= -1e-5) & (q >= -1e-5) & (p+q <= 1.00001) & (z >= depth[area])
            i0,i1,i2 = world[mask].T
            grain = .97+.048*np.sin(i0*447+i1*533+i2*263)
            if pattern == "roof":
                grain *= np.where((i2*38+i0*.13)%1 < .14, .76, 1.03)
            elif pattern == "wall":
                grain *= np.where((i2*36)%1 < .10, .89, 1)
            elif pattern == "glass":
                grain *= .93+.15*np.sin((i0+i1+i2)*19)
            elif pattern == "leaf":
                grain *= .94+.1*np.sin(i0*109+i1*133)
            image[area][mask,:3] = np.clip(tint*light*grain[:,None],0,255).astype(np.uint8)
            image[area][mask,3] = 255
            depth[area][mask] = z[mask]
    merged = Image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(2)), Image.fromarray(image))
    return merged.resize((WIDTH * output_scale, HEIGHT * output_scale), Image.Resampling.LANCZOS)


def main():
    atlas = Image.new("RGBA", (4*WIDTH, len(KINDS)*2*HEIGHT))
    for i,kind in enumerate(KINDS):
        for variant in range(2):
            model, span = build(kind, variant)
            for facing in range(4):
                atlas.paste(bake(model,span,facing), (facing*WIDTH,(i*2+variant)*HEIGHT))
    output = Path(__file__).resolve().parents[1] / "src/rendering/isometric/architecture.webp"
    atlas.save(output, lossless=True, method=6)
    with Image.open(output) as image:
        assert image.mode == "RGBA" and image.size == (752, 1840)
        for y in range(len(KINDS)*2):
            for x in range(4):
                frame = image.crop((x*WIDTH,y*HEIGHT,(x+1)*WIDTH,(y+1)*HEIGHT))
                assert frame.getchannel("A").getextrema() == (0,255)
                assert frame.getbbox()[0] > 0 and frame.getbbox()[2] < WIDTH


if __name__ == "__main__":
    main()
