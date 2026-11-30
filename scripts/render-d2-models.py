"""Bake the original D2 model set without replacing the gameplay atlas."""
from pathlib import Path
from runpy import run_path

from PIL import Image

HERE = Path(__file__).resolve().parent
pipeline = run_path(str(HERE / "render-city-models.py"))
Model, bake = pipeline["Model"], pipeline["bake"]
KINDS = pipeline["KINDS"]
WIDTH, HEIGHT = pipeline["WIDTH"] * 2, pipeline["HEIGHT"] * 2

LIMESTONE = "e1ceb0"
CONCRETE = "aaa99b"
GLASS = "41636d"


def front(m, x, y, w, sill, head, columns, tint=GLASS):
    m.box(x, y, w, .024, sill, head, "343e3d")
    m.box(x+.014, y+.016, w-.028, .022, sill+.018, head-.016, tint, "glass")
    for i in range(1, columns):
        m.box(x+w*i/columns-.007, y+.029, .014, .014, sill, head, "a5aaa0")
    m.box(x-.014, y, w+.028, .052, sill-.026, sill, LIMESTONE)


def side(m, x, y, w, sill, head, tint=GLASS):
    m.box(x, y, .021, w, sill, head, "343e3d")
    m.box(x+.011, y+.012, .019, w-.023, sill+.018, head-.017, tint, "glass")
    m.box(x+.008, y-.012, .042, w+.026, sill-.025, sill, LIMESTONE)


def rear(m, x, y, w, sill, head, count=2):
    m.box(x, y-.024, w, .026, sill, head, "414947")
    m.box(x+.012, y-.034, w-.024, .021, sill+.015, head-.015, GLASS, "glass")
    for i in range(1, count):
        m.box(x+w*i/count-.007,y-.039,.014,.026,sill,head,"a5aaa0")
    m.box(x-.014,y-.048,w+.028,.053,sill-.024,sill,LIMESTONE)


def west(m, x, y, w, sill, head):
    m.box(x-.022,y,.028,w,sill,head,"414947")
    m.box(x-.033,y+.011,.021,w-.022,sill+.015,head-.015,GLASS,"glass")
    m.box(x-.046,y-.012,.051,w+.024,sill-.022,sill,LIMESTONE)


def flat(m, x, y, w, d, z, tint, trim):
    m.box(x, y, w, d, z-.04, z, trim)
    m.box(x+.022, y+.022, w-.044, d-.044, z, z+.017, tint, "roof")
    m.box(x, y, w, .025, z, z+.043, trim)
    m.box(x, y+d-.025, w, .025, z, z+.043, trim)
    m.box(x+w-.025, y, .025, d, z, z+.043, trim)


def paving(m, x, y, w, d, tint=CONCRETE):
    m.box(x, y, w, d, .006, .018, tint, "wall")


def hedge(m, x, y, w, d):
    m.box(x, y, w, d, .018, .13, "6c8051", "leaf")


def cottage(m):
    paving(m, .13, .09, .64, .66)
    m.box(.16,.12,.60,.57,.022,.66,"d3c2a1","wall")
    m.roof(.104,.075,.712,.66,.65,1.05,"566f75")
    m.box(.61,.20,.095,.12,.71,1.10,"936852","wall")
    m.box(.596,.182,.124,.153,1.10,1.13,"414c4c")
    front(m,.237,.679,.16,.39,.55,2)
    front(m,.50,.679,.16,.235,.49,2)
    side(m,.751,.24,.22,.32,.53)
    west(m,.16,.24,.19,.29,.48)
    rear(m,.229,.12,.155,.39,.53)
    rear(m,.48,.12,.19,.26,.44)
    paving(m,.407,.023,.305,.149,"ada38a")
    front(m,.27,.684,.132,.07,.31,1,"686452")
    m.box(.22,.663,.257,.183,.33,.388,"748178")
    for x in (.23,.451):
        m.box(x,.805,.024,.025,.046,.34,LIMESTONE)
    paving(m,.233,.71,.23,.29,"baab8e")
    hedge(m,.50,.86,.445,.09)
    m.tree(.864,.65,.50,3)
    m.shadows.append((.16,.12,.60,.57,1.0))


