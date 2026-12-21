import { Timestamp } from 'firebase/firestore';
import { ConsultaConNotas } from '../pacientes/historia';
import { Consulta, MensajeConsulta, MensajePaciente } from '../shared/modelo';
import { textoDelPdf } from '../testing/pdf';
import { bloquesDelPaciente } from './exportar';
import { generarPdf } from './pdf';

describe('bloquesDelPaciente', () => {
  const momento = (dia: number) => Timestamp.fromDate(new Date(2026, 11, dia, 10, 0));
  const paciente = { nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: '1980-03-05', telefono: null };
  const nota = (texto: string, posterior: boolean, dia: number): MensajeConsulta => ({ autor: 'medica', origen: 'texto', texto, posterior, creado: momento(dia) });
  const consulta = (dia: number, informe: string | null, notas: MensajeConsulta[] = []): ConsultaConNotas => ({
    consulta: {
      fecha: momento(dia),
      tipo: 'Control',
      motivo: `Motivo del ${dia}`,
      estado: informe ? 'cerrada' : 'abierta',
      cerrada: null,
      informe: informe ? { texto: informe, plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado: momento(dia) } : null,
      creado: momento(dia),
    } as Consulta,
    notas,
  });
  const chat: MensajePaciente[] = [
    { autor: 'medica', texto: 'Alérgica a la penicilina', creado: momento(1) },
    { autor: 'ia', texto: 'Resumen generado', creado: momento(1) },
  ];

  it('el PDF incluye el nombre del paciente, cada informe, las notas y las notas posteriores', async () => {
    const consultas = [
      consulta(18, null, [nota('Dolor lumbar de una semana', false, 18)]),
      consulta(10, 'Indicaciones: reposo', [nota('Mejoró', true, 12)]),
      consulta(2, 'Motivo: primera vez'),
    ];
    const texto = (await textoDelPdf(generarPdf(bloquesDelPaciente(paciente, consultas, chat, new Date(2026, 11, 18, 15, 30))))).join('\n');
    expect(texto).toContain('Ana Pérez');
    expect(texto).toContain('Documento: 1.234.567-8. Nacimiento: 05/03/1980. Teléfono: sin dato.');
    expect(texto).toContain('Exportado de Glosar el 18/12/2026 15:30');
    expect(texto).toContain('Notas generales\n01/12/2026: Alérgica a la penicilina');
    expect(texto).not.toContain('Resumen generado');
    expect(texto).toContain('18/12/2026 · Control\nMotivo: Motivo del 18\nConsulta abierta, todavía sin informe. Notas:\n- Dolor lumbar de una semana');
    expect(texto).toContain('Informe (Plantilla por defecto)\nIndicaciones: reposo\nNotas posteriores\n- 12/12/2026: Mejoró');
    expect(texto).toContain('Motivo: primera vez');
  });

  it('un informe por secciones va con una sección por bloque y el resultado de las escalas', async () => {
    const porSecciones = consulta(10, 'x');
    porSecciones.consulta.informe = {
      secciones: [
        { titulo: 'Motivo de consulta', campos: [{ nombre: 'Motivo de consulta', tipo: 'texto', valor: 'Caídas' }] },
        { titulo: 'Valoración funcional', campos: [{ nombre: 'ABVD', tipo: 'escala', escala: 'barthel', valor: [10, 5, 10, 5, 10, 10, 10, 15, 15, 10] }] },
      ],
      plantillaId: 'tipo-vgi',
      plantillaNombre: 'VGI - Historia clínica geriátrica',
      confirmado: momento(10),
    };
    const texto = (await textoDelPdf(generarPdf(bloquesDelPaciente(paciente, [porSecciones], [], new Date())))).join('\n');
    expect(texto).toContain('Informe (VGI - Historia clínica geriátrica)\nMotivo de consulta: Caídas\nValoración funcional:\n- ABVD: Barthel: 100 de 100, independiente');
  });

  it('funciona con un paciente sin informes ni consultas', async () => {
    const texto = (await textoDelPdf(generarPdf(bloquesDelPaciente(paciente, [], [], new Date())))).join('\n');
    expect(texto).toContain('Ana Pérez');
    expect(texto).toContain('Consultas\nSin consultas.');
    expect(texto).not.toContain('Notas generales');
  });
});
