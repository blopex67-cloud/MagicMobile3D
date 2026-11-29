# MagicMobile3D v0.19.0

Editor móvil de escenas 3D y juegos Android con Three.js/Cordova. Los scripts de juego ahora usan **Lua 5.3** mediante Fengari, un intérprete de Lua implementado en JavaScript incluido en la APK. La interfaz ya no ofrece el editor GDScript parcial.

## Cambios de v0.19.0

- Motor de lenguaje Lua 5.3 integrado y probado con bucles, tablas, closures, metatables, callbacks y errores de sintaxis.
- Scripts `.lua` por objeto, con `_ready`, `_process`, `_physics_process`, `_input`, `_exit_tree`, plantilla, importación y exportación.
- API Lua para transformar y crear objetos, HUD, botones/joystick, partículas, luces, entorno, postprocesado, áreas, cámara, sonido y animación.
- Entorno aislado: sin `io`, `os`, `debug`, `package`, `require` ni módulos nativos.
- El script antiguo `.mg` se conserva como variante heredada y no se interpreta como Lua.

Consulta [LUA_SCRIPT.md](LUA_SCRIPT.md) para la guía y las limitaciones. Lua es el lenguaje real 5.3; los servicios para controlar la escena son las APIs que MagicMobile3D expone, no la API de Godot. Las pruebas automáticas/build no sustituyen una prueba táctil en Android.
