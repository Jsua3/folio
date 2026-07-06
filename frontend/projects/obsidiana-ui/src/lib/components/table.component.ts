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
            <tr>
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
      background: rgba(11, 13, 16, 0.72);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--og-glass-border);
    }
    td {
      padding: 9px 14px;
      color: var(--og-ink);
      border-bottom: 1px solid rgba(var(--og-glass-tint), 0.06);
      font-variant-numeric: tabular-nums;
    }
    tbody tr {
      cursor: pointer;
      transition: background-color var(--og-t-veil) var(--og-soft);
    }
    tbody tr:hover { background: rgba(var(--og-glass-tint), 0.05); }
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
