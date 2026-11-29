# MagicMobile3D v0.18.1

Editor de escenas y juegos 3D para Android, con visor Three.js y proyectos Cordova. La programación de juego se hace mediante scripts **`.mg` con sintaxis estilo GDScript**. El editor HTML de gameplay y Python ya no aparecen en la interfaz.

## Lo de esta versión

- **Scripts separados por objeto:** al cambiar de fila, el editor guarda el script actual y carga el del nuevo objeto; objetos nuevos empiezan vacíos y la plantilla Player se agrega solo al elegirla.
- **Magic GDScript `.mg`:** editor único con abrir/guardar archivo, plantilla, líneas numeradas, errores rojos y panel ampliable. Scripts anteriores se archivan en las variantes de escena; no se ejecutan ni se traducen automáticamente.
- **Sintaxis GDScript compatible:** `extends Node3D`, `@export var`, `func _ready()`, `_process(delta)`, tipado básico, `if/elif/else`, ciclos, `Vector2/Vector3/Color`, acceso a `Input`, propiedades de nodo y funciones de escena. Referencia y límites: [MAGIC_SCRIPT_MG.md](MAGIC_SCRIPT_MG.md).
- **Un solo HUD integrado:** crea texto, botones y joystick; callbacks por toque e iconos SVG incluidos localmente. Ya no hay importación de iconos desde Internet.
- **Assets/nodos añadidos:** `PostProcess` con bloom, viñeta, grano y saturación; `Area3D` con detección de entradas simplificada. Hay luces, cámara, partículas, audio, primitivas, modelos importados y entorno de escena.
- **Iconos del editor:** SVG locales en las herramientas y en Assets, sin descargar colecciones externas.

## Ejemplo `.mg`

```gdscript
extends Node3D

@export var move_speed: float = 4.5

func _ready():
    enable_joystick()
    add_hud_text("PUNTOS: 0", 5, 5)

func _process(delta: float):
    var direction = Vector3(joystick_x(), 0, joystick_y())
    position.x += direction.x * move_speed * delta
    position.z += direction.z * move_speed * delta
```

## Importante sobre la compatibilidad

El motor del editor sigue siendo Three.js/Cordova; `.mg` utiliza un traductor integrado que implementa un **subconjunto** de GDScript. No es el motor Godot ni ejecuta toda la API de Godot: físicas, `match`, clases personalizadas, shaders y otras funciones de Godot no se convierten automáticamente. Esta limitación está descrita en la guía para que no se confunda una compilación exitosa con soporte total de GDScript.

Los sistemas actuales de partículas son puntos animados ligeros, y `Area3D` comprueba intersecciones de cajas delimitadoras en Play; no son simulaciones físicas avanzadas. Build/compilación no equivale a prueba visual y táctil en el teléfono.
