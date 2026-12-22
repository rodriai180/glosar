import { DOCUMENT, EnvironmentInjector, Injectable, inject, signal } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Bytes, doc, Firestore, getDoc, serverTimestamp } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { ClaveMedica, Envoltorio } from '../shared/modelo';
import {
  desenvolver,
  envolver,
  EnvoltorioCrudo,
  nuevaClave,
  nuevoCodigo,
  normalizarCodigo,
} from './cifrado';

export const MINIMO_FRASE = 12;
export const MINUTOS_SIN_USO = 30;

// Provisorio, para probar la app: mientras la médica no crea su frase en Configuración, la clave de datos se envuelve
// con esta frase fija, que está en el código. Hasta entonces los datos de los pacientes no quedan protegidos
export const FRASE_PROVISORIA = 'glosar: frase provisoria, sin proteccion';
// Una sola iteración: esa frase no protege nada, y así se reconoce sin derivar ninguna clave
export const ITERACIONES_PROVISORIA = 1;

// null si la frase nueva sirve; si no, el motivo
export function problemaFraseNueva(frase: string, repetir: string) {
  if (frase.length < MINIMO_FRASE) return `La frase tiene que tener al menos ${MINIMO_FRASE} caracteres.`;
  return frase === repetir ? null : 'Las frases no coinciden.';
}

const aFirestore = ({ sal, iteraciones, claveEnvuelta }: EnvoltorioCrudo): Envoltorio => ({
  sal: Bytes.fromUint8Array(sal),
  iteraciones,
  claveEnvuelta: Bytes.fromUint8Array(claveEnvuelta),
});

const deFirestore = ({ sal, iteraciones, claveEnvuelta }: Envoltorio): EnvoltorioCrudo => ({
  sal: sal.toUint8Array(),
  iteraciones,
  claveEnvuelta: claveEnvuelta.toUint8Array(),
});

// La clave de datos de la médica. Vive solo en memoria: se olvida al cerrar sesión, al recargar la página
// o a los 30 minutos sin uso (tocar la pantalla, una tecla o grabar en vivo). En Firestore está envuelta con la frase y con el código de recuperación (claves/{uid})
@Injectable({ providedIn: 'root' })
export class ClaveService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly actual = signal<CryptoKey | null>(null);
  private readonly provisoria = signal(false);
  private temporizador?: ReturnType<typeof setTimeout>;

  readonly clave = this.actual.asReadonly();
  // La clave está envuelta con la frase provisoria: la médica todavía no creó la suya
  readonly sinFrase = this.provisoria.asReadonly();

  constructor() {
    const actividad = () => this.actual() && this.enUso();
    this.documento.addEventListener('pointerdown', actividad);
    this.documento.addEventListener('keydown', actividad);
  }

  // La clave para cifrar o descifrar; si no está desbloqueada es un error de la app (las rutas exigen desbloquear)
  usar() {
    const clave = this.actual();
    if (!clave) throw new Error('La clave de datos no está desbloqueada.');
    return clave;
  }

  private ref() {
    return enContexto(this.injector, () =>
      doc(this.firestore, 'claves', this.auth.currentUser!.uid),
    );
  }

  private async leer() {
    const documento = await enContexto(this.injector, () => getDoc(this.ref()));
    return documento.data() as ClaveMedica | undefined;
  }

  // Si la médica ya creó su frase (si no, hay que crearla antes de usar la app)
  async existe() {
    return !!(await this.leer());
  }

  // Devuelve el código de recuperación, para que la médica lo guarde: no se puede volver a ver
  async crear(frase: string, iteraciones?: number) {
    const clave = await nuevaClave();
    const codigo = nuevoCodigo();
    const uid = this.auth.currentUser!.uid;
    const datos = {
      ownerId: uid,
      frase: aFirestore(await envolver(clave, frase, iteraciones)),
      recuperacion: aFirestore(await envolver(clave, normalizarCodigo(codigo))),
      creado: serverTimestamp(),
      actualizado: serverTimestamp(),
    };
    await this.registro.guardar((lote) => lote.set(this.ref(), datos), 'crear', 'clave', uid, null);
    this.desbloqueada(clave);
    return codigo;
  }

  // Sin frase propia la app se abre sola: la primera vez crea la clave con la frase provisoria, después la desenvuelve
  // (exportable, para poder envolverla con la frase de la médica). false si la médica ya tiene su frase
  async abrirSinFrase() {
    const guardada = await this.leer();
    if (guardada && guardada.frase.iteraciones !== ITERACIONES_PROVISORIA) return false;
    this.provisoria.set(true);
    if (guardada)
      this.actual.set(await desenvolver(deFirestore(guardada.frase), FRASE_PROVISORIA, true));
    else await this.crear(FRASE_PROVISORIA, ITERACIONES_PROVISORIA);
    return true;
  }

  // Reemplaza la frase provisoria por la de la médica; devuelve un código de recuperación nuevo
  async crearFrase(frase: string) {
    const codigo = await this.envolverDeNuevo(this.usar(), frase);
    this.provisoria.set(false);
    this.enUso();
    return codigo;
  }

  // Lanza SecretoIncorrecto si la frase no es la correcta
  async desbloquear(frase: string) {
    const { frase: envoltorio } = (await this.leer())!;
    this.desbloqueada(await desenvolver(deFirestore(envoltorio), frase));
  }

  // El código es de un solo uso: se envuelve la clave con la frase nueva y con un código nuevo, que se devuelve
  async recuperar(codigo: string, fraseNueva: string) {
    const { recuperacion } = (await this.leer())!;
    const clave = await desenvolver(deFirestore(recuperacion), normalizarCodigo(codigo), true);
    const codigoNuevo = await this.envolverDeNuevo(clave, fraseNueva);
    this.desbloqueada(clave);
    return codigoNuevo;
  }

  // Envuelve la clave con una frase nueva y con un código nuevo, que se devuelve; los dos en la misma escritura
  private async envolverDeNuevo(clave: CryptoKey, frase: string) {
    const codigo = nuevoCodigo();
    const cambios = {
      frase: aFirestore(await envolver(clave, frase)),
      recuperacion: aFirestore(await envolver(clave, normalizarCodigo(codigo))),
      actualizado: serverTimestamp(),
    };
    await this.registro.guardar(
      (lote) => lote.update(this.ref(), cambios),
      'editar',
      'clave',
      this.auth.currentUser!.uid,
      null,
    );
    return codigo;
  }

  olvidar() {
    clearTimeout(this.temporizador);
    this.actual.set(null);
    this.provisoria.set(false);
  }

  private desbloqueada(clave: CryptoKey) {
    this.actual.set(clave);
    this.enUso();
  }

  // Cada toque, tecla o tramo grabado en vivo reinicia la cuenta; a los 30 minutos sin uso se olvida la clave
  // y hay que volver a desbloquear. Con la frase provisoria no hay nada que pedir
  enUso() {
    clearTimeout(this.temporizador);
    if (this.provisoria()) return;
    this.temporizador = setTimeout(() => {
      this.olvidar();
      this.router.navigate(['/desbloquear'], { queryParams: { volver: this.router.url } });
    }, MINUTOS_SIN_USO * 60_000);
  }
}
