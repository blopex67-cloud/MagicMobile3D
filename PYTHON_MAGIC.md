# Python 3 en MagicMobile3D (v0.17.0)

**Python 3 es el único lenguaje de programación para la lógica del juego.** Los scripts se ejecutan en el intérprete Skulpt incluido localmente en la APK. El panel **Interfaz HTML** es una herramienta separada para diseñar la apariencia de menús, no un segundo lenguaje para programar gameplay. No hace falta internet para ejecutar Python.

Skulpt no es CPython completo: tiene compatibilidad con sintaxis Python 3 y una parte de su biblioteca estándar (aproximadamente Python 3.7), sin extensiones nativas ni todos los paquetes de CPython. Tiene un límite de instrucciones por ejecución para evitar que un ciclo infinito congele el editor.

## Control táctil del jugador

```python
activar_joystick()
velocidad = 4.5

def actualizar(delta, tiempo):
    mover(joystick_x() * velocidad * delta, 0, joystick_y() * velocidad * delta)

al_actualizar(actualizar)
```

`activar_joystick()` muestra el joystick de compatibilidad en Play si no hay uno agregado al HUD. También puedes colocar **HUD Joystick** desde Assets en el editor 2D; el script lee ese control con `joystick_x()` y `joystick_y()`.

## HUD, botones e interacción

```python
texto_hud('PUNTOS: 0', 5, 5)
boton_hud('SALTO', 80, 82)

def saltar():
    mover(0, 1, 0)

al_tocar_hud('SALTO', saltar)
```

- `texto_hud(texto, x, y)` y `boton_hud(texto, x, y)` crean elementos HUD. Las posiciones son porcentajes (0–100).
- `joystick_hud()` crea un joystick HUD si aún no hay uno.
- `al_tocar_hud(etiqueta, funcion)` ejecuta una función al tocar el botón con esa etiqueta.
- `cambiar_texto_hud(etiqueta_actual, nuevo_texto)` cambia texto de un elemento existente.
- `mover_hud(etiqueta, x, y)` cambia su posición.
- `mostrar_hud(etiqueta, visible=True)` muestra u oculta el elemento.
- `al_tocar_ui(accion, funcion)` escucha los botones del panel Interfaz HTML con `data-action="accion"`.

## Partículas y creación de escena

```python
crear_particulas('Lluvia', 180, 0.8, 0.06, '#88bbff', 'lluvia', 0, 0, 0)
crear_particulas('Chispas', 70, 1.4, 0.045, '#ffcc44', 'chispas', 0, 1, 0)
```

- `crear_particulas(nombre, cantidad, velocidad, tamano, color, tipo, x, y, z)` crea un sistema ligero de puntos animados y devuelve su nombre.
- Tipos disponibles: `fuego`, `chispas`, `lluvia` y `nieve`. Cantidad: hasta 500 por sistema.
- `configurar_particulas(nombre, cantidad=None, velocidad=None, tamano=None, color=None, tipo=None)` cambia un sistema por su nombre; deja argumentos como `None` para conservar su valor.
- `crear_cubo`, `crear_esfera`, `crear_cilindro`, `crear_cono` y `crear_toroide` aceptan nombre y posición x/y/z y devuelven el nombre creado. Usa ese nombre en `mover_objeto(nombre, x, y, z)`, `rotar_objeto(...)`, `escalar_objeto(...)` o `color_objeto(nombre, color)`.
- `crear_luz(nombre, color, intensidad, alcance, x, y, z)` agrega una luz puntual y devuelve su nombre.

Las partículas son un sistema básico y optimizado para móvil, no un simulador avanzado de fluidos o fuego volumétrico.

## Movimiento, apariencia, sonido y mundo

- `mover(dx, dy, dz)` desplaza el objeto que tiene el script; `mover_a(x, y, z)` coloca ese objeto en una posición. `# @export velocidad: float = 4.5` crea una propiedad editable en Inspector; el script la lee con `valor_exportado('velocidad', 4.5)`. También admite `int`, `number`, `string` y `bool`.
- `rotar(x, y, z)` establece rotación en grados; `escalar(x, y=None, z=None)` cambia escala uniforme o por eje.
- `posicion_x()`, `posicion_y()` y `posicion_z()` leen la posición.
- `cambiar_color('#rrggbb')` cambia el material/color del objeto actual.
- `configurar_mundo(ambiente, sol, color_ambiente, niebla, color_niebla, niebla_inicio, niebla_fin)` ajusta iluminación ambiental y niebla.
- `reproducir_animacion('Walk')` reproduce un clip del modelo actual.
- `reproducir_sonido('Audio Source 1')` reproduce un Audio Source ya configurado.
- `vibrar(milisegundos=40)` solicita vibración si el dispositivo/navegador lo permite.
- `mensaje(texto)` y `print(texto)` muestran mensajes en la consola.
- `al_actualizar(funcion)` llama `funcion(delta, tiempo)` en cada frame de Play.

## Guardado y compatibilidad

Los scripts Python se guardan por objeto. Si una escena antigua tenía JavaScript o Script español, ese texto se conserva en sus variantes antiguas; al abrir **Coding** por primera vez, el objeto se cambia a Python y se prepara el controlador Python. El código antiguo no se ejecuta automáticamente y no se traduce, para evitar convertirlo mal.

El runtime local de Skulpt y su biblioteca estándar se incluyen bajo licencia MIT en `public/vendor/` junto con el archivo de licencia.
