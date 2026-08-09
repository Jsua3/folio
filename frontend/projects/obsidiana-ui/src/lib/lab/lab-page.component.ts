import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { ChartConfiguration } from 'chart.js';
import { DropletDirective } from '../directives/droplet.directive';
import { GlassDirective } from '../directives/glass.directive';
import { ParallaxDirective } from '../directives/parallax.directive';
import { RevealDirective } from '../directives/reveal.directive';
import { TiltDirective } from '../directives/tilt.directive';
import { MotionService } from '../services/motion.service';
import { ScrollStory, ScrollStoryService } from '../services/scroll-story.service';
import { OgTema, ThemeService } from '../services/theme.service';
import { ButtonComponent } from '../components/button.component';
import { CardComponent } from '../components/card.component';
import { ChartFrameComponent } from '../components/chart-frame.component';
import { ChatComponent, OgChatMessage } from '../components/chat.component';
import { CommandBarComponent, OgCommand } from '../components/command-bar.component';
import { EmptyStateComponent } from '../components/empty-state.component';
import { InputComponent } from '../components/input.component';
import { KpiComponent } from '../components/kpi.component';
import { MenuComponent } from '../components/menu.component';
import { ModalComponent } from '../components/modal.component';
import { ProgressLiquidComponent } from '../components/progress-liquid.component';
import { SegmentedComponent } from '../components/segmented.component';
import { SelectComponent } from '../components/select.component';
import { SheetComponent } from '../components/sheet.component';
import { SkeletonComponent } from '../components/skeleton.component';
import { SliderComponent } from '../components/slider.component';
import { StepperComponent } from '../components/stepper.component';
import { TableComponent } from '../components/table.component';
import { TabsBottomComponent } from '../components/tabs-bottom.component';
import { ToastComponent, ToastService } from '../components/toast.component';
import { ToggleComponent } from '../components/toggle.component';
import { TopbarComponent } from '../components/topbar.component';
import { UploadDropComponent } from '../components/upload-drop.component';

/**
 * og-lab-page (§3.3): playground interno que renderiza TODO el inventario.
 * Cada app lo enruta en /_lab (solo DEMO_MODE) — verificación visual del sistema
 * y página secreta de portafolio. Vive en la librería para que no haya copias.
 */
@Component({
  selector: 'og-lab-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent, CardComponent, ChartFrameComponent, ChatComponent, CommandBarComponent,
    EmptyStateComponent, InputComponent, KpiComponent, MenuComponent, ModalComponent, ProgressLiquidComponent,
    SegmentedComponent, SelectComponent, SheetComponent, SkeletonComponent, SliderComponent,
    StepperComponent, TableComponent, TabsBottomComponent, ToastComponent, ToggleComponent,
    TopbarComponent, UploadDropComponent,
    GlassDirective, DropletDirective, TiltDirective, RevealDirective, ParallaxDirective,
  ],
  templateUrl: './lab-page.component.html',
  styleUrl: './lab-page.component.scss',
})
export class OgLabPageComponent implements AfterViewInit, OnDestroy {
  private readonly toast = inject(ToastService);
  readonly theme = inject(ThemeService);
  private readonly scrollStory = inject(ScrollStoryService);
  readonly motion = inject(MotionService);

  // --- tema (interruptor fijo del lab; criterio de cierre visual de la fase) ---
  readonly temas = [
    { id: 'oscuro', label: 'Oscuro' },
    { id: 'claro', label: 'Claro' },
    { id: 'sistema', label: 'Automático' },
  ] as const;

  // --- controles ---
  readonly nombre = signal('');
  readonly ciudad = signal('armenia');
  readonly vivo = signal(true);
  readonly nivel = signal(64);
  readonly vista = signal('dia');
  readonly paso = signal(1);
  readonly tono = signal('base');
  readonly ciudades = [
    { value: 'armenia', label: 'Armenia' },
    { value: 'salento', label: 'Salento' },
    { value: 'calarca', label: 'Calarcá' },
    { value: 'filandia', label: 'Filandia' },
  ];
  readonly vistas = [
    { value: 'dia', label: 'Día' },
    { value: 'semana', label: 'Semana' },
    { value: 'mes', label: 'Mes' },
  ];
  readonly tonos = [
    { value: 'base', label: 'Champagne' },
    { value: 'atrio', label: 'Atrio' },
    { value: 'savia', label: 'Savia' },
    { value: 'pulso', label: 'Pulso' },
    { value: 'cauce', label: 'Cauce' },
  ];

