# MagicMobile3D

Editor 3D móvil original, construido con HTML, CSS, JavaScript, Three.js y Cordova. Inspirado en la categoría de editores 3D para teléfono; no utiliza la marca ni recursos de terceros propietarios.

## Funciones iniciales
- Visor 3D y cámara orbitable mediante gestos táctiles.
- Añadir cubos, esferas, planos y luces.
- Seleccionar elementos desde la jerarquía y editar posición.
- Importar archivos GLB/GLTF desde el dispositivo.
- Guardar una escena básica localmente.
- Workflow de GitHub Actions para generar APK debug.

## Desarrollo
```sh
npm install
npm run build
npx cordova platform add android@14.0.1
npx cordova build android --debug
```

El APK generado por Actions aparece como artefacto descargable del workflow.
