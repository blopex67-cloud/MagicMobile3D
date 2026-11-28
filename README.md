# MagicMobile3D

Editor de creación 3D/2D para Android hecho con HTML, CSS y JavaScript, usando Three.js y Cordova.

## Funciones de esta versión
- Modo Play: oculta cuadrículas, ejes, selección y gizmos; Play se puede detener desde el botón superior o «Salir de Play».
- Scripts JavaScript asociados a cada objeto: selecciona el objeto y abre «JavaScript de este objeto» o la pestaña Coding. El script queda guardado en el objeto y se ejecuta al iniciar Play.
- API inicial de scripts: `api.object`, `api.addCube(nombre)`, `api.addSphere(nombre)`, `api.move(x,y,z)`, `api.moveSelected(x,y,z)`, `api.rotate(x,y,z)`, `api.setColor(hex)`, `api.onUpdate(({object,time,delta,THREE}) => {})` y `api.log(...)`.
- Importar GLB, GLTF, FBX y OBJ. GLB es preferible para recursos autocontenidos; materiales/texturas externos de FBX/OBJ/GLTF pueden necesitar recursos junto al archivo.
- Modo 2D con vista ortográfica, cuadrícula XY y formas 2D editables.
- Gizmos de mover, rotar y escalar y campos de transformación.
- Acciones visibles vinculadas a funciones; se retiraron controles decorativos sin acción.
- Guardado local de primitives y scripts.

## Build Android
GitHub Actions compila el APK debug y lo publica como archivo directo en la Release correspondiente.