  // --- superficies ---
  readonly modalAbierto = signal(false);
  readonly modalAnchoAbierto = signal(false);
  readonly sheetAbierto = signal(false);
  readonly hojaAbierta = signal(false); // og-sheet que abre el "..." de overflow de og-tabs-bottom
  readonly opcionesCatalogo = [
    { value: 'libre', label: 'Línea libre' },
    { value: 'web', label: 'Desarrollo web corporativo' },
    { value: 'soporte', label: 'Soporte mensual' },
    { value: 'landing', label: 'Landing con scrollytelling' },
    { value: 'auditoria', label: 'Auditoría de accesibilidad' },
  ];
  /**
   * Varias filas para que el panel del modal («ancho», con overflow: auto)
   * llegue a desbordar: el desplegable del último og-select queda contra el
   * borde inferior del panel, que es exactamente la condición de Folio
   * (cotizaciones, facturas) y Atrio (catálogo). Sin el portal al body, ahí es
   * donde se recorta.
   */
  readonly itemsCotizacion = [
    { id: 1, catalogo: 'web', descripcion: 'Rediseño del sitio corporativo', cantidad: '1', precio: '4.500.000' },
    { id: 2, catalogo: 'soporte', descripcion: 'Soporte y monitoreo — 6 meses', cantidad: '6', precio: '850.000' },
    { id: 3, catalogo: 'landing', descripcion: 'Landing de campaña de cosecha', cantidad: '1', precio: '2.100.000' },
    { id: 4, catalogo: '', descripcion: 'Capacitación al equipo comercial', cantidad: '2', precio: '640.000' },
  ];

  // --- datos ---
  readonly ventasHoy = signal(2_847_500);
  readonly citasMes = signal(184);
  readonly ticket = signal(38_500);
  readonly tabs = [
    { id: 'controles', label: 'Controles', icon: '◉' },
    { id: 'datos', label: 'Datos', icon: '▤' },
    { id: 'ia', label: 'IA', icon: '✦' },
    { id: 'fisica', label: 'Física', icon: '≈' },
  ];
  readonly tabActiva = signal('controles');

  // Set de tabs independiente para la demo de desbordamiento de og-tabs-bottom:
  // no puede compartir signal con `tabActiva` (nav real del lab) ni con sus ids.
  readonly tabActivaDemo = signal('panorama');
  readonly tabsDemo = [
    { id: 'panorama', label: 'Panorama', icon: '◍' },
    { id: 'cuentas', label: 'Cuentas', icon: '▤' },
    // La etiqueta REAL de Cauce, no una abreviatura: es el caso que motiva el
    // truncado de .og-tabs__label, y la demo tiene que probar ese caso.
    { id: 'movimientos', label: 'Movimientos', icon: '⇅' },
    { id: 'metas', label: 'Metas', icon: '◑' },
    { id: 'insights', label: 'Insights', icon: '✦' },
  ];

  readonly columnas = [
    { key: 'factura', label: 'Factura' },
    { key: 'cliente', label: 'Cliente' },
    { key: 'total', label: 'Total', align: 'right' as const },
    { key: 'estado', label: 'Estado' },
  ];
  readonly filas: Record<string, unknown>[] = [
    { factura: 'CD-2026-00041', cliente: 'Café La Morelia', total: '$ 2.380.000', estado: 'Pagada' },
    { factura: 'CD-2026-00042', cliente: 'Hotel Mirador del Valle', total: '$ 5.712.000', estado: 'Emitida' },
    { factura: 'CD-2026-00043', cliente: 'Transportes El Cafetal', total: '$ 1.190.000', estado: 'Vencida' },
    { factura: 'CD-2026-00044', cliente: 'Distribuidora Quindiana', total: '$ 3.451.000', estado: 'Pagada' },
  ];

  readonly barras: ChartConfiguration = {
    type: 'bar',
    data: {
      labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun'],
      datasets: [{ label: 'Ventas (millones COP)', data: [14.2, 15.8, 13.1, 17.6, 19.3, 21.4] }],
    },
  };
  readonly lineas: ChartConfiguration = {
    type: 'line',
    data: {
      labels: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
      datasets: [
        { label: 'Esta semana', data: [820, 932, 901, 934, 1290, 1730, 1520], tension: 0.35, fill: true },
        { label: 'Semana pasada', data: [720, 850, 890, 870, 1150, 1580, 1390], tension: 0.35 },
      ],
    },
  };
  readonly dona: ChartConfiguration = {
    type: 'doughnut',
    data: {
      labels: ['Local', 'Domicilio', 'Recogida'],
      datasets: [{ data: [58, 31, 11] }],
    },
  };

  // --- IA ---
  readonly mensajes = signal<OgChatMessage[]>([
    { role: 'user', content: '¿Cuántos días de vacaciones tengo al año?' },
    {
      role: 'assistant',
      content:
        'Según la política de vacaciones de Andina Café, tienes derecho a 15 días hábiles remunerados por cada año de servicio [1]. Las solicitudes se registran con al menos 15 días de antelación [2].',
      citas: [
        { n: 1, fuente: 'politica-vacaciones.pdf', pagina: 3 },
        { n: 2, fuente: 'manual-convivencia.pdf', pagina: 12 },
      ],
    },
  ]);
  readonly archivos = signal<string[]>([]);
  readonly comandos: OgCommand[] = [
    { id: 'controles', label: 'Ir a Controles', hint: 'sección', keywords: 'inputs botones' },
    { id: 'datos', label: 'Ir a Datos', hint: 'sección', keywords: 'kpi tabla graficas' },
    { id: 'ia', label: 'Ir a IA', hint: 'sección', keywords: 'chat citas upload' },
    { id: 'fisica', label: 'Ir a Física', hint: 'sección', keywords: 'directivas motion' },
    { id: 'toast', label: 'Mostrar un toast de éxito', hint: 'acción' },
    { id: 'modal', label: 'Abrir el modal de vidrio', hint: 'acción' },
  ];
  private streamTimer?: ReturnType<typeof setInterval>;

