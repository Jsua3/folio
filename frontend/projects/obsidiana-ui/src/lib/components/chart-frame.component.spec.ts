import { describe, expect, it } from 'vitest';
import { OG_DATAVIZ, ogDataviz } from './chart-frame.component';
import { fusionarOpciones } from './chart-frame.util';

/**
 * Chart.js necesita un <canvas> real e IntersectionObserver, que jsdom no
 * provee: no se instancia una gráfica aquí. Lo que sí es testeable sin
 * andamiaje es la fusión de opciones (el bug real de Pulso: un `scales` o
 * `plugins` del llamador borraba por completo los del tema) y `ogDataviz`,
 * que lee la rampa de tokens del tema activo.
 */
describe('fusionarOpciones — la fusión profunda que evita el bug de Pulso', () => {
  const tema = {
    responsive: true,
    maintainAspectRatio: false,
    color: '#9aa1a8',
    scales: {
      x: { ticks: { color: '#9aa1a8' }, grid: { color: 'rgba(255, 251, 243, 0.07)' } },
      y: { ticks: { color: '#9aa1a8' }, grid: { color: 'rgba(255, 251, 243, 0.07)' } },
    },
    plugins: {
      legend: { labels: { color: '#9aa1a8', usePointStyle: true, boxHeight: 7 } },
      tooltip: { backgroundColor: '#12151b', titleColor: '#ece7dd' },
    },
  };

  it('un scales del llamador no borra la rejilla del tema: sus claves ganan, las que no toca sobreviven', () => {
    const propias = { scales: { y: { max: 100 } } };
    const resultado = fusionarOpciones(tema, propias);

    // "y" es del llamador: gana entero.
    expect((resultado['scales'] as Record<string, unknown>)['y']).toEqual({ max: 100 });
    // "x" no lo toco el llamador: sobrevive intacto, con su color de rejilla.
    expect((resultado['scales'] as Record<string, unknown>)['x']).toEqual(tema.scales.x);
  });

  it('lo mismo aplica a plugins: el tooltip del llamador gana, la leyenda del tema sobrevive', () => {
    const propias = { plugins: { tooltip: { backgroundColor: '#ffffff' } } };
    const resultado = fusionarOpciones(tema, propias);

    expect((resultado['plugins'] as Record<string, unknown>)['tooltip']).toEqual({
      backgroundColor: '#ffffff',
    });
    expect((resultado['plugins'] as Record<string, unknown>)['legend']).toEqual(tema.plugins.legend);
  });

  it('las claves de primer nivel del llamador siguen ganando (p. ej. responsive)', () => {
    const propias = { responsive: false };
    const resultado = fusionarOpciones(tema, propias);
    expect(resultado['responsive']).toBe(false);
    // una clave de primer nivel no tocada por el llamador sobrevive
    expect(resultado['maintainAspectRatio']).toBe(false);
  });

  it('un llamador sin scales ni plugins conserva integro el tema', () => {
    const resultado = fusionarOpciones(tema, undefined);
    expect(resultado['scales']).toEqual(tema.scales);
    expect(resultado['plugins']).toEqual(tema.plugins);
  });
});

/**
 * La ruta de RETEMATIZADO (el effect que reacciona a `temaEfectivo()`) hacía
 * `Object.assign(chart.options, opcionesDeTema(tipo))`, superficial: al cambiar
 * de tema, `scales` y `plugins` se reemplazaban enteros y se perdía lo que el
 * llamador hubiera pasado en `config.options`. El mismo bug de Pulso, en la
 * única ruta que `fusionarOpciones` no cubría — invisible al cargar y visible
 * solo al pulsar el conmutador de tema.
 *
 * Instanciar Chart.js aquí no es posible (jsdom no da <canvas> real ni
 * IntersectionObserver), así que se reproduce la línea exacta del componente:
 * el mismo `Object.assign` sobre unas `options` ya existentes, con el mismo
 * argumento que ahora recibe.
 */
describe('retematizado — el Object.assign del effect no borra las opciones del llamador', () => {
  const temaOscuro = {
    color: '#9aa1a8',
    scales: {
      x: { ticks: { color: '#9aa1a8' }, grid: { color: 'rgba(255, 251, 243, 0.07)' } },
      y: { ticks: { color: '#9aa1a8' }, grid: { color: 'rgba(255, 251, 243, 0.07)' } },
    },
    plugins: { legend: { labels: { color: '#9aa1a8' } }, tooltip: { backgroundColor: '#12151b' } },
  };
  const temaClaro = {
    color: '#52585f',
    scales: {
      x: { ticks: { color: '#52585f' }, grid: { color: 'rgba(28, 31, 36, 0.08)' } },
      y: { ticks: { color: '#52585f' }, grid: { color: 'rgba(28, 31, 36, 0.08)' } },
    },
    plugins: { legend: { labels: { color: '#52585f' } }, tooltip: { backgroundColor: '#f2efe7' } },
  };
  /** Lo que pasa el llamador en `config.options` y debe sobrevivir al cambio. */
  const propias = { scales: { y: { max: 100 } }, plugins: { tooltip: { displayColors: true } } };

  /** Estado de `chart.options` tras render(), que ya usaba fusionarOpciones. */
  function opcionesTrasRender(): Record<string, unknown> {
    return fusionarOpciones({ responsive: true, ...temaOscuro }, propias);
  }

  it('un scales.y.max del llamador sobrevive al cambio de tema', () => {
    const options = opcionesTrasRender();
    expect((options['scales'] as Record<string, { max?: number }>)['y'].max).toBe(100);

    Object.assign(options, fusionarOpciones(temaClaro, propias));

    const scales = options['scales'] as Record<string, Record<string, unknown>>;
    expect(scales['y']['max']).toBe(100);
    // y el tema nuevo sí entra donde el llamador no puso nada
    expect(scales['x']).toEqual(temaClaro.scales.x);
    expect(options['color']).toBe('#52585f');
    // una clave de primer nivel ajena al tema no se pierde por el camino
    expect(options['responsive']).toBe(true);
  });

  it('lo mismo con plugins: el tooltip del llamador sobrevive y la leyenda se retematiza', () => {
    const options = opcionesTrasRender();

    Object.assign(options, fusionarOpciones(temaClaro, propias));

    const plugins = options['plugins'] as Record<string, unknown>;
    expect(plugins['tooltip']).toEqual({ displayColors: true });
    expect(plugins['legend']).toEqual(temaClaro.plugins.legend);
  });

  it('el Object.assign superficial de antes SÍ borraba el max: el test mide algo real', () => {
    const options = opcionesTrasRender();

    Object.assign(options, temaClaro); // como estaba antes del arreglo

    const scales = options['scales'] as Record<string, Record<string, unknown>>;
    expect(scales['y']['max']).toBeUndefined();
  });
});

describe('ogDataviz — la rampa dataviz del tema activo', () => {
  it('lee los seis --og-dv-1..6 fijados inline en el elemento', () => {
    const el = document.createElement('div');
    const tonos = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'];
    tonos.forEach((tono, i) => el.style.setProperty(`--og-dv-${i + 1}`, tono));
    document.body.appendChild(el);

    expect(ogDataviz(el)).toEqual(tonos);

    document.body.removeChild(el);
  });

  it('cae al array de respaldo OG_DATAVIZ cuando el token no está definido', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);

    expect(ogDataviz(el)).toEqual(OG_DATAVIZ);

    document.body.removeChild(el);
  });
});
