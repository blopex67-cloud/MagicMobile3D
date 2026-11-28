# MagicMobile3D

Editor 3D móvil original en HTML, CSS y JavaScript con Three.js y Cordova. Toma como referencia general la organización de editores 3D para teléfono, sin copiar su marca, código o recursos.

## Funciones disponibles en esta etapa
- Interfaz horizontal con jerarquía, visor 3D, propiedades, Files y Terminal.
- Escena inicial sin coche: cubo editable, cámara y luz de referencia.
- Gizmos reales de mover, rotar y escalar; selección táctil en el viewport.
- Inspector editable de posición, rotación y escala.
- Añadir cubos, esferas, planos y luces.
- Importar modelos GLB/GLTF; se recomienda GLB autocontenido. Los archivos GLTF con recursos externos pueden necesitar sus dependencias por separado.
- Editor de JavaScript con API para crear/mover objetos y ejecutar scripts.
- Vista previa básica de la escena con Play/Stop.
- Guardado local de objetos básicos.
- GitHub Actions compila y publica un APK debug.

## Desarrollo local
```sh
npm install
npm run build
npx cordova platform add android@14.0.1
npx cordova plugin add cordova-plugin-screen-orientation@3.0.4
npx cordova build android --debug
```

La vista Play es una previsualización inicial; exportación de juegos, escenas persistentes con todos los recursos y herramientas de desarrollo más avanzadas quedan para siguientes etapas.
