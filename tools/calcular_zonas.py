"""
Calcula las zonas de coincidencia entre obras (catalogo/zonas.json).

Solo mira píxeles: no usa títulos, fechas, carpetas ni descripciones.
Busca tres tipos de rima entre zonas de distintas obras:
  forma  - manchas completas (regiones de color que no tocan el borde), comparadas por su silueta
  linea  - dirección y densidad de los trazos en una cuadrícula
  color  - color de la zona (percentiles en Lab), solo en zonas con color suficiente
Uso:  python tools/calcular_zonas.py      (desde la raíz del repo; requiere numpy, opencv-python, pillow)
"""
import json, itertools, collections, os
import numpy as np, cv2
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cat = json.load(open(os.path.join(RAIZ, "catalogo", "catalogo.json"), encoding="utf-8"))
archivos = [p["archivo"] for p in cat["piezas"]]
clave = lambda a: os.path.splitext(os.path.basename(a))[0]

def cargar(a, lado):
    im = Image.open(os.path.join(RAIZ, a)); im.seek(0); im = im.convert("RGB"); im.thumbnail((lado, lado))
    return np.asarray(im)

cv2.setRNGSeed(0)                      # mismo resultado cada vez
zonas = collections.defaultdict(list)
def agregar(a, A, b, B, tipo, d):
    for (x, X, y, Y) in ((a, A, b, B), (b, B, a, A)):
        zonas[clave(x)].append(dict(x=X["x"], y=X["y"], w=X["w"], h=X["h"], a=clave(y),
                                    ax=Y["x"], ay=Y["y"], aw=Y["w"], ah=Y["h"], t=tipo, d=round(float(d), 3)))

# ---------- forma: manchas completas ----------
manchas = {}
for a in archivos:
    img = cargar(a, 400); h, w = img.shape[:2]
    lab = cv2.cvtColor(img, cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(np.float32)
    _, lbl, cent = cv2.kmeans(lab, 7, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1), 10, cv2.KMEANS_PP_CENTERS)
    lbl = lbl.reshape(h, w); lista = []
    for k in range(7):
        m = cv2.morphologyEx((lbl == k).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        n, cc, st, _ = cv2.connectedComponentsWithStats(m)
        for i in range(1, n):
            area = st[i, 4] / (h * w); x, y, bw, bh = st[i, :4]
            if not (0.008 < area < 0.3) or x == 0 or y == 0 or x + bw >= w or y + bh >= h: continue
            C = cent[k]
            if C[0] > 235 and np.hypot(C[1] - 128, C[2] - 128) < 8: continue          # pared / papel blanco
            cs, _ = cv2.findContours((cc == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            c = max(cs, key=cv2.contourArea)
            sol = cv2.contourArea(c) / (cv2.contourArea(cv2.convexHull(c)) + 1e-6)
            lista.append(dict(c=c, x=x / w, y=y / h, w=bw / w, h=bh / h, area=area, sol=sol))
    manchas[a] = lista
pares = []
for a, b in itertools.combinations(archivos, 2):
    mejor = None
    for A in manchas[a]:
        for B in manchas[b]:
            if abs(np.log(A["area"] / B["area"])) > 1.2: continue
            d = cv2.matchShapes(A["c"], B["c"], cv2.CONTOURS_MATCH_I1, 0) + abs(A["sol"] - B["sol"]) * 1.5
            if A["sol"] > 0.93 and B["sol"] > 0.93: d += 0.5          # rectángulos y óvalos simples no cuentan
            if mejor is None or d < mejor[0]: mejor = (d, A, B)
    if mejor: pares.append((mejor[0], a, mejor[1], b, mejor[2]))
for d, a, A, b, B in sorted(pares, key=lambda t: t[0])[:40]:
    if d < 0.35: agregar(a, A, b, B, "forma", d)

# ---------- línea y color: cuadrícula 3x3 y 6x6 ----------
celdas = []
for ia, a in enumerate(archivos):
    img = cargar(a, 480); H, W = img.shape[:2]
    for n in (3, 6):
        for i in range(n):
            for j in range(n):
                y0, y1, x0, x1 = int(i * H / n), int((i + 1) * H / n), int(j * W / n), int((j + 1) * W / n)
                p = img[y0:y1, x0:x1]
                lab = cv2.cvtColor(p, cv2.COLOR_RGB2LAB).astype(np.float32)
                g = cv2.cvtColor(p, cv2.COLOR_RGB2GRAY).astype(np.float32)
                gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
                mag, ang = np.hypot(gx, gy), np.arctan2(gy, gx) % np.pi
                hist = np.histogram(ang, bins=8, range=(0, np.pi), weights=mag)[0]; hist = hist / (hist.sum() + 1e-6)
                info = lab[..., 0].std() + lab[..., 1].std() + lab[..., 2].std()
                if info < 18: continue                                     # zonas planas no cuentan
                color = np.concatenate([np.percentile(lab.reshape(-1, 3), q, axis=0) for q in (10, 50, 90)]) / 255
                celdas.append(dict(img=ia, x=x0 / W, y=y0 / H, w=(x1 - x0) / W, h=(y1 - y0) / H,
                                   color=color, linea=np.r_[hist, (mag > 40).mean()],
                                   croma=float(np.hypot(color[4] * 255 - 128, color[5] * 255 - 128)), bordes=float((mag > 40).mean())))
imgs = np.array([c["img"] for c in celdas])
for tipo, filtro in (("color", lambda c: c["croma"] > 12), ("linea", lambda c: c["bordes"] > 0.08)):
    X = np.array([c[tipo] for c in celdas]); X = (X - X.mean(0)) / (X.std(0) + 1e-6)
    D = np.sqrt(((X[:, None] - X[None]) ** 2).sum(-1)); D[imgs[:, None] == imgs[None]] = np.inf
    cand = []
    for a, b in itertools.combinations(range(len(archivos)), 2):
        ia, ib = np.where(imgs == a)[0], np.where(imgs == b)[0]
        sub = D[np.ix_(ia, ib)]; i, j = np.unravel_index(sub.argmin(), sub.shape)
        A, B = celdas[ia[i]], celdas[ib[j]]
        if filtro(A) and filtro(B): cand.append((sub[i, j], a, A, b, B))
    for d, a, A, b, B in sorted(cand, key=lambda t: t[0])[:30]: agregar(archivos[a], A, archivos[b], B, tipo, d)

# ---------- máximo 7 zonas por obra: las más fuertes, con socios distintos ----------
for k in zonas:
    vistos, quedan = set(), []
    for z in sorted(zonas[k], key=lambda z: z["d"]):
        if (z["a"], z["t"]) in vistos: continue
        vistos.add((z["a"], z["t"])); quedan.append(z)
    zonas[k] = quedan[:7]
salida = os.path.join(RAIZ, "catalogo", "zonas_nuevas.json")   # no pisa las zonas publicadas; revisar y renombrar a zonas.json
json.dump(zonas, open(salida, "w"), separators=(",", ":"))
print(len(zonas), "obras con zonas,", sum(len(v) for v in zonas.values()), "zonas")
