---
name: pasar-a-mobile
description: Planifica la fase nativa con Capacitor (Android e iOS) para una PWA que ya funciona. Usar solo después de validar el MVP.
disable-model-invocation: true
---

Esta fase empaqueta una app que ya es mobile first. No arregla usabilidad.

## Antes de empezar

Frená si falta algo:
- [ ] MVP cerrado con decisión "seguir" y `npm run ux` en verde
- [ ] Un motivo concreto para ser nativa: tiendas, notificaciones, micrófono en segundo plano, cámara. Si no hay, alcanza con la PWA
- [ ] iOS: acceso a una Mac con Xcode o a un servicio de compilación en la nube. Desde Windows solo se compila Android
- [ ] Cuentas de desarrollador de las tiendas (las crea y paga el usuario)

Consultá la documentación vigente de Capacitor antes de elegir versiones y plugins. No uses versiones de memoria.

## Partes

Escribí docs/plan/PLAN_FASE-<n>.md con estas partes, ajustadas al proyecto:

1. **Android corre** [con el usuario]: plataforma, `webDir`, script que hace build y sync, app abierta en un celular real
2. **Acceso nativo:** el login con ventana emergente de Google no funciona dentro del WebView; usar un plugin nativo. App Check con Play Integrity y App Attest
3. **Permisos y plugins:** solo los que usa el MVP. Pedirlos en el momento de uso y resolver el "no"
4. **Se siente nativa:** márgenes seguros, teclado que no tapa el campo activo, botón atrás de Android, barra de estado, pantalla de inicio, sin conexión
5. **iOS corre** [con el usuario]: lo mismo en un iPhone real
6. **Tiendas** [con el usuario]: ícono, capturas, política de privacidad, declaración de datos, firma. Primero prueba interna, después público

## Reglas

- La web sigue funcionando después de cada parte: `npm run verificar` en verde
- Código nativo detrás de un servicio propio, con alternativa web
- Las claves de firma no van a git
- Cada parte termina con una prueba `(humano)` en un celular real. El emulador no alcanza
