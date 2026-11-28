# MagicMobile3D

Editor de creación 3D/2D para Android hecho con HTML, CSS y **JavaScript**, usando Three.js y Cordova.

## Funciones de esta versión
- Modo Play oculta cuadrícula, ejes y gizmos; puedes salir desde el botón de arriba.
- Scripts JavaScript asociados a cada objeto y ejecutados durante Play.
- Plantilla «Player + joystick» que asigna un control táctil a un objeto seleccionado.
- Importar GLB, GLTF, FBX y OBJ.
- Modo 2D con vista ortográfica, cuadrícula XY y formas planas editables.
- Gizmos de mover, rotar y escalar.
- Guardado local de objetos y scripts.

La plantilla usa `api.enableJoystick()`, `api.joystick.x`, `api.joystick.y` y `api.onUpdate(({object,time,delta,THREE}) => {})`.
