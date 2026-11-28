# Script español de MagicMobile3D (v0.12)

No es un reemplazo de JavaScript: es una capa didáctica que traduce estas órdenes a JavaScript estándar. Para código más completo usa la pestaña **JavaScript (ECMAScript)** o el botón **Prompt IA**. La pestaña **HTML UI** solo define la apariencia de menús/HUD.

## Ejemplo: movimiento táctil

```text
al iniciar
  activar joystick
  velocidad 4.5
fin
al actualizar
  mover x con joystick.x
  mover z con joystick.y
fin
```

## Órdenes reconocidas

- `al iniciar` / `al comenzar` abre instrucciones de arranque.
- `al actualizar` / `en cada fotograma` abre instrucciones que se repiten cada frame.
- `fin` termina la sección actual.
- `activar joystick` o `joystick activar` activa el joystick táctil.
- `velocidad 4.5` establece la rapidez usada por las órdenes de movimiento.
- `mover x con joystick.x` — también admite `y` o `z` y `joystick.y`.
- `rotar y 90 grados` — admite ejes x/y/z y valores negativos/decimales.
- `crear cubo "Pared"` — acepta cubo, esfera, cilindro, cono o toroide.
- `mostrar texto "Puntos: 0" en x 5 y 5` crea un texto HUD.
- `reproducir animación "Walk"` reproduce un clip del modelo.
- `al tocar "PAUSA"` registra acciones para un botón HUD del mismo texto.
- `mostrar mensaje "Listo"` escribe en la salida del script.
- Las líneas que empiezan con `#` son comentarios.

El editor informa la línea que no reconozca antes de ejecutar. Usa los nombres de botones HUD idénticos en `al tocar`.
