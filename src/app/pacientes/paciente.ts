import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConsultasService } from '../consultas/consultas.service';
import { EvolucionPaciente } from '../evolucion/evolucion-paciente';
import { pideGuias } from '../guias/guias';
import { GuiasService } from '../guias/guias.service';
import { ErrorIa, IaService } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { Chat } from '../shared/chat';
import { Conexion } from '../shared/conexion';
import { fechaNacimientoLegible } from '../shared/fechas';
import { NoCargo } from '../shared/no-cargo';
import { Ficha } from './ficha';
import { Seudonimos, seudonimosDe } from '../shared/seudonimos';
import { Volver } from '../shared/volver';
import { normalizar, sinMarkdown } from '../shared/texto';
import { esPregunta, pedidoDePregunta, pedidoDeResumen, pideResumen } from './historia';
import { HistoriaService } from './historia.service';
import { PacientesService } from './pacientes.service';

// El paciente como proyecto: sus consultas, su chat general, su ficha y su evolución (medicación y paraclínica)
@Component({
  selector: 'app-paciente',
  imports: [Chat, DatePipe, EvolucionPaciente, Ficha, NoCargo, RouterLink, Volver],
  templateUrl: './paciente.html',
  styleUrl: './paciente.scss',
})
export class PaginaPaciente {
  private readonly pacientes = inject(PacientesService);
  private readonly consultasService = inject(ConsultasService);
  private readonly historia = inject(HistoriaService);
  private readonly ia = inject(IaService);
  private readonly guias = inject(GuiasService);
  protected readonly conexion = inject(Conexion);

  readonly pacienteId = input.required<string>();

  protected readonly pestana = signal<'consultas' | 'chat' | 'ficha' | 'evolucion'>('consultas');
  protected readonly paciente = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.paciente(params) });
  protected readonly consultas = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.consultasService.consultas(params) });
  protected readonly mensajes = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.mensajes(params) });
  // value() de un recurso con error lanza una excepción: se lee solo si hay valor
  protected readonly datos = computed(() => (this.paciente.hasValue() ? this.paciente.value() : undefined));
  protected readonly lista = computed(() => (this.consultas.hasValue() ? this.consultas.value() : undefined));
  protected readonly notas = computed(() => (this.mensajes.hasValue() ? this.mensajes.value() : undefined));
  protected readonly falla = computed(() => [this.paciente, this.consultas, this.mensajes].some((dato) => dato.error()));
  protected readonly recargando = computed(() => [this.paciente, this.consultas, this.mensajes].some((dato) => dato.isLoading()));
  protected readonly aviso = signal('');

  constructor() {
    const registro = inject(RegistroService);
    effect(() => void registro.registrar('ver', 'paciente', this.pacienteId(), this.pacienteId()));
  }

  protected readonly fechaNacimiento = computed(() => fechaNacimientoLegible(this.datos()?.fechaNacimiento));

  protected recargar() {
    for (const dato of [this.paciente, this.consultas, this.mensajes]) if (dato.error()) dato.reload();
  }

  // Si la médica pide un resumen o hace una pregunta, la IA responde con la historia guardada y lo deja en el chat.
  // Las notas (sin pregunta) solo se guardan. "Según las guías..." se responde solo con las guías cargadas (parte 29).
  protected async enviarMensaje(texto: string) {
    const pacienteId = this.pacienteId();
    this.aviso.set('');
    await this.pacientes.enviarMensaje(pacienteId, texto);
    // Una nota que menciona una guía ("se entregó guía de alimentación") solo se guarda
    const segunGuias = pideGuias(texto) && (esPregunta(texto) || /\bsegun\b|de acuerdo (a|con) (las? )?guias?/.test(normalizar(texto)));
    const resumen = !segunGuias && pideResumen(texto);
    if (!segunGuias && !resumen && !esPregunta(texto)) return;
    this.aviso.set(resumen ? 'La IA está preparando el resumen...' : 'La IA está respondiendo...');
    try {
      const seudonimos = seudonimosDe(this.datos()!);
      const respuesta = segunGuias ? await this.guias.responder(texto, seudonimos) : await this.responderConHistoria(texto, resumen, seudonimos);
      await this.pacientes.enviarMensaje(pacienteId, respuesta, 'ia');
      this.aviso.set('');
    } catch (error) {
      console.error(error);
      this.aviso.set(error instanceof ErrorIa ? error.message : 'No se pudo obtener la respuesta. Probá de nuevo.');
    }
  }

  private async responderConHistoria(texto: string, resumen: boolean, seudonimos: Seudonimos) {
    const historia = await this.historia.historia(this.pacienteId());
    const pedido = resumen ? pedidoDeResumen(historia) : pedidoDePregunta(historia, texto);
    return sinMarkdown(await this.ia.preguntar(pedido, seudonimos));
  }
}
