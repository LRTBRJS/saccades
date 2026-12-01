# saccades

Campo de imágenes que se recorre por proximidad, intensidad y mirada sostenida.

No hay clic.
No hay interfaz.
No hay jerarquía fija.

Las imágenes no se abren: se vuelven dominantes dentro del campo.
Y desde un fragmento de una imagen puede emerger otra.

**En línea:** https://lrtbrjs.github.io/saccades/

---

## Cómo se recorre

1. **Campo.** Las obras flotan dispersas, cada una con su propio ritmo (lenta, media, rápida).
2. **Proximidad + rueda.** Acercar el cursor a una obra y girar la rueda le da intensidad. La obra crece y el resto del campo se comprime (no desaparece).
3. **Dominancia.** Cuando una obra ocupa más de la mitad del campo, domina. Se puede recorrer: responde con inercia y sus bordes ceden.
4. **Filtración.** Cada obra tiene zonas invisibles que riman con zonas de otras obras. Si el cursor se sostiene sobre una de ellas, la otra obra empieza a asomarse por esa zona. Si el cursor se va, la filtración se pierde (memoria con fuga).
5. **Salto (sácada).** Si la intención se sostiene, la otra obra emerge desde ese mismo punto, con su zona exactamente donde estaba la anterior, y hereda la dominancia. Su nueva casa en el campo es donde emergió: el campo se reorganiza con el recorrido.

Las sácadas son los saltos del ojo entre puntos de fijación. Aquí el salto no va de imagen a imagen, sino de fragmento a fragmento.

---

## Las zonas: rimas calculadas solo con píxeles

Las conexiones entre obras no salen de títulos, fechas, series, carpetas ni interpretaciones. Las calcula `tools/calcular_zonas.py` mirando solo la imagen. Busca tres tipos de rima:

- **forma**: manchas completas (regiones de color que no tocan el borde), comparadas por su silueta
- **línea**: dirección y densidad de los trazos
- **color**: color de la zona, solo donde hay color suficiente

La única decisión humana es *qué* mirar (forma, línea, color); *qué rima con qué* lo deciden las imágenes. Algunas rimas que aparecieron solas: la mancha de *Cassandra Complex* con el mapa de *Carbon Footprints Hut Hunt*, la cubeta de *Mid Urban Haiku* con el escalón de *Cassandra Complex*, el degradado de *No me toques* con el de *Todo sucede adentro*.

---

## Estructura

```
index.html              el campo (V2)
src/system-v2.js        comportamiento: proximidad, dominancia, memoria, inercia, filtración, salto
catalogo/catalogo.json  obras del campo (id, archivo, título, año — título y año no se muestran)
catalogo/zonas.json     zonas de rima entre obras (las que se usan en el sitio)
assets/obra/            imágenes para web (máx. 1600 px)
tools/calcular_zonas.py calcula las zonas a partir de las imágenes
docs/system-core.md     reglas del sistema (V1 + V2)
about.html              página mínima (año, contacto)
```

`id` es el número de la obra en el archivo personal `E:\OBRA` (formato AAMMDD; `2300xx` = año conocido, día no).

---

## Agregar obra

1. Poner la imagen en `assets/obra/` (JPG/PNG/GIF, máx. ~1600 px por lado).
2. Agregarla a `catalogo/catalogo.json`.
3. Correr `python tools/calcular_zonas.py` (requiere `numpy`, `opencv-python`, `pillow`). Genera `catalogo/zonas_nuevas.json`; revisarlo y renombrarlo a `zonas.json`.

El cálculo es reproducible (semilla fija), pero no idéntico a la primera versión publicada de `zonas.json`, que se conserva tal cual.

---

## Estado

V2 — prueba con 17 obras (2022–2025).

## Líneas abiertas

- **el salto**: el momento en que un fragmento se vuelve otra obra
- **la vibración / el glitch**: la irregularidad de la intensidad, el temblor de la filtración cuando dos zonas compiten
- **el campo**: que guarde la forma que le deja el recorrido
- celular: no hay rueda; falta el gesto que dé intensidad
- más obra = más rimas posibles

---

Eluart B. Barajas — eluart@gmail.com
