import { TestBed } from '@angular/core/testing';
import { Timestamp } from 'firebase/firestore';
import { HistoriaService } from '../pacientes/historia.service';
import { RegistroService } from '../registro/registro.service';
import { textoDelPdf } from '../testing/pdf';
import { ExportarPdf } from './exportar-pdf';

describe('ExportarPdf', () => {
  const paciente = { nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null };
  const historia = { datos: vi.fn() };
  const registro = { registrar: vi.fn() };

  async function mostrar() {
    TestBed.configureTestingModule({ providers: [{ provide: HistoriaService, useValue: historia }, { provide: RegistroService, useValue: registro }] });
    const fixture = TestBed.createComponent(ExportarPdf);
    fixture.componentRef.setInput('pacienteId', 'pa');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!.click();
      await vi.waitFor(() => expect(historia.datos).toHaveBeenCalled());
      await fixture.whenStable();
    };
    return { fixture, elemento, tocar };
  }

  beforeEach(() => {
    historia.datos.mockReset().mockResolvedValue({ paciente, consultas: [], chatGeneral: [] });
    registro.registrar.mockReset().mockResolvedValue(undefined);
    URL.createObjectURL = vi.fn(() => 'blob:pdf');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('arma el PDF del paciente y ofrece descargarlo', async () => {
    const { fixture, elemento, tocar } = await mostrar();
    await tocar('Exportar PDF');
    expect(historia.datos).toHaveBeenCalledWith('pa');
    expect(registro.registrar).toHaveBeenCalledWith('exportar', 'paciente', 'pa', 'pa');
    const enlace = elemento.querySelector('a')!;
    expect(enlace.textContent).toBe('Descargar PDF');
    expect(enlace.getAttribute('href')).toBe('blob:pdf');
    expect(enlace.getAttribute('download')).toBe('Historia de Ana Pérez.pdf');
    const archivo = vi.mocked(URL.createObjectURL).mock.calls[0][0] as File;
    expect((await textoDelPdf(archivo))[0]).toBe('Ana Pérez');
    expect(elemento.textContent).not.toContain('Compartir');
    fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pdf');
  });

  it('con consultaId arma el PDF de esa consulta sola', async () => {
    const consulta = (id: string, dia: number, informe: string) => ({
      consulta: { id, fecha: Timestamp.fromDate(new Date(2026, 11, dia)), tipo: 'Control', motivo: `Motivo ${id}`, estado: 'cerrada', informe: { texto: informe, plantillaNombre: 'Plantilla por defecto' } },
      notas: [],
    });
    const chatGeneral = [{ autor: 'medica', texto: 'Nota general', creado: Timestamp.now() }];
    historia.datos.mockResolvedValue({ paciente, consultas: [consulta('c2', 10, 'Informe dos'), consulta('c1', 3, 'Informe uno')], chatGeneral });
    const { fixture, elemento, tocar } = await mostrar();
    fixture.componentRef.setInput('consultaId', 'c1');
    await fixture.whenStable();
    await tocar('PDF de esta consulta');
    expect(registro.registrar).toHaveBeenCalledWith('exportar', 'consulta', 'c1', 'pa');
    expect(elemento.querySelector('a')!.getAttribute('download')).toBe('Consulta del 03-12-2026 de Ana Pérez.pdf');
    const texto = (await textoDelPdf(vi.mocked(URL.createObjectURL).mock.calls[0][0] as File)).join('\n');
    expect(texto).toContain('Informe uno');
    expect(texto).not.toContain('Informe dos');
    expect(texto).not.toContain('Nota general');
  });

  it('en el celular ofrece compartirlo', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share });
    const { elemento, tocar } = await mostrar();
    await tocar('Exportar PDF');
    [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes('Compartir PDF'))!.click();
    expect(share.mock.calls[0][0].files[0].name).toBe('Historia de Ana Pérez.pdf');
  });

  it('avisa si no se pudo generar', async () => {
    historia.datos.mockRejectedValue(new Error('sin red'));
    const { elemento, tocar } = await mostrar();
    await tocar('Exportar PDF');
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo generar el PDF');
    expect(elemento.querySelector('button')!.textContent!.trim()).toBe('Exportar PDF');
  });
});
