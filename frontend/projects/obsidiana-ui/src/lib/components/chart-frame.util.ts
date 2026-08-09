/**
 * Utilidades internas de `og-chart-frame` (§3.3).
 *
 * Interno de la librería: NO se exporta desde `public-api.ts`. Mismo patrón
 * que `lib/services/color.ts` — la matemática vive aparte del componente y
 * aparte del contrato público, para poder cambiarla sin que sea una ruptura
 * en cuanto la fundación se congele y se propague a los cinco proyectos.
 */

/**
 * Fusiona las opciones del tema Obsidiana con las que pasa el llamador.
 * Un spread superficial (`{...tema, ...propias}`) al nivel de `scales` o
 * `plugins` borraría por completo los colores del tema en cuanto el
 * llamador tocara CUALQUIER eje o plugin — el bug real que dejaba caer las
 * gráficas de Pulso a los defaults de Chart.js. Por eso esas dos claves se
 * fusionan un nivel más adentro: las que pone el llamador ganan, las que no
 * toca sobreviven. El resto de claves de primer nivel sigue siendo un
 * spread superficial normal (el llamador gana entero): fusionar TODO
 * recursivamente rompería cosas como los arrays de `data`.
 */
export function fusionarOpciones(
  tema: Record<string, unknown>,
  propias: Record<string, unknown> | undefined,
): Record<string, unknown> {
  return {
    ...tema,
    ...propias,
    scales: {
      ...(tema['scales'] as object | undefined),
      ...(propias?.['scales'] as object | undefined),
    },
    plugins: {
      ...(tema['plugins'] as object | undefined),
      ...(propias?.['plugins'] as object | undefined),
    },
  };
}
