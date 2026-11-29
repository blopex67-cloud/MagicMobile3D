# MagicMobile3D v0.19.2

Editor móvil de escenas 3D y juegos Android con Three.js/Cordova. Lua 5.3 corre con Fengari integrado en la APK.

## Cambios de v0.19.2

- Corregido el puente de referencias Lua ↔ Three.js que impedía resolver shaders y widgets HUD que Lua creaba y devolvía.
- El preset `create_shader("rainbow")` / `apply_rainbow_shader()` agrega un material arcoíris animado; los shaders GLSL personalizados aceptan uniforms y se limpian con el script.
- `create_dust()` emite polvo con sprite suave, valores adecuados por defecto y ligado al objeto que lleva el script; partículas configurables siguen disponibles.
- HUD Lua con colores, fondo, borde, tipografía, tamaño, sombra, radio, opacidad y padding; los estilos se conservan al guardar la escena. La plantilla no genera HUD por defecto.
- `create_follow_camera()` agrega una cámara de seguimiento ligada al jugador, compensa escalas del modelo y actualiza la matriz mundial correctamente al renderizar cámaras parentadas.
- Pruebas del puente para shader arcoíris, partículas de polvo, estilo HUD y cámara de seguimiento.

Consulta [LUA_SCRIPT.md](LUA_SCRIPT.md) para ejemplos y límites. Los shaders son GLSL de Three.js/WebGL; el resultado visual y el rendimiento dependen de la GPU del dispositivo. Build y pruebas automáticas no sustituyen una prueba visual/táctil en el teléfono.
