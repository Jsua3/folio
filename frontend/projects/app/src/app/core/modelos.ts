// Contratos de la API de Folio (folio-api, puerto 8084).

export interface Usuario {
  id: number;
  email: string;
  nombre: string;
  rol: 'ADMIN' | 'VENDEDOR' | 'CONTADOR';
}

export interface Sesion {
  accessToken: string;
  usuario: Usuario;
}

export interface Credencial {
  rol: string;
  email: string;
  password: string;
}

export interface DemoInfo {
  demoMode: boolean;
  credenciales: Credencial[];
}

export interface Cliente {
  id: number;
  nombre: string;
  nitCc: string | null;
  email: string | null;
  telefono: string | null;
  ciudad: string | null;
  notas: string | null;
  creadoEn: string;
}

export interface TimelineEntry {
  id: number;
  tipo: 'NOTA' | 'LLAMADA' | 'REUNION' | 'EMAIL';
  contenido: string;
  fecha: string;
  oportunidadId: number | null;
}

export interface OportunidadResumen {
  id: number;
  titulo: string;
  etapa: string;
  valorEstimadoCop: number;
}

export interface ClienteDetalle {
  cliente: Cliente;
  timeline: TimelineEntry[];
  oportunidades: OportunidadResumen[];
}

export type Etapa = 'NUEVO' | 'CONTACTADO' | 'PROPUESTA' | 'NEGOCIACION' | 'GANADO' | 'PERDIDO';

export const ETAPAS: Etapa[] = ['NUEVO', 'CONTACTADO', 'PROPUESTA', 'NEGOCIACION', 'GANADO', 'PERDIDO'];

export const ETIQUETA_ETAPA: Record<Etapa, string> = {
  NUEVO: 'Nuevo',
  CONTACTADO: 'Contactado',
  PROPUESTA: 'Propuesta',
  NEGOCIACION: 'Negociación',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
};

export interface Tarjeta {
  id: number;
  clienteId: number;
  clienteNombre: string;
  titulo: string;
  valorEstimadoCop: number;
  etapa: Etapa;
  responsableId: number | null;
  actualizadoEn: string;
}

export interface Columna {
  etapa: Etapa;
  totalCop: number;
  cantidad: number;
  tarjetas: Tarjeta[];
}

export interface ProductoServicio {
  id: number;
  nombre: string;
  precioCop: number;
  tipo: 'PRODUCTO' | 'SERVICIO';
  activo: boolean;
}

export interface ItemDocumento {
  productoServicioId: number | null;
  descripcion: string;
  cantidad: number;
  precioUnitarioCop: number;
  importeCop?: number;
}

export interface Cotizacion {
  id: number;
  numero: string;
  clienteId: number;
  clienteNombre: string;
  estado: 'BORRADOR' | 'ENVIADA' | 'ACEPTADA' | 'RECHAZADA';
  vence: string | null;
  notas: string | null;
  subtotalCop: number;
  ivaCop: number;
  totalCop: number;
  actualizadoEn: string;
  facturada: boolean;
  items: ItemDocumento[];
}

export interface Factura {
  id: number;
  numero: string;
  clienteId: number;
  clienteNombre: string;
  subtotalCop: number;
  ivaCop: number;
  totalCop: number;
  estado: 'EMITIDA' | 'PAGADA' | 'VENCIDA' | 'ANULADA';
  emitidaEn: string;
  vence: string;
  pagadaEn: string | null;
  diasVencida: number;
  aging: string;
  items: ItemDocumento[];
}

export interface AgingResumen {
  corriente: number;
  d1a30: number;
  d31a60: number;
  mas60: number;
}

export interface EtapaEmbudo {
  etapa: Etapa;
  cantidad: number;
  totalCop: number;
}

export interface TopCliente {
  clienteId: number;
  nombre: string;
  facturadoCop: number;
}

export interface Dashboard {
  embudo: EtapaEmbudo[];
  ventasMesCop: number;
  ventasMesAnteriorCop: number;
  vencidasCop: number | null;
  vencidasCantidad: number | null;
  aging: AgingResumen | null;
  topClientes: TopCliente[];
}

export interface ResumenIa {
  texto: string;
}

export interface BorradorEmail {
  borrador: string;
  tono: string;
}

export interface ScoreIa {
  score: 'FRIO' | 'TIBIO' | 'CALIENTE';
  razones: string[];
}
