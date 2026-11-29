# MagicMobile3D v0.19.1

Editor móvil de escenas 3D y juegos Android con Three.js/Cordova. Los scripts de juego usan **Lua 5.3** mediante Fengari, incluido en la APK.

## Cambios de v0.19.1

- El HUD de la plantilla de jugador ahora es opcional: ya no añade textos ni botones por defecto.
- Los elementos generados por un script son temporales, se limpian al volver a ejecutarlo o salir de Play y no contaminan los guardados.
- Limpieza de widgets HUD duplicados idénticos que quedaron de ejecuciones previas.
- API Lua ampliada: sistemas de partículas configurables, materiales GLSL/ShaderMaterial, uniforms, raycast, grupos, transformaciones y emisión.
- Pruebas de Lua 5.3 y del aislamiento/limpieza de recursos por objeto.

Consulta [LUA_SCRIPT.md](LUA_SCRIPT.md) para la API, ejemplos y límites. El shader personalizado usa GLSL de Three.js/WebGL y está limitado por la GPU y el rendimiento del Android. Esto no convierte el motor en Godot ni agrega por sí solo física AAA, herramientas de animación avanzadas ni funciones nativas del sistema. La compilación automática tampoco sustituye probar la APK en el teléfono.
