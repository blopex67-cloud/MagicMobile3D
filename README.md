# MagicMobile3D v0.9.0

Editor 2D/3D Android en JavaScript, HTML y CSS, basado en Three.js y Cordova.

## Cambios de esta versión
- Resaltado de sintaxis JavaScript en tema oscuro: comentarios, palabras clave, strings, números y API tienen colores distintos.
- Vista **2D / HUD** renderiza solo cuadrícula y nodos de interfaz; los modelos, luces y cámaras 3D se ocultan. Al volver a 3D se restauran.
- Árbol de nodos 2D en Hierarchy. Selecciona un HUD para editar texto, posición, tamaño y URL de icono; se puede borrar desde Inspector.
- Assets ya no incluye una librería de iconos para la interfaz del editor. En Assets > Button Icon crea un botón HUD con una imagen HTTPS que aparece dentro del botón, tanto en Play como en el editor 2D.
- Scripts admiten propiedades exportadas estilo Godot con comentarios como `// @export var speed: number = 3.5`. En el script usa `api.exportValue('speed', 3.5)`; la propiedad queda editable y guardada en Inspector.
- Los modelos importados se guardan como blobs en IndexedDB del dispositivo y la escena guarda su referencia y transform; al abrir la app vuelven a cargarse.
- Animaciones de modelos GLB/GLTF/FBX se muestran en Inspector para previsualizar. Desde JavaScript: `api.animationNames(object)` y `api.playAnimation(object, 'Walk')`.
- La plantilla Player incluye joystick y propiedades editables para velocidad, umbral, animación Idle y Walk.

## HUD desde JavaScript
- `api.addHudText('SCORE: 0', 5, 5)`
- `api.addHudButton('PAUSA', 80, 8, 'https://sitio/icon.svg')`
- `api.onHudClick('PAUSA', () => api.log('Pausa'))`

Usa Guardar para persistir escena, jerarquía, HUD, referencias de assets, scripts y sus propiedades en el teléfono. La app inicia un proyecto nuevo vacío, con solo la cuadrícula.

- v0.9.0: inspector and navigation lists support vertical touch scrolling on Android.

- v0.9.0: HUD touch drag uses cancel-safe pointer listeners, keeps controls inside the canvas, autosaves edits, shows fallback on broken remote icons, and offsets newly created widgets to avoid stacking.

## v0.10.0: Play reset, material editor and scene skies
- Stopping Play restores every registered object and descendant local transform to the state at Play start; play-created scene roots are removed.
- Inspector material controls edit tint, metalness and roughness, or apply/remove a local PBR set.
- Inspector Scene · Sky supports Brown Photostudio 02 and Autumn Forest 01 2K HDRIs, with offline loading, environment reflections and local persistence. The 2D editor keeps its plain canvas.
- Bundled offline CC0 Poly Haven maps: Aerial Rocks 02 and Concrete Floor 02 (2K base color, OpenGL normal and roughness). Asset list and licenses: `public/assets/ASSET_LICENSES.txt`.

## v0.11.0: HTML UI, extra PBR and modeling tools
- Added a separate HTML UI editor with a live in-editor preview and a safe HUD/menu starter template. HTML is used for the screen layout; JavaScript remains available for gameplay behavior. Buttons can emit `magicmobile:ui-action` events using `data-action`.
- Added four offline Poly Haven CC0 PBR sets at 1K: Oak Wood Planks, Rusty Metal, Brick 4, and Grass Ground. Each includes base color, OpenGL normal, and roughness maps.
- Added Cylinder, Cone, and Torus mesh assets; Duplicate and Reset Transform actions; and a 0.5-unit translation snap toggle.
