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
  private temporizador?: ReturnType<typeof setTimeout>;

  readonly clave = this.actual.asReadonly();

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
  async crear(frase: string) {
    const clave = await nuevaClave();
    const codigo = nuevoCodigo();
    const uid = this.auth.currentUser!.uid;
    const datos = {
      ownerId: uid,
      frase: aFirestore(await envolver(clave, frase)),
      recuperacion: aFirestore(await envolver(clave, normalizarCodigo(codigo))),
      creado: serverTimestamp(),
      actualizado: serverTimestamp(),
    };
    await this.registro.guardar((lote) => lote.set(this.ref(), datos), 'crear', 'clave', uid, null);
    this.desbloqueada(clave);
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
    const codigoNuevo = nuevoCodigo();
    const cambios = {
      frase: aFirestore(await envolver(clave, fraseNueva)),
      recuperacion: aFirestore(await envolver(clave, normalizarCodigo(codigoNuevo))),
      actualizado: serverTimestamp(),
    };
    await this.registro.guardar(
      (lote) => lote.update(this.ref(), cambios),
      'editar',
      'clave',
      this.auth.currentUser!.uid,
      null,
    );
    this.desbloqueada(clave);
    return codigoNuevo;
  }

  olvidar() {
    clearTimeout(this.temporizador);
    this.actual.set(null);
  }

  private desbloqueada(clave: CryptoKey) {
    this.actual.set(clave);
    this.enUso();
  }

  // Cada toque, tecla o tramo grabado en vivo reinicia la cuenta; a los 30 minutos sin uso se olvida la clave
  // y hay que volver a desbloquear
  enUso() {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.olvidar();
      this.router.navigate(['/desbloquear'], { queryParams: { volver: this.router.url } });
    }, MINUTOS_SIN_USO * 60_000);
  }
}