def courtyard(m):
    paving(m,.056,.055,.89,.88,"bab5a0")
    m.box(.084,.101,.70,.34,.023,.57,"e3d9c1","wall")
    m.box(.082,.403,.29,.417,.023,.52,"c2b294")
    m.box(.47,.095,.312,.34,.56,.87,"d5cbb7","wall")
    flat(m,.068,.081,.73,.385,.59,"777c73","e9decb")
    flat(m,.062,.39,.325,.456,.55,"6c7977","e4d7bf")
    flat(m,.446,.075,.36,.373,.90,"657372","eadfca")
    front(m,.427,.442,.31,.07,.49,3,"335b66")
    front(m,.52,.434,.205,.66,.83,2)
    side(m,.785,.145,.213,.65,.82)
    side(m,.367,.482,.248,.055,.45)
    rear(m,.17,.102,.21,.11,.40,3)
    rear(m,.52,.095,.192,.67,.82)
    west(m,.082,.512,.204,.16,.38)
    west(m,.082,.193,.138,.23,.46)
    m.box(.48,.595,.35,.242,.019,.039,"8b8f7d")
    m.box(.505,.619,.30,.193,.040,.050,"4d969c","glass")
    m.box(.55,.632,.19,.027,.051,.054,"7ebbbb")
    hedge(m,.854,.18,.09,.705)
    hedge(m,.081,.87,.274,.08)
    m.tree(.84,.893,.465,8)
    m.shadows.append((.084,.10,.70,.34,.89))


def terrace(m, variant):
    paving(m,.052,.08,1.89,.635,"a59a84")
    m.box(.104,.128,1.79,.57,.045,.865,"ac674b","wall")
    m.roof(.075,.098,1.85,.628,.86,1.16,"68544d" if variant else "575b5b")
    for i in range(3):
        x = .14+i*.60
        m.box(x,.652,.026,.068,.055,.83,"bf8868","wall")
        front(m,x+.095,.689,.145,.55,.747,2)
        front(m,x+.305,.689,.146,.55,.747,2)
        front(m,x+.10,.693,.13,.074,.405,1,"536860")
        front(m,x+.30,.689,.167,.22,.399,2)
        rear(m,x+.105,.128,.178,.26,.427)
        rear(m,x+.368,.128,.147,.56,.735)
        paving(m,x+.039,.025,.50,.108,"a39176")
        m.box(x+.04,.704,.23,.121,.416,.458,"ad9980")
        paving(m,x+.051,.702,.199,.298,"c6b491")
        hedge(m,x+.29,.87,.28,.10)
        m.box(x+.444,.248,.100,.117,.94,1.25,"995f46","wall")
        m.box(x+.429,.232,.131,.149,1.24,1.27,"4d4a43")
    side(m,1.891,.313,.192,.53,.735)
    west(m,.104,.245,.19,.54,.73)
    m.tree(1.83,.84,.48,1)
    m.shadows.append((.104,.128,1.79,.57,1.14))


def retail(m, variant):
    tint = "ceae88" if not variant else "ded2b5"
    accent = "a75e3b" if not variant else "4d7972"
    paving(m,.036,.071,.932,.923,"c6b89d")
    m.box(.076,.148,.845,.634,.019,.60,tint,"wall")
    flat(m,.054,.126,.882,.678,.62,"858579",tint)
    m.box(.16,.245,.34,.27,.63,.72,"9d9580")
    for i in range(3):
        m.box(.447+i*.135,.268,.105,.202,.64,.675,"566b6e","glass")
    front(m,.125,.774,.695,.065,.417,4,"43636a")
    side(m,.910,.254,.431,.075,.41,"4e6466")
    west(m,.076,.265,.37,.09,.42)
    rear(m,.206,.148,.47,.25,.444,3)
    m.box(.227,.077,.38,.057,.104,.16,"887b67")
    if variant:
        m.box(.865,.244,.083,.455,.42,.469,accent)
    m.box(.147,.766,.675,.051,.439,.503,accent)
    for i in range(8):
        m.box(.124+i*.086,.798,.085,.166,.404,.438,accent if i%2 else "e0c9a4")
    m.box(.11,.904,.097,.054,.019,.086,"93866b")
    m.box(.818,.891,.096,.068,.019,.093,"7b9063","leaf")
    m.shadows.append((.076,.148,.845,.634,.65))


