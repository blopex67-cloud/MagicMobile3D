# MagicMobile3D v0.17.1

Editor Android de escenas y juegos 3D hecho con Three.js, HTML/CSS y Cordova. Para los scripts de juego, **Python es ahora el único lenguaje disponible**. El editor HTML aparte solo diseña la apariencia de menús e interfaces; no es un segundo lenguaje de gameplay.

## Python para crear e interactuar

El runtime local basado en Skulpt ejecuta código Python dentro de la APK. Se puede usar Python para mover objetos, leer el joystick, crear y manejar HUD, reaccionar a botones, crear sistemas de partículas, luces y mallas, cambiar colores/ambiente, reproducir animaciones y sonido y escribir callbacks por frame. La referencia completa con ejemplos está en [PYTHON_MAGIC.md](PYTHON_MAGIC.md).

Ejemplo de controlador:

```python
activar_joystick()
velocidad = 4.5

def actualizar(delta, tiempo):
    mover(joystick_x() * velocidad * delta, 0, joystick_y() * velocidad * delta)

al_actualizar(actualizar)
```

Los proyectos antiguos con scripts JavaScript o Español Magic conservan el texto en sus variantes guardadas; al abrir Coding por primera vez, se prepara el script Python. Los scripts antiguos no se ejecutan ni se traducen automáticamente.

## v0.17.1: corrección de visibilidad HUD

- Corregido `mostrar_hud(etiqueta, visible)` para ocultar con False/0 y mostrar con True/1.

## v0.17.0: Python como único lenguaje de gameplay

- Coding ofrece exclusivamente Python 3 para scripts de juego. Interfaz HTML queda separada y solo crea pantallas visuales.
- Amplié la API Python: crear HUD/botones/joystick, reaccionar al toque, cambiar texto/posición/visibilidad, crear sistemas de partículas fuego/chispas/lluvia/nieve y configurarlos, crear y modificar mallas por nombre, luces, mundo, color, audio, animaciones, vibración y propiedades exportadas.
- Los scripts JavaScript/Español antiguos se conservan archivados por objeto, no se ejecutan y no se convierten automáticamente.

## Funciones actuales del editor

- **2D / HUD** edita solamente el HUD; la escena 3D no se muestra en ese modo. Botones, texto y joystick se ven en Play, no encima del editor 3D.
- **Coding** abre Python 3, con consola de errores rojos, mensajes de éxito verdes, números de línea y panel ampliable.
- **Interfaz HTML** es independiente y sirve para dibujar menús/HUD visuales; botones con `data-action` se pueden manejar desde Python con `al_tocar_ui(...)`.
- WorldEnvironment3D ofrece HDRI, luz ambiental, luz solar, niebla y sombras. Audio Source acepta audios locales. GPUParticles3D ofrece un sistema ligero de partículas puntuales apto para móvil.
- Modelos GLB/GLTF/FBX y escenas se guardan localmente; los recursos de modelos/audio usan IndexedDB.

## Alcance y compatibilidad

Skulpt no es CPython completo: ejecuta scripts Python con modo Python 3 y una parte de su biblioteca estándar, pero no ofrece todas las versiones de CPython, paquetes externos ni extensiones nativas. Los sistemas de partículas actuales son puntos animados ligeros, no simulación volumétrica avanzada. La compilación de una APK no sustituye la prueba visual y táctil en un teléfono.

El runtime Skulpt y su licencia MIT están en `public/vendor/`.
