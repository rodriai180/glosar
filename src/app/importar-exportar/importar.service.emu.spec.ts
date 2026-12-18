import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { firstValueFrom } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import titulos from './ejemplos/titulos.md' with { loader: 'text' };
import { ImportarService } from './importar.service';
import { separarConsultas } from './markdown';

const { auth, providers, iniciarSesion } = emuladores('importar-emu');

describe('Importación contra los emuladores', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers] });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('crea el paciente, sus consultas cerradas con el texto como informe y los antecedentes en el chat general', async () => {
    const archivo = separarConsultas(titulos);
    const pacienteId = await TestBed.inject(ImportarService).importar(archivo, 'Lucía Fernández', '4.123.456-7');

    const paciente = await firstValueFrom(TestBed.inject(PacientesService).paciente(pacienteId));
    expect(paciente).toMatchObject({ nombre: 'Lucía Fernández', documento: '4.123.456-7', ownerId: auth.currentUser!.uid });
    const consultas = await hasta(TestBed.inject(ConsultasService).consultas(pacienteId), (l) => l.length === 3 && l.every((c) => c.creado));
    expect(consultas.map((c) => c.fecha.toDate().toLocaleDateString('es-UY'))).toEqual(['5/9/2025', '20/6/2025', '12/3/2025']);
    expect(consultas.every((c) => c.estado === 'cerrada' && c.informe?.plantillaNombre === 'Importado')).toBe(true);
    expect(consultas[2].informe?.texto).toContain('Refiere cansancio leve.');
    const mensajes = await hasta(TestBed.inject(PacientesService).mensajes(pacienteId), (l) => l.length === 1);
    expect(mensajes[0].texto).toContain('Alérgica a la amoxicilina.');
  });
});
