import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface OgColumn {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
}

/** og-table: tabla densa empresarial (Folio) sobre vidrio, filas cómodas de escanear. */
@Component({
  selector: 'og-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="og-table__scroll">
      <table class="og-table">
        <thead>
          <tr>
            @for (col of columns(); track col.key) {
              <th [style.text-align]="col.align ?? 'left'">{{ col.label }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index) {
            <tr (click)="rowClick.emit(row)">
              @for (col of columns(); track col.key) {
                <td [style.text-align]="col.align ?? 'left'">{{ row[col.key] }}</td>
              }
            </tr>
          } @empty {
            <tr class="og-table__fila-vacia">
              <td class="og-table__empty" [attr.colspan]="columns().length">Sin registros</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    :host { display: block; }
    .og-table__scroll {
      overflow: auto;
      border-radius: 18px;
      border: 1px solid var(--og-glass-border);
      background: var(--og-glass-bg);
      backdrop-filter: blur(var(--og-glass-blur));
      box-shadow: var(--og-inset-top), var(--og-inset-bottom);
    }
    .og-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.86rem;
    }
    th {
      position: sticky;
      top: 0;
      padding: 10px 14px;
      text-align: left;
      font-weight: 600;
      font-size: 0.74rem;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--og-ink-faint);
      background: var(--og-surface-solid);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--og-glass-border);
    }
    td {
      padding: 9px 14px;
      color: var(--og-ink);
      /* Mismo rol que el border-bottom del th de arriba: separador. Estaban
         en dos criterios distintos dentro del mismo componente. */
      border-bottom: 1px solid var(--og-glass-border);
      font-variant-numeric: tabular-nums;
    }
    tbody tr:not(.og-table__fila-vacia) {
      cursor: pointer;
      transition: background-color var(--og-t-veil) var(--og-soft);
    }
    /* Relleno, no borde: --og-fill-muted. Sube un punto respecto del 0.05 de
       antes; en una tabla densa (Folio) el seguimiento de fila lo agradece.

       La fila del estado vacío queda FUERA, y no por estética: era la única
       de la tabla pintada con --og-ink-faint, y sumarle este relleno encima
       del vidrio la dejaba en 2,29:1 — el peor par de todo el sistema. Las
       demás filas usan --og-ink, que aguanta la capa de sobra. Además la fila
       vacía no es clicable (no emite rowClick), así que resaltarla al pasar
       por encima prometía una interacción que no existe. */
    tbody tr:not(.og-table__fila-vacia):hover { background: var(--og-fill-muted); }
    tbody tr:last-child td { border-bottom: none; }
    .og-table__empty {
      text-align: center;
      padding: 28px;
      color: var(--og-ink-faint);
      cursor: default;
    }
  `,
})
export class TableComponent {
  readonly columns = input<OgColumn[]>([]);
  readonly rows = input<Record<string, unknown>[]>([]);
  readonly rowClick = output<Record<string, unknown>>();
}