  // --- scroll story ---
  private readonly storySection = viewChild.required<ElementRef<HTMLElement>>('story');
  private story?: ScrollStory;
  readonly progreso = signal(0);
  readonly capitulo = signal(0);
  readonly capitulos = ['El problema', 'El momento firma', 'La IA en acción'];
  readonly progresoPct = computed(() => Math.round(this.progreso() * 100));

  ngAfterViewInit(): void {
    this.story = this.scrollStory.observe(this.storySection().nativeElement, 3);
    const sync = () => {
      if (!this.story) return;
      this.progreso.set(this.story.progress());
      this.capitulo.set(this.story.step());
      requestAnimationFrame(sync);
    };
    requestAnimationFrame(sync);
  }

  ngOnDestroy(): void {
    this.story?.destroy();
    this.story = undefined;
    clearInterval(this.streamTimer);
  }

  cambiarTono(valor: string): void {
    this.tono.set(valor);
    if (valor === 'base') this.theme.reset();
    else this.theme.applyProjectTone(valor as 'atrio' | 'savia' | 'pulso' | 'folio' | 'cauce');
  }

  elegirTema(id: string): void {
    this.theme.setTema(id as OgTema);
  }

  aleatorizarKpis(): void {
    this.ventasHoy.set(1_500_000 + Math.round(Math.random() * 3_000_000));
    this.citasMes.set(120 + Math.round(Math.random() * 160));
    this.ticket.set(25_000 + Math.round(Math.random() * 40_000));
  }

  mostrarToast(kind: 'exito' | 'error' | 'info'): void {
    const msgs = {
      exito: 'Reserva confirmada para mañana a las 3:00 p. m.',
      error: 'No pudimos generar el PDF. Intenta de nuevo.',
      info: 'El import terminó: 187 transacciones nuevas.',
    } as const;
    this.toast.show(msgs[kind], kind);
  }

  avisoDeTema(): void {
    this.toast.show('Obsidiana se diseñó en oscuro. ¿Quieres verla así?', 'info', 0, {
      label: 'Ver en oscuro',
      run: () => this.theme.setTema('oscuro'),
    });
  }

  recibirArchivos(files: File[]): void {
    this.archivos.update((prev) => [...prev, ...files.map((f) => `${f.name} · ${(f.size / 1024).toFixed(0)} KB`)]);
    this.toast.show(`${files.length} archivo(s) recibido(s)`, 'exito');
  }

  reproducirStreaming(): void {
    clearInterval(this.streamTimer);
    const completa =
      'La curva de tostión media para los cafés del Quindío requiere 11 minutos con un desarrollo del 18 % [1]. Para lotes de honey, el manual recomienda bajar la carga inicial en 5 °C [2].';
    const palabras = completa.split(' ');
    let i = 0;
    this.mensajes.update((m) => [
      ...m,
      { role: 'user', content: '¿Cuál es la curva de tostión recomendada?' },
      { role: 'assistant', content: '', streaming: true },
    ]);
    this.streamTimer = setInterval(() => {
      i += 1;
      const texto = palabras.slice(0, i).join(' ');
      this.mensajes.update((m) => {
        const copia = [...m];
        copia[copia.length - 1] = {
          role: 'assistant',
          content: texto,
          streaming: i < palabras.length,
          citas:
            i >= palabras.length
              ? [
                  { n: 1, fuente: 'guia-tostion.pdf', pagina: 7 },
                  { n: 2, fuente: 'guia-tostion.pdf', pagina: 9 },
                ]
              : undefined,
        };
        return copia;
      });
      if (i >= palabras.length) clearInterval(this.streamTimer);
    }, 90);
  }

  ejecutarComando(cmd: OgCommand): void {
    if (cmd.id === 'toast') this.mostrarToast('exito');
    else if (cmd.id === 'modal') this.modalAbierto.set(true);
    else this.irA(cmd.id);
  }

  preguntaLibre(texto: string): void {
    this.toast.show(`Pregunta NL recibida: “${texto}” (la ejecuta Pulso)`, 'info');
  }

  irA(id: string): void {
    this.tabActiva.set(id);
    document.getElementById(id)?.scrollIntoView({
      behavior: this.motion.reducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  citaAbierta(cita: { n: number; fuente: string }): void {
    this.toast.show(`Cita [${cita.n}] → ${cita.fuente}`, 'info');
  }
}
