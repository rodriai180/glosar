import { TestBed } from '@angular/core/testing';
import { evento, GoogleCalendarService, tituloDeCita } from './google-calendar.service';

const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

describe('GoogleCalendarService', () => {
  const datos = { titulo: 'Consulta A. P.', inicio: new Date(Date.UTC(2026, 11, 22, 13, 0)), duracionMinutos: 30 };
  const fetch = vi.fn();

  function conectado() {
    sessionStorage.setItem('glosar-google-calendar', JSON.stringify({ token: 'tok', vence: Date.now() + 3_600_000 }));
    return TestBed.inject(GoogleCalendarService);
  }

  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('fetch', fetch.mockReset().mockResolvedValue(new Response(JSON.stringify({ id: 'ev1' }), { status: 200 })));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('el título lleva solo las iniciales del paciente', () => {
    expect(tituloDeCita('Ana Pérez')).toBe('Consulta A. P.');
    expect(tituloDeCita('  maría  del carmen   López ')).toBe('Consulta M. D. C. L.');
  });

  it('el evento lleva solo el título y la hora, nunca datos clínicos', () => {
    expect(evento(datos)).toEqual({
      summary: 'Consulta A. P.',
      start: { dateTime: '2026-12-22T13:00:00.000Z' },
      end: { dateTime: '2026-12-22T13:30:00.000Z' },
    });
  });

  it('crear, mover y cancelar envían la llamada correcta con el permiso de la médica', async () => {
    const google = conectado();
    expect(await google.crear(datos)).toBe('ev1');
    await google.mover('ev1', { ...datos, inicio: new Date(Date.UTC(2026, 11, 23, 14, 0)) });
    await google.borrar('ev1');

    const llamadas = fetch.mock.calls.map(([url, opciones]) => [url, opciones.method, opciones.body && JSON.parse(opciones.body)]);
    expect(llamadas).toEqual([
      [API, 'POST', evento(datos)],
      [`${API}/ev1`, 'PATCH', evento({ ...datos, inicio: new Date(Date.UTC(2026, 11, 23, 14, 0)) })],
      [`${API}/ev1`, 'DELETE', undefined],
    ]);
    expect(fetch.mock.calls.every(([, opciones]) => opciones.headers.Authorization === 'Bearer tok')).toBe(true);
  });

  it('cancelar un evento que ya no existe en Google no es un error', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 410 }));
    await expect(conectado().borrar('ev1')).resolves.toBeUndefined();
  });

  it('sin conexión no llama a Google, y un permiso vencido desconecta', async () => {
    const google = TestBed.inject(GoogleCalendarService);
    expect(google.conectado()).toBe(false);
    await expect(google.crear(datos)).rejects.toThrow('no está conectado');
    expect(fetch).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const vencido = conectado();
    fetch.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(vencido.crear(datos)).rejects.toThrow('401');
    expect(vencido.conectado()).toBe(false);
    expect(sessionStorage.getItem('glosar-google-calendar')).toBeNull();
  });

  it('conectar pide solo el permiso de eventos y guarda el acceso en la pestaña', async () => {
    const pedidos: { scope: string }[] = [];
    vi.stubGlobal('google', {
      accounts: {
        oauth2: {
          initTokenClient: (config: { scope: string; callback: (r: object) => void }) => {
            pedidos.push(config);
            return { requestAccessToken: () => config.callback({ access_token: 'nuevo', expires_in: 3599 }) };
          },
        },
      },
    });
    const google = TestBed.inject(GoogleCalendarService);
    await google.conectar();
    expect(pedidos[0].scope).toBe('https://www.googleapis.com/auth/calendar.events');
    expect(google.conectado()).toBe(true);
    expect(JSON.parse(sessionStorage.getItem('glosar-google-calendar')!).token).toBe('nuevo');
  });
});
