# Python 3 en MagicMobile3D (v0.13.0)

La pestaña **Python** ejecuta código Python directamente con el intérprete Skulpt integrado y guardado dentro de la APK; no convierte el archivo a JavaScript ni necesita conexión. Skulpt ofrece compatibilidad con la sintaxis y biblioteca estándar de Python 3 (aproximadamente Python 3.7), pero no es CPython y no incluye todas sus bibliotecas ni extensiones nativas.

## Ejemplo: controlador táctil

```python
activar_joystick()
velocidad = 4.5

def actualizar(delta, tiempo):
    mover(joystick_x() * velocidad * delta, 0, joystick_y() * velocidad * delta)

al_actualizar(actualizar)
```

## Funciones del editor

- `activar_joystick()` activa el joystick virtual.
- `joystick_x()` y `joystick_y()` devuelven valores de -1 a 1.
- `al_actualizar(funcion)` llama a `funcion(delta, tiempo)` cada frame mientras Play está activo.
- `mover(dx, dy, dz)` desplaza el objeto actual; `mover_a(x, y, z)` fija su posición.
- `rotar(x, y, z)` establece la rotación en grados.
- `posicion_x()`, `posicion_y()`, `posicion_z()` leen la posición del objeto actual.
- `al_tocar_hud('PAUSA', funcion)` llama la función al tocar un botón HUD con esa etiqueta.
- `al_tocar_ui('start', funcion)` escucha un botón HTML cuyo atributo sea `data-action="start"`.
- `crear_cubo(nombre)`, `crear_esfera(nombre)`, `crear_cilindro(nombre)`, `crear_cono(nombre)` y `crear_toroide(nombre)` agregan mallas.
- `texto_hud(texto, x, y)` y `boton_hud(texto, x, y)` agregan elementos al HUD.
- `reproducir_animacion('Walk')` reproduce una animación del modelo actual.
- `crear_particulas()` agrega un sistema de partículas.
- `mensaje(texto)` escribe una salida del script. La instrucción Python `print(...)` también aparece en la salida.

En el panel de código, **Prompt IA Python** copia una instrucción para pedir a una IA código Python compatible con estas funciones. Los archivos Python se guardan por objeto y son independientes de las variantes JavaScript y del lenguaje de comandos en español.

El runtime local de Skulpt y su biblioteca estándar se incluyen bajo licencia MIT en `public/vendor/` junto con el archivo de licencia.
