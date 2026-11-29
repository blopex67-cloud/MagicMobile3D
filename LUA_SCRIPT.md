# Lua en MagicMobile3D (`.lua`)

MagicMobile3D ejecuta scripts usando **Fengari, una VM que implementa semántica de Lua 5.3 en JavaScript**. Ya no traduce GDScript. El editor Three.js/Cordova sigue siendo el motor de escenas; Lua controla las funciones que la app expone.

## Plantilla de jugador

```lua
local move_speed = 4.5
local acceleration = 12.0
local slide_friction = 2.5
local turn_speed = 10.0
local velocity_x = 0
local velocity_z = 0

function _ready()
    enable_joystick()
end

function _process(delta)
    -- El joystick siempre se interpreta desde la vista horizontal de la cámara.
    local yaw = camera_yaw()
    local stick_x = joystick_x()
    local forward_input = -joystick_y()

    local target_x = math.cos(yaw) * stick_x - math.sin(yaw) * forward_input
    local target_z = -math.sin(yaw) * stick_x - math.cos(yaw) * forward_input
    local length = math.sqrt(target_x * target_x + target_z * target_z)
    if length > 1 then
        target_x = target_x / length
        target_z = target_z / length
        length = 1
    end

    if length > 0.05 then
        target_x = target_x * move_speed
        target_z = target_z * move_speed
        local blend = math.min(acceleration * delta, 1)
        velocity_x = velocity_x + (target_x - velocity_x) * blend
        velocity_z = velocity_z + (target_z - velocity_z) * blend

        local facing = math.atan(-velocity_x, -velocity_z)
        local diff = math.atan(math.sin(facing - self.rotation.y), math.cos(facing - self.rotation.y))
        self.rotation.y = self.rotation.y + diff * math.min(turn_speed * delta, 1)
    else
        local friction = math.exp(-slide_friction * delta)
        velocity_x = velocity_x * friction
        velocity_z = velocity_z * friction
        if math.abs(velocity_x) < 0.02 then velocity_x = 0 end
        if math.abs(velocity_z) < 0.02 then velocity_z = 0 end
    end

    self.position.x = self.position.x + velocity_x * delta
    self.position.z = self.position.z + velocity_z * delta
end
```

Asigna un script `.lua` por objeto. `function _ready()` corre al iniciar Play; `_process(delta)` corre cada frame. También se admiten `_physics_process(delta)`, `_input(event)` y `_exit_tree()` como callbacks; `_physics_process` se llama por frame, no es un paso de física fija.

## Lua y sandbox

El parser y la VM implementan **Lua 5.3**: funciones, closures, tablas, metatables, loops, coroutines, manejo de errores y bibliotecas `math`, `string`, `table`, `utf8` y `coroutine`. Cada script tiene un entorno aislado. Se omiten `io`, `os`, `debug`, `package`, `require` y carga dinámica de código para no dar acceso al sistema de archivos o a módulos nativos desde el editor móvil. El runtime no es LuaJIT ni tiene módulos C.

## API de MagicMobile3D

- **Transformar el objeto asignado:** `self.position`, `self.rotation`, `self.scale`; son objetos Three.js accesibles desde Lua. `self` es el objeto que lleva el script.
- **Crear mallas:** `add_cube(name)`, `add_sphere(name)`, `add_cylinder(name)`, `add_cone(name)`, `add_torus(name)`.
- **Crear y actualizar HUD a color:** `add_hud_text(text, x, y, estilo)`, `add_hud_button(text, x, y, icon, estilo)`, `add_hud_joystick()`, `on_hud_pressed(label, callback)`, `set_hud_text(widget, text)`, `set_hud_position(widget, x, y)`, `set_hud_style(widget, estilo)`. El estilo acepta `color`, `backgroundColor`, `borderColor`, `fontFamily`, `fontWeight`, `fontSize`, `radius`, `padding`, `borderWidth`, `opacity`, `textShadow`, `boxShadow`. `x` e `y` son porcentajes; conserva la referencia retornada.
- **Partículas:** `create_dust({count=280, color="#d7d1c0", size=0.16})` crea motas de polvo suave alrededor del objeto que tiene el script. `create_particles({name="Chispas", count=240, speed=1.8, size=0.12, color="#ffbb55", preset="sparks", spread=2.5, gravity=-9.8, opacity=0.9, blending="additive", x=0, y=1, z=0})` permite partículas configurables. Cantidad hasta 2000; los emisores Lua siguen al objeto dueño. Presets: `dust`/`polvo`, `fuego`, `chispas`/`sparks`, `lluvia`/`rain`, `nieve`/`snow`. El rendimiento depende de la GPU y la cantidad.
- **Shaders GLSL personalizados:** `create_shader_material(vertexSource, fragmentSource)`, `create_shader("rainbow")` o `create_rainbow_shader()`, `apply_shader(material)`/`set_shader_material(material)` y `set_shader_uniform(material, name, value)`. `apply_rainbow_shader()` aplica el preset animado directamente al objeto que lleva el script. Usa GLSL compatible con WebGL/Three.js; está limitado por el móvil/GPU y no equivale a Shader Graph ni a shaders de Godot.
- **Iluminación:** `create_light(name, color, intensity, distance, x, y, z)`, `set_emission(self, color, intensity)`.
- **Postprocesado:** `create_post_process({enabled=true, bloom=0.8, threshold=0.75, vignette=0.35, grain=0.08, saturation=1})` y `set_post_process({...})`. Bloom consume GPU y los efectos se muestran durante Play.
- **Entorno:** `set_world_environment({ambient=2, sunIntensity=3, fogEnabled=true, fogNear=20, fogFar=70})`.
- **Escena y transformaciones:** `get_node(name)`, `get_node_or_null(name)`, `add_group(name)`, `add_child(node)`, `queue_free(node)`, `create_camera()`, `create_follow_camera(distance,height)` (cámara de tercera persona orbitable), `create_first_person_camera(eyeHeight)` (cámara de primera persona orbitable y oculta las mallas del jugador durante Play), `create_area3d(name)`, `set_position(node,x,y,z)`, `translate(node,x,y,z)`, `set_rotation(node,x,y,z)` (grados), `set_scale(node,x,y,z)`, `look_at(node,x,y,z)`, `set_visible(node,bool)`, `raycast(origin,direction,maxDistance)`.
- **Área de detección:** `body_entered.connect(function(body) ... end)`; las entradas se detectan con cajas delimitadoras simplificadas, no con físicas completas.
- **Animación y sonido:** `play_animation(name)`, `play_sound(name)`, `create_audio_source(name)`. Para que suene, importa primero un audio en un `Audio Source` desde Assets; luego el script puede reproducirlo por nombre.
- **Entrada:** `Input.is_action_pressed("jump")`, `Input.get_vector("left", "right", "up", "down")`, `enable_joystick()`, `joystick_x()`, `joystick_y()`, `camera_yaw()` (ángulo horizontal de la cámara activa, en radianes). `jump`, flechas y WASD están mapeados en el editor.
- **Utilidades:** `Vector2(x,y)`, `Vector3(x,y,z)`, `Color(value)`, `Time.get_ticks_msec()`, `move_toward(a,b,amount)`, `move_and_slide()`, `print(...)`.

