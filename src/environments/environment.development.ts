// src/environments/environment.development.ts
export const environment = {
  firebase: {
    apiKey: 'AIzaSyB02bV1j1q9To97Lju1x9X_m9bRgrkCk0Q',
    authDomain: 'glosar-3338d.firebaseapp.com',
    projectId: 'glosar-3338d',
    storageBucket: 'glosar-3338d.firebasestorage.app',
    messagingSenderId: '492452280602',
    appId: '1:492452280602:web:d691044e371a5777f314a3',
  },
  // Clave de sitio de Fraud Defense (reCAPTCHA Enterprise) para App Check (es pública)
  recaptchaSiteKey: '6LeU00ouAAAAAGDNDdiMaAVC5_TC4wONF8DTvUAa',
  // ID de cliente OAuth web para Google Calendar (es público). Vacío: la agenda funciona sin Google Calendar
  googleClientId: '',
  useEmulators: true,
  // Modo de depuración (parte 23): muestra en la consola el texto exacto que se manda a la IA
  mostrarEnviosIa: true,
};