def school(m, variant):
    paving(m,.035,.045,.93,.955,"bdad91")
    m.box(.077,.12,.803,.562,.02,.76,"d0b183","wall")
    flat(m,.060,.097,.847,.605,.79,"7d8a80","d3bb92")
    m.box(.105,.14,.20,.285,.81,.967,"b59362","wall")
    flat(m,.085,.121,.244,.319,.988,"738681","d1ab70")
    for i in range(4):
        m.box(.37+i*.105,.20,.076,.272,.81,.846,"53737b","glass")
    front(m,.132,.676,.699,.507,.682,5)
    front(m,.13,.678,.21,.163,.40,2)
    front(m,.627,.678,.21,.163,.40,2)
    side(m,.870,.177,.406,.48,.673)
    west(m,.077,.20,.375,.48,.668)
    rear(m,.13,.12,.689,.50,.681,5)
    rear(m,.23,.12,.51,.20,.379,4)
    m.box(.103,.084,.751,.041,.426,.468,"659385")
    m.box(.061,.133,.039,.521,.426,.468,"659385")
    m.box(.364,.628,.242,.179,.021,.48,"a67c59")
    front(m,.397,.797,.171,.06,.388,2,"4e777a")
    m.box(.32,.778,.349,.178,.383,.443,"668e84")
    for x in (.332,.638):
        m.box(x,.919,.025,.025,.022,.394,"83765e")
    paving(m,.679,.77,.257,.199,"89947c")
    paving(m,.71,.81,.193,.119,"a68665")
    paving(m,.801,.813,.012,.116,"d8cbb5")
    m.tree(.13,.867,.51,variant+2)
    m.shadows.append((.077,.12,.803,.562,.81))


def park(m, variant):
    paving(m,.033,.035,.934,.936,"85955d")
    paving(m,.092,.346,.827,.227,"c5b18d")
    paving(m,.385,.10,.215,.85,"c5b18d")
    m.box(.344,.312,.313,.304,.022,.088,"b9ad94")
    m.box(.380,.345,.242,.239,.082,.093,"518b94","glass")
    m.box(.481,.445,.043,.047,.093,.185,"adac92")
    for x, y, h in ((.23,.20,.61),(.75,.20,.56),(.79,.77,.60),(.22,.77,.52)):
        m.tree(x,y,h,variant)
    for x in (.22,.68):
        m.box(x,.604,.135,.048,.049,.092,"88684b")


def main():
    makers = (
        (lambda m, v: courtyard(m) if v else cottage(m), 1),
        (terrace, 2), (retail, 1), (school, 1), (park, 1),
    )
    assert len(makers) == len(KINDS)
    atlas = Image.new("RGBA", (4*WIDTH, len(KINDS)*2*HEIGHT))
    for i, (make, span) in enumerate(makers):
        for variant in range(2):
            model = Model()
            make(model, variant)
            for facing in range(4):
                frame = bake(model, span, facing, output_scale=2)
                left, top, right, bottom = frame.getbbox()
                assert 0 < left < right < WIDTH and 0 < top < bottom < HEIGHT
                assert frame.getchannel("A").getextrema() == (0, 255)
                atlas.paste(frame, (facing*WIDTH, (i*2+variant)*HEIGHT))
    output = HERE.parent / "src/visual-d2/architecture-d2.webp"
    atlas.save(output, lossless=True, method=6)
    print(f"{output.name} {atlas.width}x{atlas.height}, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
