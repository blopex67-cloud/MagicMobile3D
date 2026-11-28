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

## v0.12.0: HUD canvas, WorldEnvironment3D, audio, particles and Spanish scripts
- HUD widgets are explicitly overlaid on the 2D viewport/grid, editable by touch, and an empty-canvas hint points to Assets > HUD Text / HUD Button.
- JavaScript tab is labeled ECMAScript/gameplay (not HTML). HTML UI stays separate; its `data-action` buttons can be handled with `api.onUiAction`.
- New Script español mode translates a small documented command language to JavaScript. Example:

```text
al iniciar
  activar joystick
  velocidad 4.5
fin
al actualizar
  mover x con joystick.x
  mover z con joystick.y
fin
```

- New WorldEnvironment3D node controls HDRI, ambient color/intensity, direct sun brightness, sky brightness, fog, and renderer shadows.
- Audio Source accepts local audio files, saves them in IndexedDB, supports volume/loop/test playback and 3D attenuation when Web Audio spatial panning is available.
- GPUParticles3D-style point particles are a lightweight mobile-friendly Three.js points system with editable count, speed, size and color.

## v0.13.0: Python 3 scripting
- Added an offline Python editor powered by the bundled Skulpt runtime, with Python 3 mode enabled. Scripts are executed as Python source; they are not transpiled to JavaScript.
- Each object keeps separate Python and JavaScript script variants. Python API includes joystick movement, frame callbacks, transforms, HUD, animation and particle helpers. A single Coding tab contains a language selector for JavaScript, Python 3, Español Magic, and HTML UI.
- Skulpt's runtime and standard library are bundled locally, so Python scripts do not need an internet connection. Skulpt is a Python 3.7-ish implementation, not CPython; some standard-library modules and native packages are not available. License is included at `public/vendor/SKULPT-LICENSE.txt`.
- API reference and example: [PYTHON_MAGIC.md](PYTHON_MAGIC.md).

## v0.16.0: more comfortable Coding and visible errors
- Added synchronized line numbers, a larger code surface, and an expand/reduce editor button. On landscape phones, Coding uses nearly the full viewport while keeping the output console visible.
- The console marks script errors in red, successful runs in green, and normal status/log output separately. Errors during Play are reported in the expanded console as well as a toast.

## v0.15.1: script-activated joystick display fix
- Fixed the legacy/script-enabled joystick remaining hidden by an inline `display:none` set before the gameplay script ran. `enableJoystick()` now updates both its visibility class and inline display state.
- The Player + joystick JavaScript and Python controller templates continue to activate the legacy joystick when no HUD joystick has been placed.

## v0.15.0: editable HUD joystick and controls
- Added a **HUD Joystick** asset that can be placed and scaled in the 2D HUD canvas. It appears as a live touch controller during Play and exposes joystick input to JavaScript/Python game scripts.
- Existing script-activated joystick remains available when a scene has no placed HUD joystick; duplicate on-screen joysticks are prevented.
- Added the joystick to the empty HUD canvas hint so the Assets workflow is clear.

## v0.14.0: compact Coding and HUD-only 2D editor
- Replaced separate JavaScript/Python/Spanish/HTML tabs with a single **Coding** tab and language selector.
- Removed the AI prompt button and related UI.
- The 2D / HUD workspace is only for arranging HUD elements: all 3D scene objects are hidden there. Pressing Play from that workspace returns to the 3D scene before starting, so it cannot accidentally launch an orthographic 2D game.
- HUD widgets and the virtual joystick are hidden from the 3D editor and shown only in HUD-edit mode or while Play is running.
- HTML UI preview appears in the 2D/HUD workspace; the actual game HUD and menus appear during Play.