Las tablas Lua de opciones se copian a valores JavaScript antes de entregarlas al editor. No se instala ni descarga ningún script Lua durante la ejecución; el runtime queda dentro de la APK.

## Alcance real

Esto habilita **el lenguaje Lua 5.3 y una API amplia del editor**, pero no convierte Three.js en Godot ni expone automáticamente cada módulo del sistema, plugins nativos, funciones de Android o APIs nuevas que todavía no estén implementadas en `createLuaHostApi()`. `move_and_slide()` solo integra velocidad por frame; no añade colisiones físicas. Scripts infinitos o muy costosos pueden trabar la interfaz. La lista anterior limita bibliotecas del sistema, pero no es una caja de arena de seguridad fuerte porque los scripts pueden manipular los objetos Three.js expuestos; ejecuta únicamente scripts de confianza.

Los scripts `.mg` anteriores se guardan en las variantes del proyecto como contenido heredado y no se ejecutan como Lua. Abre Coding para comenzar un script `.lua` nuevo; no hay conversión automática de GDScript a Lua.

## Ejemplo de HUD dinámico y efectos

```lua
local score = 0
local label
function _ready()
    label = add_hud_text("Puntos: 0", 5, 5)
    local button = add_hud_button("Sumar", 80, 82, "jump")
    on_hud_pressed("Sumar", function()
        score = score + 1
        set_hud_text(label, "Puntos: " .. score)
    end)
    create_post_process({enabled=true, bloom=0.65, vignette=0.25})
    create_particles({name="Chispas", preset="chispas", count=60, x=0, y=1, z=0})
end
```

## Shader animado desde Lua

El shader se compila en la GPU del dispositivo al aplicarlo. Es GLSL de Three.js/WebGL, no HLSL ni el lenguaje de materiales de Godot. Mantén el shader compacto y pruébalo en el Android objetivo; una compilación GLSL inválida aparece en la consola de Coding.

```lua
local shader
function _ready()
    shader = create_shader_material([[
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    ]], [[
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
            float pulse = 0.65 + 0.35 * sin(uTime * 3.0 + vUv.y * 5.0);
            gl_FragColor = vec4(uColor * pulse, 1.0);
        }
    ]])
    apply_shader(shader)
    set_shader_uniform(shader, "uColor", Color("#35cfff"))
end

function _process(delta)
    set_shader_uniform(shader, "uTime", Time.get_ticks_msec() / 1000.0)
end
```

Los objetos, partículas, HUD y materiales creados por el script se tratan como recursos de ejecución: al volver a ejecutar ese objeto o salir de Play, el editor los limpia para que no se acumulen ni queden guardados por accidente. El HUD fijo que se añade desde la pestaña 2D/HUD sí se conserva en la escena. Al cargar un proyecto antiguo también se eliminan widgets HUD exactamente duplicados (mismo tipo, texto y posición), que podían quedar por ejecuciones anteriores.

### HUD a color, polvo y cámara que sigue al jugador

```lua
local hpText

function _ready()
    -- Elige tú los colores: no hay textos añadidos automáticamente.
    hpText = add_hud_text("VIDA 100/100", 5, 5, {
        color = "#ecfff4",
        backgroundColor = "#10251ddd",
        borderColor = "#50e090",
        fontSize = 17,
        fontWeight = "bold",
        radius = 10,
        padding = 9,
        boxShadow = "0 0 12px #20df8a88"
    })
    add_hud_button("ATACAR", 82, 82, "sword", {
        color = "#ffffff",
        backgroundColor = "#b52145ee",
        borderColor = "#ff9aaa",
        fontSize = 15,
        radius = 18,
        padding = 12
    })
    create_dust({count=320, size=0.18, spread=3.5, color="#d8d0bd"})
    create_follow_camera(5.5, 2.4)
end
```

La cámara sigue al objeto dueño del script (este ejemplo lo usa como jugador). También puedes mover una cámara ya parentada desde la jerarquía: al renderizar Play se actualizan su matriz mundial y las transformaciones de sus padres.
