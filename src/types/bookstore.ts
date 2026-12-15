export type AppMode = 'admin' | 'client';
export type UserRole = 'admin' | 'user';

export interface AuthUser {
  id: number;
  nombre_completo: string;
  username: string | null;
  email: string;
  rol: UserRole;
  cliente_id: number | null;
  telefono?: string;
}

export interface AuthStatus {
  hasAdmin: boolean;
  hasDesignatedPasscode: boolean;
  requiresEnvOverrideNotice: boolean;
  user: AuthUser | null;
}

export type AdminView = 'stock' | 'sales' | 'ai';
export type ClientView = 'catalog' | 'request' | 'ai' | 'my-orders';
export type ActiveView = AdminView | ClientView;

export interface Autor {
  id: number;
  nombre: string;
  nacionalidad: string;
  biografia: string;
}

export interface Categoria {
  id: number;
  nombre: string;
  slug: string;
  descripcion: string;
}

export interface Libro {
  id: number;
  isbn: string;
  titulo: string;
  sinopsis: string;
  editorial: string;
  anio_publicacion: number;
  precio: number;
  stock: number;
  stock_minimo?: number;
  activo?: number;
  portada_url: string | null;
  color_cubierta: string;
  etiquetas_ia: string;
  audiencia_objetivo: string;
  autor_id: number;
  autor_nombre: string;
  autor_nacionalidad?: string;
  categoria_id: number;
  categoria_nombre: string;
  categoria_slug: string;
  creado_en: string;
}

export interface Cliente {
  id: number;
  nombre_completo: string;
  email: string;
  telefono: string;
  preferencias_lectura: string;
  registrado_en: string;
}

export interface DetalleVenta {
  id: number;
  venta_id: number;
  libro_id: number;
  libro_titulo: string;
  cantidad: number;
  precio_unitario: number;
}

export type SaleStatus = 'Confirmada' | 'Preparando' | 'Entregada' | 'Cancelada';

export interface Venta {
  id: number;
  cliente_id: number;
  cliente_nombre: string;
  cliente_email: string;
  fecha_venta: string;
  total: number;
  metodo_pago: string;
  estado: SaleStatus | string;
  consulta_ia_id: number | null;
  items: DetalleVenta[];
}

export type StockMovementType = 'INGRESO' | 'AJUSTE' | 'VENTA';

export interface MovimientoStock {
  id: number;
  libro_id: number;
  libro_titulo: string;
  libro_isbn: string;
  tipo: StockMovementType;
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
  motivo: string;
  creado_en: string;
}

export type CustomerOrderStatus = 'Pendiente' | 'En camino' | 'Disponible' | 'Cancelado';

export interface PedidoCliente {
  id: number;
  cliente_id: number;
  cliente_nombre: string;
  cliente_email: string;
  libro_id: number | null;
  titulo_solicitado: string;
  autor_solicitado: string;
  cantidad: number;
  notas: string;
  estado: CustomerOrderStatus | string;
  creado_en: string;
}

export interface RecomendacionIAItem {
  id?: number;
  libro_id: number;
  puntaje_relevancia: number;
  justificacion: string;
  aceptada_en_carrito?: number;
  libro?: Libro;
}

export interface ConsultaIA {
  id: number;
  cliente_id: number | null;
  cliente_nombre: string | null;
  cliente_email?: string | null;
  prompt_usuario: string;
  modelo_ia: string;
  intencion_detectada: string;
  respuesta_resumen: string;
  latencia_ms: number;
  creado_en: string;
  recomendaciones: RecomendacionIAItem[];
}

export interface CartItem {
  libro: Libro;
  cantidad: number;
  consultaIaId?: number;
}

export interface SchemaColumn {
  name: string;
  sqlType: string;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
  references?: string;
  nullable?: boolean;
  unique?: boolean;
  description: string;
}

export interface SchemaRelation {
  targetTable: string;
  cardinality: '1:N' | 'N:1' | 'N:M';
  via: string;
  explanation: string;
}

export interface SchemaTableSpec {
  name: string;
  domain: 'Catálogo' | 'Transacciones' | 'Acceso' | 'Capa IA';
  summary: string;
  oralDefenseTip: string;
  columns: SchemaColumn[];
  indexes: string[];
  relations: SchemaRelation[];
}

export interface TableRowCounts {
  autores: number;
  categorias: number;
  libros: number;
  clientes: number;
  usuarios: number;
  sesiones: number;
  configuracion_acceso: number;
  ventas: number;
  detalle_ventas: number;
  movimientos_stock: number;
  pedidos_clientes: number;
  consultas_ia: number;
  recomendaciones_ia: number;
}
