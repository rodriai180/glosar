// Preparación compartida de los tests *.emu.spec.ts (corren con npm run test:emu)
import { provideFirebaseApp } from '@angular/fire/app';
import { provideAuth } from '@angular/fire/auth';
import { provideFirestore } from '@angular/fire/firestore';
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getFirestore, setDoc } from 'firebase/firestore';
import { filter, firstValueFrom, Observable } from 'rxjs';
import { nuevaClave } from '../cifrado/cifrado';
import { ClaveService } from '../cifrado/clave.service';
import { DatosConsulta, DatosInforme } from '../consultas/consultas.service';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { TipoConsulta } from '../shared/modelo';

export const projectId = 'demo-glosar';

// Una app de Firebase por archivo de test (nombre distinto): los emuladores se conectan una sola vez por instancia
export function emuladores(nombre: string) {
  const app = initializeApp({ projectId, apiKey: 'demo', authDomain: `${projectId}.firebaseapp.com` }, nombre);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);

  // Clave de datos ya desbloqueada, en lugar de la que la médica abre con su frase (esa se prueba en cifrado/)
  let clave: CryptoKey | null = null;
  const claveDePrueba = { clave: () => clave, usar: () => clave!, olvidar: () => undefined };

  return {
    auth,
    providers: [
      provideFirebaseApp(() => app),
      provideAuth(() => auth),
      provideFirestore(() => firestore),
      { provide: ClaveService, useValue: claveDePrueba },
    ],
    // El emulador de Auth acepta un id token de Google sin firmar
    iniciarSesion: async (email: string) => {
      clave ??= await nuevaClave();
      return signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${email}`, email, name: email, email_verified: true })));
    },
  };
}

// Entorno para cargar o borrar datos sin pasar por las reglas
export function entornoDePrueba() {
  return initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8080 } });
}

// Habilita médicas en medicos/{email}. clearFirestore() también las borra: llamar antes de cada test
export function habilitar(env: RulesTestEnvironment, ...emails: string[]) {
  return env.withSecurityRulesDisabled(async (contexto) => {
    for (const email of emails) {
      await setDoc(doc(contexto.firestore(), 'medicos', email), { nombre: email, email, plantillaPredeterminadaId: null });
    }
  });
}

export function borrarCuentas() {
  return fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });
}

// Primer valor que cumple la condición (los listeners de Firestore emiten varias veces)
export function hasta<T>(observable: Observable<T>, condicion: (valor: T) => boolean) {
  return firstValueFrom(observable.pipe(filter(condicion)));
}

// Datos de una consulta nueva con la plantilla de Medicina interna (como la abre "Nueva consulta")
export function nuevaConsulta(fecha: Date, motivo: string, tipo: TipoConsulta = 'Control'): DatosConsulta {
  const { id, nombre, secciones } = PLANTILLAS_DE_TIPO['Medicina interna'];
  return { fecha, tipo, tipoHistoria: 'Medicina interna', plantilla: { id, nombre, secciones }, motivo };
}

// Un informe por secciones con una sola sección de texto
export function informeDeTexto(texto: string): DatosInforme {
  const plantilla = PLANTILLAS_DE_TIPO['Medicina interna'];
  return { secciones: [{ titulo: 'Plan', campos: [{ nombre: 'Plan', tipo: 'texto', valor: texto }] }], plantillaId: plantilla.id, plantillaNombre: plantilla.nombre };
}
