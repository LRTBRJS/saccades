// ========================================
// SYSTEM V2 — campo + sácadas
// Base: V1 (proximidad, dominancia, memoria con fuga, inercia).
// Nuevo: cada obra tiene zonas que coinciden visualmente con zonas de otras obras
// (calculadas solo con píxeles: forma, línea, color). Son invisibles.
// Si la mirada (el cursor) se sostiene sobre una zona de la obra dominante,
// la otra obra empieza a filtrarse por esa zona. Si la intención se sostiene,
// la otra obra emerge desde ese mismo punto y se vuelve dominante.
// Sin click. Sin interfaz. El campo nunca desaparece: se reorganiza.
// ========================================

const stage = document.getElementById("stage");

const config = {
  baseSpeed: 0.002,
  irregularity: 0.6,
  attractionRadius: 260,
  cargaSubida: 0.55,   // qué tan rápido se filtra la otra obra (por segundo)
  cargaFuga: 0.9,      // qué tan rápido se pierde la filtración al salir de la zona
  baseW: 150
};

let zoom = 1;
let cursorX = innerWidth / 2, cursorY = innerHeight / 2;
let dominante = null;
const obras = [];

function semilla(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296); }

Promise.all([
  fetch("catalogo/catalogo.json").then(r => r.json()),
  fetch("catalogo/zonas.json").then(r => r.json())
]).then(([cat, zonas]) => {

  const porClave = {};

  cat.piezas.forEach((p, i) => {
    const clave = p.archivo.split("/").pop().replace(/\.[^.]+$/, "");
    const r = semilla(clave);

    const el = document.createElement("div");
    el.className = "obra";
    const img = document.createElement("img");
    img.src = p.archivo;
    el.appendChild(img);
    stage.appendChild(el);

    // comportamiento individual (lenta / media / rápida), como V1
    const q = r();
    const factor = q < 0.2 ? 0.2 + r() * 0.3 : q < 0.8 ? 0.5 + r() * 0.5 : 1.0 + r() * 0.6;

    const o = {
      id: p.id, clave, el, img, factor,
      actividad: 0,
      hx: 0, hy: 0,                                   // casa en el campo (relativa), se reparte abajo
      x: 0, y: 0,                                     // centro actual (px)
      escala: 1, escalaForzada: null,
      ar: 1, zonas: (zonas[clave] || []).map(z => ({ ...z, carga: 0 })),
      opacidad: 1
    };

    img.onload = () => { o.ar = img.naturalWidth / img.naturalHeight || 1; construirFiltros(o); };

    obras.push(o);
    porClave[clave] = o;
  });

  // repartir casas: cuadrícula suelta con variación
  {
    const n = obras.length, cols = Math.ceil(Math.sqrt(n * innerWidth / innerHeight)), filas = Math.ceil(n / cols);
    obras.forEach((o, i) => {
      const r = semilla(o.clave + "c");
      o.hx = ((i % cols) + 0.5 + (r() - 0.5) * 0.6) / cols;
      o.hy = (Math.floor(i / cols) + 0.5 + (r() - 0.5) * 0.6) / filas;
      o.x = o.hx * innerWidth; o.y = o.hy * innerHeight;
    });
  }

  // filtro: en cada zona, una ventana que muestra la zona correspondiente de la otra obra
  function construirFiltros(o) {
    for (const z of o.zonas) {
      const otra = porClave[z.a];
      if (!otra) continue;
      const f = document.createElement("div");
      f.className = "filtro";
      f.style.left = z.x * 100 + "%";
      f.style.top = z.y * 100 + "%";
      f.style.width = z.w * 100 + "%";
      f.style.height = z.h * 100 + "%";
      // la imagen de la otra obra, escalada para que su zona llene exactamente esta ventana
      f.style.backgroundImage = `url("${otra.img.src}")`;
      f.style.backgroundSize = `${100 / z.aw}% ${100 / z.ah}%`;
      f.style.backgroundPosition = `${z.aw < 1 ? (z.ax / (1 - z.aw)) * 100 : 0}% ${z.ah < 1 ? (z.ay / (1 - z.ah)) * 100 : 0}%`;
      z.filtro = f;
      o.el.appendChild(f);
    }
  }

  // ========================================
  // ENTRADA: rueda = intensidad (como V1)
  // ========================================
  stage.addEventListener("wheel", e => {
    e.preventDefault();
    const noise = 1 + (Math.random() - 0.5) * config.irregularity;
    zoom += e.deltaY * -config.baseSpeed * noise;
    zoom = Math.max(0.5, Math.min(zoom, 6));
  }, { passive: false });

  addEventListener("mousemove", e => { cursorX = e.clientX; cursorY = e.clientY; });
  addEventListener("touchmove", e => { const t = e.touches[0]; cursorX = t.clientX; cursorY = t.clientY; }, { passive: true });
  addEventListener("resize", () => { for (const o of obras) { o.x = o.hx * innerWidth; o.y = o.hy * innerHeight; } });

  // ========================================
  // CICLO
  // ========================================
  let antes = performance.now();
  function ciclo(ahora) {
    const dt = Math.min(0.05, (ahora - antes) / 1000); antes = ahora;
    let max = 0, candidato = null;

    // lo que está al frente bajo el cursor es lo que se mira (las de abajo quedan tapadas)
    const deFrente = [...obras].sort((a, b) => b.escala - a.escala);
    const bajoCursor = deFrente.find(o => { const w = config.baseW * o.escala, h = w / o.ar; return Math.abs(cursorX - o.x) < w / 2 && Math.abs(cursorY - o.y) < h / 2; });

    for (const o of obras) {
      const w = config.baseW * o.escala, h = w / o.ar;
      const dx = Math.max(0, Math.abs(cursorX - o.x) - w / 2), dy = Math.max(0, Math.abs(cursorY - o.y) - h / 2);
      let proximidad = o === bajoCursor ? 1 : Math.max(0, 1 - Math.hypot(dx, dy) / config.attractionRadius);
      if (o !== bajoCursor && dx === 0 && dy === 0) proximidad = 0.1;   // tapada

      // memoria con fuga
      o.actividad += proximidad * 0.01;
      o.actividad *= proximidad < 0.2 ? 0.985 : 0.995;

      // influencia: la cercanía manda; lo lejano se comprime cuando hay intensidad (el campo cede)
      const influencia = proximidad ** 2 * 1.2 + o.actividad * 0.15 + o.factor * 0.08;
      let meta = 1 + (zoom - 1) * influencia;
      meta *= Math.max(0.35, 1 - 0.14 * (zoom - 1) * (1 - proximidad));
      meta = Math.max(0.3, meta);

      if (o.escalaForzada !== null) {
        // después de una sácada, la escala forzada cede poco a poco a la escala del campo
        o.escalaForzada += (meta - o.escalaForzada) * 0.02;
        if (Math.abs(meta - o.escalaForzada) < 0.02) o.escalaForzada = null;
        o.escala = o.escalaForzada ?? meta;
      } else {
        o.escala += (meta - o.escala) * 0.08;      // inercia
      }

      // volver a casa (el campo se reorganiza despacio)
      if (o !== dominante) {
        o.x += (o.hx * innerWidth - o.x) * 0.01;
        o.y += (o.hy * innerHeight - o.y) * 0.01;
      }

      if (o.escala > max) { max = o.escala; candidato = o; }
    }

    // dominancia: la más grande, si cubre más de la mitad del campo
    if (candidato) {
      const w = config.baseW * candidato.escala, h = w / candidato.ar;
      dominante = (w * h) / (innerWidth * innerHeight) > 0.5 ? candidato : null;
    }

    // habitabilidad: la dominante responde con inercia y caída en bordes (V1)
    if (dominante) {
      const d = dominante, w = config.baseW * d.escala;
      const dx = cursorX - d.x, dy = cursorY - d.y, t = Math.hypot(dx, dy) / (w * 0.35);
      const caida = Math.max(0, 1 - t) ** 2;
      d.x += dx * caida * 0.004;
      d.y += dy * caida * 0.004;
    }

    // sácadas: zonas de la dominante bajo el cursor
    for (const o of obras) for (const z of o.zonas) {
      if (!z.filtro) continue;
      let dentro = false;
      if (o === dominante) {
        const w = config.baseW * o.escala, h = w / o.ar, x0 = o.x - w / 2, y0 = o.y - h / 2;
        const u = (cursorX - x0) / w, v = (cursorY - y0) / h;
        dentro = u > z.x && u < z.x + z.w && v > z.y && v < z.y + z.h;
      }
      z.carga = dentro ? Math.min(1, z.carga + config.cargaSubida * dt) : Math.max(0, z.carga - config.cargaFuga * dt);
      z.filtro.style.opacity = (z.carga ** 1.5).toFixed(3);
      if (z.carga >= 1) saltar(o, z);
    }

    // dibujar
    const orden = [...obras].sort((a, b) => a.escala - b.escala);
    orden.forEach((o, i) => {
      const w = config.baseW * o.escala, h = w / o.ar;
      o.el.style.width = config.baseW + "px";
      o.el.style.height = config.baseW / o.ar + "px";
      o.el.style.transform = `translate(${o.x - config.baseW / 2}px, ${o.y - config.baseW / o.ar / 2}px) scale(${o.escala})`;
      o.el.style.zIndex = i + 1;
      o.opacidad += ((o === dominante ? 1 : Math.min(1, 0.6 + o.escala * 0.15)) - o.opacidad) * 0.1;
      o.el.style.opacity = o.opacidad.toFixed(3);
    });

    requestAnimationFrame(ciclo);
  }
  requestAnimationFrame(ciclo);

  // ========================================
  // SÁCADA: la otra obra emerge desde la misma zona
  // ========================================
  function saltar(o, z) {
    const p = porClave[z.a];
    if (!p) return;
    for (const zz of o.zonas) zz.carga = 0;

    // rectángulo en pantalla de la zona actual
    const w = config.baseW * o.escala, h = w / o.ar;
    const zx = o.x - w / 2 + (z.x + z.w / 2) * w;
    const zy = o.y - h / 2 + (z.y + z.h / 2) * h;
    const zw = z.w * w;

    // la otra obra, escalada para que su zona tenga el mismo tamaño y caiga en el mismo punto
    const pw = zw / z.aw;
    const pEscala = pw / config.baseW, ph = pw / p.ar;
    p.escala = pEscala;
    p.escalaForzada = pEscala;
    p.x = zx - (z.ax + z.aw / 2) * pw + pw / 2;
    p.y = zy - (z.ay + z.ah / 2) * ph + ph / 2;
    p.opacidad = 1;

    // su nueva casa es donde emergió (el campo se reorganiza con el recorrido)
    p.hx = Math.min(0.92, Math.max(0.08, p.x / innerWidth));
    p.hy = Math.min(0.9, Math.max(0.1, p.y / innerHeight));
    p.actividad = Math.max(p.actividad, o.actividad) + 2;   // hereda la intención
    o.actividad = 0;                                         // la anterior la pierde
    o.escalaForzada = null;
    dominante = p;
  }
});
