# Magic GDScript en MagicMobile3D (`.mg`)

MagicMobile3D usa **sintaxis estilo GDScript** en scripts `.mg`, adaptada al motor 3D Three.js que ya usa la app. Los archivos se ejecutan sin conexión dentro de la app. **No son ejecutados por Godot**: esta versión convierte un subconjunto del lenguaje GDScript a JavaScript para el runtime Three.js. Por eso no incluye el motor, clases, físicas ni bibliotecas completas de Godot; características avanzadas como `match`, `class`, `enum`, `await` y anotaciones personalizadas no están implementadas.

## Primer script

```gdscript
extends Node3D

@export var move_speed: float = 4.5

func _ready():
    enable_joystick()
    add_hud_text("PUNTOS: 0", 5, 5)
    add_hud_button("SALTAR", 82, 80, "jump")
    on_hud_pressed("SALTAR", _on_jump)

func _process(delta: float):
    var direction = Vector3(joystick_x(), 0, joystick_y())
    position.x += direction.x * move_speed * delta
    position.z += direction.z * move_speed * delta

func _on_jump():
    position.y += 1.0
```

Guarda cada script con la extensión `.mg`; desde Coding puedes abrir o exportar el archivo. También puedes asignar un script por objeto y pulsar **Play**.

## Ciclo y propiedades

- `func _ready():` se ejecuta una vez al iniciar el objeto.
- `func _process(delta):` se ejecuta cada frame de Play.
- `func _physics_process(delta):` también se ejecuta en el ciclo de Play, pero todavía no es un paso de física fija.
- `@export var nombre: float = 1.0` agrega una propiedad editable en Inspector y disponible en el script.
- Variables tipadas comunes, `var`, `const`, `if/elif/else`, `for`, `while`, `return`, asignaciones `+=/-=`, operadores lógicos, `range()`, `Vector2`, `Vector3` y `Color` están disponibles en el subconjunto implementado.
- `extends Node`, `Node2D`, `Node3D` y `CharacterBody3D` se aceptan como declaraciones descriptivas de compatibilidad; los nodos siguen siendo objetos Three.js, no clases Godot reales.

## API de escena

Las primitivas se agregan a la escena y devuelven su objeto para guardar en una variable:

```gdscript
var cube = create_cube("Caja")
cube.position = Vector3(2, 1, 0)
cube.rotation.y = deg_to_rad(25)
```

Funciones disponibles en el script:

- `add_hud_text(text, x=5, y=5)`, `add_hud_button(text, x=75, y=80, icon="")` y `add_hud_joystick()` crean HUD con posiciones porcentuales.
- `on_hud_pressed(label, callback)` llama al callback al tocar un botón HUD.
- Iconos HUD locales: `play`, `pause`, `jump`, `hand`, `bag`, `heart`, `gear`, `sword`; ningún icono necesita descargarse de internet.
- `create_particles({name, count, speed, size, color, preset, x, y, z})` crea partículas ligeras; `preset` puede ser `fuego`, `chispas`, `lluvia` o `nieve`.
- `create_light(name, color, intensity, distance, x, y, z)` crea una luz puntual.
- `set_post_process({enabled, bloom, threshold, vignette, grain, saturation})` activa postprocesado. Bloom usa GPU adicional.
- `set_world_environment(settings)` actualiza iluminación y niebla.
- `get_node("Nombre")`, `add_child(node)` y `queue_free(node)` permiten buscar, agrupar y retirar objetos Three.js.
- `Input.is_action_pressed("ui_left")` y `Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")` leen teclado/joystick virtual.
- `position`, `rotation`, `rotation_degrees`, `scale`, `self`, `delta`, `velocity`, `move_and_slide()`, `move_toward()`, `Time`, `randf()`, `randi()`, `lerp()`, `clamp()`, `deg_to_rad()` y `rad_to_deg()` tienen compatibilidad básica. `move_and_slide()` solo integra la velocidad por frame; no hay colisiones físicas ni suelo de Godot.
- `print()`, `push_warning()` y `push_error()` escriben en la consola de Coding.

## Area3D y detección

`Area3D` en esta versión es una zona visual editable que comprueba intersecciones de cajas delimitadoras de objetos en Play, no un motor de física. En su script:

```gdscript
func _ready():
    body_entered.connect(_on_body_entered)

func _on_body_entered(body):
    print("Entró: ", body.name)
```

## Límite importante

Esta compatibilidad GDScript es deliberadamente parcial. No es correcto prometer que cualquier proyecto/script Godot funcione al copiarlo: recursos, nodos, señales, InputMap, shaders y física completos de Godot requieren el motor Godot y no existen en el runtime Three.js. La consola muestra errores de compilación/ejecución cuando una estructura no está implementada.
