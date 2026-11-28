# MagicMobile3D v0.7.0

Editor de creación 3D/2D para Android hecho en HTML, CSS y JavaScript con Three.js y Cordova.

## Funciones
- Proyecto nuevo vacío: solo aparece la cuadrícula; no se añaden cubo, suelo, cámara ni luces de escena automáticamente.
- Panel **Assets** ordenado por meshes 3D, importación, luces/cámara, HUD y biblioteca de iconos.
- HUD Text/Button e iconos colocables en la vista **2D / HUD**. Se guardan y aparecen en la pantalla al ejecutar Play; no se confunden con los controles del editor.
- El script puede crear HUD con `api.addHudText('SCORE: 0', 5, 5)`, `api.addHudButton('PAUSA', 80, 8)` o `api.addHudImage('https://.../icon.svg', 5, 5)`. Para acciones de botón: `api.onHudClick('PAUSA', () => api.log('Pausa'));`. Estos HUD se colocan en 2D / HUD y se muestran sobre el juego durante Play.
- Importar imágenes/iconos por URL HTTPS desde Assets; iconos comunes integrados también.
- Añadir una **Game Camera** y escoger cuál es la principal. Play renderiza desde esa cámara.
- Arrastrar una fila sobre otra en Hierarchy hace que el primer objeto sea hijo del segundo; por ejemplo, arrastra Camera sobre Player y seguirá su movimiento.
- Player + joystick, scripts JavaScript por objeto, importación GLB/GLTF/FBX/OBJ y modos 3D/2D.
- Modo Android inmersivo sin barras del sistema y pantalla completa.

## Build
GitHub Actions compila y publica el APK debug en la Release de la versión.
