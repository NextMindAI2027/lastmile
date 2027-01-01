import type { IconName } from './designIcons';

export type FlowActor = 'remitente' | 'transportista' | 'receptor';
export type FlowNodeType = 'start' | 'process' | 'qr' | 'end';

export type FlowNodeForm = {
  name: string;
  route: string;
  file: string;
  description: string;
};

export type FlowNode = {
  id: number;
  actor: FlowActor;
  label: string;
  y: number;
  type: FlowNodeType;
  desc: string;
  form?: FlowNodeForm;
};

export const FLOW_WIDTH = 960;
export const FLOW_HEIGHT = 1520;
export const FLOW_COL_X: Record<FlowActor, number> = {
  remitente: 160,
  transportista: 480,
  receptor: 800,
};

export const FLOW_COL_COLORS: Record<FlowActor, { main: string; dark: string; bg: string }> = {
  remitente: { main: '#00d2ff', dark: '#006880', bg: 'rgba(0,210,255,0.08)' },
  transportista: { main: '#ff9100', dark: '#8a4f00', bg: 'rgba(255,145,0,0.08)' },
  receptor: { main: '#ff5252', dark: '#8a2020', bg: 'rgba(255,82,82,0.08)' },
};

export const FLOW_NODES: FlowNode[] = [
  {
    id: 1,
    actor: 'remitente',
    label: '1. Login',
    y: 80,
    type: 'start',
    desc: 'El remitente inicia sesión en el sistema.',
    form: {
      name: 'Inicio de sesión',
      route: '/login',
      file: 'src/features/login/pages/LoginPage.tsx',
      description: 'Formulario de acceso con correo, contraseña, recuperación de clave y selección de perfil.',
    },
  },
  {
    id: 2,
    actor: 'remitente',
    label: '2. Crear Solicitud',
    y: 170,
    type: 'process',
    desc: 'El remitente crea una nueva solicitud de envío.',
    form: {
      name: 'Creación de solicitud de envío',
      route: '/app/crear',
      file: 'src/features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage.tsx',
      description: 'Asistente de 5 pasos: remitente, paquete, destinatario, adjuntos y pago del flete.',
    },
  },
  {
    id: 3,
    actor: 'remitente',
    label: '3. Mostrar QR #1',
    y: 260,
    type: 'qr',
    desc: 'El sistema genera el QR #1 y el remitente lo muestra al transportista.',
    form: {
      name: 'Compartir código QR',
      route: '/compartirqr',
      file: 'src/features/compartirqr/pages/CompartirQRPage.tsx',
      description: 'Pantalla para compartir el QR con el transportista por WhatsApp, correo, SMS o enlace.',
    },
  },
  {
    id: 4,
    actor: 'transportista',
    label: '4. Escanear QR #1',
    y: 350,
    type: 'qr',
    desc: 'El transportista escanea el QR #1 para aceptar la solicitud.',
    form: {
      name: 'Escaneo de código QR',
      route: '/qrescaneo',
      file: 'src/features/qrescaneo/pages/QREscaneoPage.tsx',
      description: 'Escáner con cámara, carga de imagen, historial de lecturas y validación del QR.',
    },
  },
  {
    id: 5,
    actor: 'transportista',
    label: '5. Pujar Flete (QR #2)',
    y: 440,
    type: 'qr',
    desc: 'El transportista realiza una puja por el flete del envío.',
    form: {
      name: 'Pujar flete',
      route: '/app/pujar-flete',
      file: 'src/features/pujarflete/pages/PujarFletePage.tsx',
      description: 'Formulario de oferta con valor, tiempo estimado, servicios adicionales y nota.',
    },
  },
  {
    id: 6,
    actor: 'remitente',
    label: '6. Ver Pujas',
    y: 530,
    type: 'process',
    desc: 'El remitente visualiza las pujas recibidas de los transportistas.',
    form: {
      name: 'Pujas recibidas',
      route: '/app/pujas',
      file: 'src/features/puja/pages/PujaPage.tsx',
      description: 'Listado comparativo de ofertas por precio, tiempo y ranking con opciones de aceptación.',
    },
  },
  {
    id: 7,
    actor: 'remitente',
    label: '7. Aceptar (QR #3)',
    y: 620,
    type: 'qr',
    desc: 'El remitente acepta una puja y se genera el QR #3.',
    form: {
      name: 'Confirmar asignación',
      route: '/qrasignacion',
      file: 'src/features/qrasignacion/pages/QRAsignacionPage.tsx',
      description: 'Confirmación de la puja aceptada, transportista asignado y QR de asignación.',
    },
  },
  {
    id: 8,
    actor: 'transportista',
    label: '8. Escanear QR #3',
    y: 710,
    type: 'qr',
    desc: 'El transportista escanea el QR #3 para confirmar la asignación.',
    form: {
      name: 'Escaneo de código QR',
      route: '/qrescaneo',
      file: 'src/features/qrescaneo/pages/QREscaneoPage.tsx',
      description: 'Escáner que valida el QR de asignación antes de iniciar la recogida.',
    },
  },
  {
    id: 9,
    actor: 'transportista',
    label: '9. Recoger Paquete (QR #4)',
    y: 800,
    type: 'qr',
    desc: 'El transportista recoge el paquete y genera el QR #4.',
    form: {
      name: 'Evidencia y QR de recogida',
      route: '/qrgenerado',
      file: 'src/features/qrgenerado/pages/QRGeneradoPage.tsx',
      description: 'Registro de fotos, ubicación GPS y generación del QR de recogida.',
    },
  },
  {
    id: 10,
    actor: 'remitente',
    label: '10. Escanear QR #4',
    y: 890,
    type: 'qr',
    desc: 'El remitente escanea el QR #4 para confirmar la entrega al transportista.',
    form: {
      name: 'Escaneo de código QR',
      route: '/qrescaneo',
      file: 'src/features/qrescaneo/pages/QREscaneoPage.tsx',
      description: 'Escáner de validación del QR de recogida presentado por el transportista.',
    },
  },
  {
    id: 11,
    actor: 'transportista',
    label: '11. Entregar al Receptor (QR #5)',
    y: 980,
    type: 'qr',
    desc: 'El transportista entrega el paquete al receptor con QR #5.',
    form: {
      name: 'QR de entrega',
      route: '/dashboardtransportista',
      file: 'src/shared/qr/QrStandard.tsx',
      description: 'Código QR estándar de entrega que el receptor debe escanear para confirmar la recepción.',
    },
  },
  {
    id: 12,
    actor: 'receptor',
    label: '12. Escanear QR #5',
    y: 1070,
    type: 'qr',
    desc: 'El receptor escanea el QR #5 para confirmar la recepción.',
    form: {
      name: 'Escaneo de código QR',
      route: '/qrescaneo',
      file: 'src/features/qrescaneo/pages/QREscaneoPage.tsx',
      description: 'Escáner del QR de entrega con validación en servidor del código escaneado.',
    },
  },
  {
    id: 13,
    actor: 'receptor',
    label: '13. Cerrar Transacción (QR #6)',
    y: 1160,
    type: 'qr',
    desc: 'El receptor cierra la transacción generando el QR #6.',
    form: {
      name: 'Confirmación de recepción',
      route: '/confirmacionrecepcion',
      file: 'src/features/confirmacionrecepcion/pages/ConfirmacionRecepcionPage.tsx',
      description: 'Checklist de recepción, observaciones, fotos, firma y confirmación de la entrega.',
    },
  },
  {
    id: 14,
    actor: 'remitente',
    label: '14. Confirmar Cierre',
    y: 1250,
    type: 'end',
    desc: 'El remitente confirma el cierre exitoso de la transacción.',
    form: {
      name: 'Confirmar transacción',
      route: '/confirmaciontransaccion',
      file: 'src/features/confirmaciontransaccion/pages/ConfirmacionTransaccionPage.tsx',
      description: 'Detalle de la transacción y firma final mediante autenticación biométrica.',
    },
  },
];

export const FLOW_CONNECTIONS: Array<[number, number, 'down' | 'cross']> = [
  [1, 2, 'down'],
  [2, 3, 'down'],
  [3, 4, 'cross'],
  [4, 5, 'down'],
  [5, 6, 'cross'],
  [6, 7, 'down'],
  [7, 8, 'cross'],
  [8, 9, 'down'],
  [9, 10, 'cross'],
  [10, 11, 'cross'],
  [11, 12, 'cross'],
  [12, 13, 'down'],
  [13, 14, 'cross'],
];

export const FLOW_LEGEND = [
  { label: 'Remitente', swatch: 'linear-gradient(135deg, #00d2ff, #0090b3)' },
  { label: 'Transportista', swatch: 'linear-gradient(135deg, #ff9100, #cc7400)' },
  { label: 'Receptor', swatch: 'linear-gradient(135deg, #ff5252, #c62828)' },
  { label: 'Sistema / Blockchain', swatch: 'linear-gradient(135deg, #7b2ff7, #5a1fd0)' },
  { label: 'QR / Escaneo', swatch: 'repeating-linear-gradient(90deg, #ffd740 0 4px, transparent 4px 8px)' },
];

export type ArchLayer = {
  id: string;
  y: number;
  h: number;
  color: string;
  label: string;
};

export const ARCH_WIDTH = 1000;
export const ARCH_HEIGHT = 1100;

export const ARCH_LAYERS: ArchLayer[] = [
  { id: 'frontend', y: 50, h: 200, color: '#00d2ff', label: 'FRONTEND (React + Vite)' },
  { id: 'backend', y: 320, h: 240, color: '#7b2ff7', label: 'BACKEND (Django + DRF)' },
  { id: 'database', y: 620, h: 100, color: '#ff9100', label: 'BASE DE DATOS' },
  { id: 'blockchain', y: 790, h: 260, color: '#00e676', label: 'BLOCKCHAIN (Red Permisionada)' },
];

export type ArchComponent = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  gradient: string;
  strokeColor: string;
  icon: IconName;
};

export type ArchConnection = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  dashed?: boolean;
};

export const ARCH_FRONTEND_Y = ARCH_LAYERS[0].y + 40;
export const ARCH_BACKEND_Y = ARCH_LAYERS[1].y + 50;
export const ARCH_DATABASE_Y = ARCH_LAYERS[2].y + 25;
export const ARCH_BLOCKCHAIN_Y = ARCH_LAYERS[3].y + 50;
export const ARCH_CONTRACT_Y = ARCH_BLOCKCHAIN_Y + 110;

export const ARCH_COMPONENTS: ArchComponent[] = [
  { id: 'remitente-ui', x: 80, y: ARCH_FRONTEND_Y, w: 180, h: 60, label: 'Remitente', gradient: 'grad-component', strokeColor: '#00d2ff', icon: 'user' },
  { id: 'transportista-ui', x: 290, y: ARCH_FRONTEND_Y, w: 180, h: 60, label: 'Transportista', gradient: 'grad-component', strokeColor: '#00d2ff', icon: 'user' },
  { id: 'receptor-ui', x: 500, y: ARCH_FRONTEND_Y, w: 180, h: 60, label: 'Receptor', gradient: 'grad-component', strokeColor: '#00d2ff', icon: 'user' },
  { id: 'admin-ui', x: 710, y: ARCH_FRONTEND_Y, w: 180, h: 60, label: 'Admin', gradient: 'grad-component', strokeColor: '#00d2ff', icon: 'user' },
  { id: 'api-gateway', x: 120, y: ARCH_BACKEND_Y, w: 220, h: 70, label: 'API Gateway (DRF)', gradient: 'grad-component', strokeColor: '#7b2ff7', icon: 'server' },
  { id: 'qr-service', x: 380, y: ARCH_BACKEND_Y, w: 220, h: 70, label: 'QR Service', gradient: 'grad-component', strokeColor: '#7b2ff7', icon: 'qr' },
  { id: 'blockchain-service', x: 640, y: ARCH_BACKEND_Y, w: 220, h: 70, label: 'Blockchain Service', gradient: 'grad-component', strokeColor: '#7b2ff7', icon: 'chain' },
  { id: 'postgresql', x: 250, y: ARCH_DATABASE_Y, w: 200, h: 60, label: 'PostgreSQL', gradient: 'grad-component', strokeColor: '#ff9100', icon: 'database' },
  { id: 'redis', x: 550, y: ARCH_DATABASE_Y, w: 200, h: 60, label: 'Redis', gradient: 'grad-component', strokeColor: '#ff9100', icon: 'database' },
  { id: 'nodo-remitente', x: 100, y: ARCH_BLOCKCHAIN_Y, w: 200, h: 70, label: 'Nodo Remitente', gradient: 'grad-component', strokeColor: '#00e676', icon: 'node' },
  { id: 'nodo-transportista', x: 400, y: ARCH_BLOCKCHAIN_Y, w: 200, h: 70, label: 'Nodo Transportista', gradient: 'grad-component', strokeColor: '#00e676', icon: 'node' },
  { id: 'nodo-receptor', x: 700, y: ARCH_BLOCKCHAIN_Y, w: 200, h: 70, label: 'Nodo Receptor', gradient: 'grad-component', strokeColor: '#00e676', icon: 'node' },
  { id: 'smart-contract', x: 250, y: ARCH_CONTRACT_Y, w: 220, h: 60, label: 'Smart Contract', gradient: 'grad-component', strokeColor: '#00e676', icon: 'contract' },
  { id: 'consenso', x: 530, y: ARCH_CONTRACT_Y, w: 220, h: 60, label: 'Consenso PBFT/RAFT', gradient: 'grad-component', strokeColor: '#00e676', icon: 'chain' },
];

export const ARCH_CONNECTIONS: ArchConnection[] = [
  { x1: 340, y1: ARCH_BACKEND_Y + 35, x2: 380, y2: ARCH_BACKEND_Y + 35, color: '#7b2ff7', dashed: true },
  { x1: 600, y1: ARCH_BACKEND_Y + 35, x2: 640, y2: ARCH_BACKEND_Y + 35, color: '#7b2ff7', dashed: true },
  { x1: 230, y1: ARCH_BACKEND_Y + 70, x2: 350, y2: ARCH_DATABASE_Y, color: '#ff9100', dashed: true },
  { x1: 490, y1: ARCH_BACKEND_Y + 70, x2: 650, y2: ARCH_DATABASE_Y, color: '#ff9100', dashed: true },
  { x1: 300, y1: ARCH_BLOCKCHAIN_Y + 70, x2: 360, y2: ARCH_CONTRACT_Y, color: '#00e676', dashed: true },
  { x1: 500, y1: ARCH_BLOCKCHAIN_Y + 70, x2: 640, y2: ARCH_CONTRACT_Y, color: '#00e676', dashed: true },
  { x1: 700, y1: ARCH_BLOCKCHAIN_Y + 70, x2: 640, y2: ARCH_CONTRACT_Y, color: '#00e676', dashed: true },
  { x1: 170, y1: ARCH_FRONTEND_Y + 60, x2: 230, y2: ARCH_BACKEND_Y, color: '#00d2ff' },
  { x1: 380, y1: ARCH_FRONTEND_Y + 60, x2: 490, y2: ARCH_BACKEND_Y, color: '#00d2ff' },
  { x1: 590, y1: ARCH_FRONTEND_Y + 60, x2: 490, y2: ARCH_BACKEND_Y, color: '#00d2ff' },
  { x1: 800, y1: ARCH_FRONTEND_Y + 60, x2: 750, y2: ARCH_BACKEND_Y, color: '#00d2ff' },
  { x1: 750, y1: ARCH_BACKEND_Y + 70, x2: 500, y2: ARCH_BLOCKCHAIN_Y, color: '#7b2ff7' },
];

export const ARCH_COMPONENT_INFO: Record<string, { title: string; desc: string }> = {
  'remitente-ui': { title: 'Panel Remitente', desc: 'Interfaz para crear solicitudes, ver pujas y confirmar entregas.' },
  'transportista-ui': { title: 'Panel Transportista', desc: 'Interfaz para escanear QR, pujar por fletes y gestionar entregas.' },
  'receptor-ui': { title: 'Panel Receptor', desc: 'Interfaz para confirmar recepción y cerrar transacciones.' },
  'admin-ui': { title: 'Panel Admin', desc: 'Administración del sistema, usuarios y configuración.' },
  'api-gateway': { title: 'API Gateway (DRF)', desc: 'Punto de entrada REST API que gestiona autenticación y enrutamiento.' },
  'qr-service': { title: 'QR Service', desc: 'Genera y valida códigos QR usando librería qrcode.' },
  'blockchain-service': { title: 'Blockchain Service', desc: 'Interactúa con la blockchain usando web3.py o Fabric SDK.' },
  postgresql: { title: 'PostgreSQL', desc: 'Base de datos relacional para datos off-chain del sistema.' },
  redis: { title: 'Redis', desc: 'Caché de eventos y sesiones para mejorar rendimiento.' },
  'nodo-remitente': { title: 'Nodo Remitente', desc: 'Nodo validador que representa al remitente en la red blockchain.' },
  'nodo-transportista': { title: 'Nodo Transportista', desc: 'Nodo validador que representa al transportista en la red.' },
  'nodo-receptor': { title: 'Nodo Receptor', desc: 'Nodo validador que representa al receptor en la red.' },
  'smart-contract': { title: 'Smart Contract', desc: 'ShipmentTracker - Contrato inteligente que gestiona el ciclo de vida del envío.' },
  consenso: { title: 'Consenso PBFT/RAFT', desc: 'Algoritmo de consenso para red permisionada de alto rendimiento.' },
};

export const ARCH_LEGEND = [
  { label: 'Frontend', swatch: 'linear-gradient(135deg, #00d2ff, #0090b3)' },
  { label: 'Backend', swatch: 'linear-gradient(135deg, #7b2ff7, #5a1fd0)' },
  { label: 'Blockchain', swatch: 'linear-gradient(135deg, #00e676, #008040)' },
  { label: 'Base de Datos', swatch: 'linear-gradient(135deg, #ff9100, #cc7400)' },
  { label: 'Comunicación', swatch: 'repeating-linear-gradient(90deg, #ffd740 0 4px, transparent 4px 8px)' },
];

export type SequenceActor = {
  name: string;
  x: number;
  color: string;
};

export const SEQUENCE_WIDTH = 1100;
export const SEQUENCE_HEIGHT = 1950;
export const SEQUENCE_START_Y = 90;
export const SEQUENCE_STEP_H = 62;

export const SEQUENCE_ACTORS: SequenceActor[] = [
  { name: 'REMITENTE', x: 110, color: '#00d2ff' },
  { name: 'SISTEMA', x: 330, color: '#7b2ff7' },
  { name: 'BLOCKCHAIN', x: 550, color: '#00e676' },
  { name: 'TRANSPORTISTA', x: 770, color: '#ff9100' },
  { name: 'RECEPTOR', x: 990, color: '#ff5252' },
];

export type SequenceCode = {
  file: string;
  functionName: string;
  language: 'typescript' | 'python';
  snippet: string;
};

export type SequenceMessage = {
  step: number;
  from: number;
  to: number;
  label: string;
  color: string;
  type?: 'dashed';
  desc: string;
  code: SequenceCode;
};

export const SEQUENCE_MESSAGES: SequenceMessage[] = [
  {
    step: 1,
    from: 0,
    to: 1,
    label: 'Crear Solicitud',
    color: '#00d2ff',
    desc: 'El remitente crea una solicitud de envío en el sistema.',
    code: {
      file: 'src/services/auth/shipments.ts',
      functionName: 'createShipment',
      language: 'typescript',
      snippet: [
        'export async function createShipment(',
        '  session: AuthSession,',
        '  payload: ShipmentCreatePayload,',
        '): Promise<VisibleShipment> {',
        '  const response = await apiFetch(`${API_BASE_URL}/shipments`, {',
        "    method: 'POST',",
        '    headers: {',
        "      'Content-Type': 'application/json',",
        '      Authorization: `Bearer ${session.access_token}`,',
        '    },',
        '    body: JSON.stringify(payload),',
        '  });',
        '  // …',
        '  if (!response.ok) throw new Error(await getErrorMessage(response));',
        '  const shipment = (await response.json()) as VisibleShipment;',
        '  shipment.idempotent_replay =',
        "    response.headers.get('Idempotency-Replayed') === 'true';",
        '  return shipment;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 2,
    from: 1,
    to: 2,
    label: 'Validar',
    color: '#7b2ff7',
    desc: 'El sistema valida la solicitud en la blockchain.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'create_shipment',
      language: 'python',
      snippet: `@router.post("", response_model=ShipmentListItem)
def create_shipment(
    command: ShipmentCreateCommand,
    response: Response,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    is_reverse_request = command.service_type == "LOGISTICA_INVERSA"
    if is_reverse_request:
        if user.role != "receptor" and not user.is_admin:
            raise HTTPException(
                status_code=403,
                detail="Solo los receptores pueden crear solicitudes de recogida de paquete",
            )
    elif user.role != "remitente" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los remitentes pueden crear solicitudes de entrega")

    fingerprint = _shipment_creation_fingerprint(command)
    existing = db.scalar(
        select(ShipmentRecord).where(
            ShipmentRecord.remitente_id == sender_id,
            ShipmentRecord.creation_fingerprint == fingerprint,
        )
    )
    if existing is not None:
        response.status_code = status.HTTP_200_OK
        response.headers["Idempotency-Replayed"] = "true"
        return to_list_item(existing, existing_contact, sender_email=user.email)
    # …`,
    },
  },
  {
    step: 3,
    from: 1,
    to: 0,
    label: 'QR #1',
    color: '#ff5252',
    type: 'dashed',
    desc: 'El sistema genera y envía un código QR #1 al remitente.',
    code: {
      file: 'backend/app/shipments/qr.py',
      functionName: 'issue_qr_token',
      language: 'python',
      snippet: `def issue_qr_token(*, now: datetime | None = None) -> tuple[str, str, datetime, datetime]:
    """Genera un token opaco y su hash para validación en servidor."""
    issued_at = now or datetime.now(timezone.utc)
    expires_at = issued_at + timedelta(seconds=QR_TTL_SECONDS)
    token = secrets.token_urlsafe(32)
    return token, qr_token_hash(token), issued_at, expires_at


def qr_token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()`,
    },
  },
  {
    step: 4,
    from: 0,
    to: 3,
    label: 'Mostrar QR',
    color: '#ff5252',
    type: 'dashed',
    desc: 'El remitente muestra el QR al transportista.',
    code: {
      file: 'src/shared/qr/payload.ts',
      functionName: 'buildPickupPayload',
      language: 'typescript',
      snippet: [
        'export function buildPickupPayload(',
        '  shipment: PickupShipmentLike | null | undefined,',
        '  location: PickupLocation | null,',
        '  token?: string | null,',
        '): string | null {',
        '  if (!shipment) return null;',
        "  const carrier = shipment.carrier_id || '';",
        '  const base = `EC1.R.${shipment.code}.${compactUuid(shipment.id)}.${compactUuid(carrier)}`;',
        '  const params = new URLSearchParams();',
        '  if (token) params.set(\'k\', token);',
        '  if (location) {',
        "    params.set('lat', String(Number(location.lat).toFixed(7)));",
        "    params.set('lng', String(Number(location.lng).toFixed(7)));",
        '    if (Number.isFinite(Number(location.accuracy))) {',
        "      params.set('acc', String(Math.round(Number(location.accuracy))));",
        '    }',
        '  }',
        "  if (!params.toString()) return base;",
        '  return `${base}?${params.toString()}`;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 5,
    from: 3,
    to: 1,
    label: 'Escanear QR',
    color: '#ff5252',
    desc: 'El transportista escanea el QR para verificar.',
    code: {
      file: 'src/shared/qr/payload.ts',
      functionName: 'parsePickupPayload',
      language: 'typescript',
      snippet: [
        'export function parsePickupPayload(raw: string): PickupQrPayload | null {',
        "  const [base, query = ''] = String(raw || '').trim().split('?');",
        "  const parts = base.split('.');",
        "  if (parts.length < 5 || parts[0] !== 'EC1' || parts[1] !== 'R') return null;",
        '  const code = parts[2];',
        '  const shipmentId = expandCompactUuid(parts[3]);',
        '  if (!code || !shipmentId) return null;',
        '  let token: string | null = null;',
        '  try {',
        "    token = new URLSearchParams(query).get('k');",
        '  } catch {',
        '    token = null;',
        '  }',
        '  return {',
        '    code,',
        '    shipmentId,',
        '    carrierId: expandCompactUuid(parts[4]),',
        '    token,',
        '    location: parseLocationQuery(query),',
        '  };',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 6,
    from: 1,
    to: 2,
    label: 'Verificar',
    color: '#7b2ff7',
    desc: 'El sistema verifica el QR en la blockchain.',
    code: {
      file: 'backend/app/shipments/qr.py',
      functionName: 'ensure_qr_token',
      language: 'python',
      snippet: `def ensure_qr_token(
    *,
    token: str | None,
    stored_hash: str | None,
    expires_at: datetime | None,
    used_at: datetime | None,
    label: str = "QR",
    now: datetime | None = None,
) -> None:
    if not token or not stored_hash:
        raise HTTPException(status_code=409, detail=f"{label} no ha sido emitido")
    if used_at is not None:
        raise HTTPException(status_code=409, detail=f"{label} ya fue utilizado")
    reference = now or datetime.now(timezone.utc)
    if expires_at is None or _aware(expires_at) <= _aware(reference):
        raise HTTPException(
            status_code=409,
            detail=f"{label} expiró después de 15 minutos; genera uno nuevo",
        )
    if not hmac.compare_digest(stored_hash, qr_token_hash(token)):
        raise HTTPException(status_code=409, detail=f"{label} no es válido")`,
    },
  },
  {
    step: 7,
    from: 2,
    to: 1,
    label: 'Autorizado',
    color: '#00e676',
    type: 'dashed',
    desc: 'La blockchain confirma que el QR es autorizado.',
    code: {
      file: 'backend/app/shipments/qr.py',
      functionName: 'ensure_qr_fresh',
      language: 'python',
      snippet: `def ensure_qr_fresh(
    generated_at: datetime | None,
    *,
    label: str = "QR",
    now: datetime | None = None,
) -> None:
    if generated_at is None:
        raise HTTPException(
            status_code=409,
            detail=f"{label} no ha sido generado",
        )
    if qr_expired(generated_at, now=now):
        raise HTTPException(
            status_code=409,
            detail=f"{label} expiró después de 15 minutos; genera uno nuevo",
        )`,
    },
  },
  {
    step: 8,
    from: 3,
    to: 1,
    label: 'Firmar',
    color: '#00e676',
    desc: 'El transportista firma digitalmente la recogida.',
    code: {
      file: 'src/services/auth/shipments.ts',
      functionName: 'completePickup',
      language: 'typescript',
      snippet: [
        'export async function completePickup(',
        '  session: AuthSession,',
        '  shipmentId: string,',
        '  code: string,',
        '  carrierId: string,',
        '  token: string,',
        '): Promise<VisibleShipment> {',
        '  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/recoger`, {',
        "    method: 'POST',",
        '    headers: {',
        "      'Content-Type': 'application/json',",
        '      Authorization: `Bearer ${session.access_token}`,',
        '    },',
        '    body: JSON.stringify({ code, token, carrier_id: carrierId }),',
        '  });',
        '  if (!response.ok) throw new Error(await getErrorMessage(response));',
        '  return (await response.json()) as VisibleShipment;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 9,
    from: 1,
    to: 2,
    label: 'Registrar',
    color: '#00e676',
    desc: 'El sistema registra la firma en la blockchain.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'complete_pickup',
      language: 'python',
      snippet: `@router.post("/{shipment_id}/recoger", response_model=ShipmentListItem)
def complete_pickup(
    shipment_id: UUID,
    command: PickupQrScanCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Termina la recogida: el envío pasa de pendiente de recogida a en tránsito."""
    # …
    ensure_pickup_evidence(db, shipment)
    ensure_qr_token(
        token=command.token,
        stored_hash=shipment.pickup_qr_token_hash,
        expires_at=shipment.pickup_qr_expires_at,
        used_at=shipment.pickup_qr_used_at,
        label="QR de recogida",
    )

    now = datetime.now(timezone.utc)
    shipment.pickup_qr_used_at = now
    _record_status_transition(
        db,
        shipment,
        "EN_TRANSITO",
        user_id,
        now,
        operation="pickup",
        idempotency_key=idempotency_key,
    )
    shipment.hora_recogida_real = now
    settle_shipment_commissions(db, shipment, "pickup", now)
    db.commit()
    return _shipment_response(db, shipment)`,
    },
  },
  {
    step: 10,
    from: 1,
    to: 0,
    label: 'Notificación',
    color: '#ff9100',
    type: 'dashed',
    desc: 'El sistema notifica al remitente que el paquete fue recogido.',
    code: {
      file: 'backend/app/notifications/derivation.py',
      functionName: 'build_status_item',
      language: 'python',
      snippet: `def build_status_item(
    *,
    notification_id: str,
    status: str,
    shipment_id: str,
    created_at: datetime,
    actor_name: str | None = None,
    detail: str | None = None,
) -> NotificationItem:
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type=status_notification_type(status),
        notification_code=status_notification_code(status),
        title=status_title(status, code),
        description=status_description(status, actor_name, detail),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="timeline",
    )`,
    },
  },
  {
    step: 11,
    from: 3,
    to: 1,
    label: 'Pujar',
    color: '#ff9100',
    desc: 'El transportista realiza una puja por el envío.',
    code: {
      file: 'src/services/auth/shipments.ts',
      functionName: 'createBid',
      language: 'typescript',
      snippet: [
        'export async function createBid(',
        '  session: AuthSession,',
        '  payload: BidCreatePayload,',
        '): Promise<BidOut> {',
        '  const response = await apiFetch(`${API_BASE_URL}/bids`, {',
        "    method: 'POST',",
        '    headers: {',
        '      Authorization: `Bearer ${session.access_token}`,',
        "      'Content-Type': 'application/json',",
        '    },',
        '    body: JSON.stringify(payload),',
        '  });',
        '  if (!response.ok) throw new Error(await getErrorMessage(response));',
        '  return (await response.json()) as BidOut;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 12,
    from: 1,
    to: 2,
    label: 'Registrar Puja',
    color: '#00e676',
    desc: 'El sistema registra la puja en la blockchain.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'create_bid',
      language: 'python',
      snippet: `@bids_router.post("", response_model=BidOut)
def create_bid(
    command: BidCreateCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los transportistas pueden enviar pujas")
    shipment = db.get(ShipmentRecord, command.shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if shipment.estado != "EN_PUJA":
        raise HTTPException(
            status_code=409,
            detail=f"La solicitud ya no está disponible para pujar (estado: {shipment.estado})",
        )
    # …
    bid = BidRecord(
        id=uuid4(),
        monto=command.monto,
        moneda=command.moneda.upper(),
        estado="OFRECIDA",
        nota=command.nota.strip(),
        servicios=json.dumps([s.strip() for s in command.servicios if s.strip()], ensure_ascii=False),
        tiempo_entrega=command.tiempo_entrega.strip(),
        created_at=now,
        shipment_id=command.shipment_id,
        transportista_id=transportista_id,
    )
    db.add(bid)
    db.commit()
    db.refresh(bid)
    return BidOut(...)`,
    },
  },
  {
    step: 13,
    from: 1,
    to: 0,
    label: 'Notificación Puja',
    color: '#ff9100',
    type: 'dashed',
    desc: 'El sistema notifica al remitente sobre la puja recibida.',
    code: {
      file: 'backend/app/notifications/derivation.py',
      functionName: 'build_bid_item',
      language: 'python',
      snippet: `def build_bid_item(
    *,
    notification_id: str,
    shipment_id: str,
    created_at: datetime,
    carrier_name: str | None,
    amount: Decimal | int | float | None,
    currency: str,
    destination: str | None,
) -> NotificationItem:
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type="bid",
        notification_code="shipment_bid_received",
        title=bid_title(code),
        description=bid_description(carrier_name, amount, currency, destination),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="bids",
    )`,
    },
  },
  {
    step: 14,
    from: 0,
    to: 1,
    label: 'Aceptar Puja',
    color: '#00d2ff',
    desc: 'El remitente acepta la puja del transportista.',
    code: {
      file: 'src/services/auth/shipments.ts',
      functionName: 'acceptBid',
      language: 'typescript',
      snippet: [
        'export async function acceptBid(',
        '  session: AuthSession,',
        '  bidId: string,',
        '): Promise<BidOut> {',
        '  const response = await apiFetch(`${API_BASE_URL}/bids/${bidId}/accept`, {',
        "    method: 'POST',",
        '    headers: { Authorization: `Bearer ${session.access_token}` },',
        '  });',
        '  if (!response.ok) throw new Error(await getErrorMessage(response));',
        '  return (await response.json()) as BidOut;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 15,
    from: 1,
    to: 2,
    label: 'Registrar Aceptación',
    color: '#00e676',
    desc: 'El sistema registra la aceptación en la blockchain.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'accept_bid',
      language: 'python',
      snippet: `@bids_router.post("/{bid_id}/accept", response_model=BidOut)
def accept_bid(
    bid_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El remitente acepta una puja: el envío pasa a pendiente de recogida."""
    bid = db.scalar(select(BidRecord).where(BidRecord.id == bid_id).with_for_update())
    if bid is None:
        raise HTTPException(status_code=404, detail="La puja no existe")
    shipment = _locked_shipment(db, bid.shipment_id)
    # …
    if replayed is None:
        bid.estado = "ACEPTADA"
        db.execute(
            update(BidRecord)
            .where(
                BidRecord.shipment_id == shipment.id,
                BidRecord.id != bid.id,
                BidRecord.estado == "OFRECIDA",
            )
            .values(estado="RECHAZADA")
        )
        _record_status_transition(
            db,
            shipment,
            "PENDIENTE_RECOGIDA",
            user_id,
            operation="accept_bid",
            idempotency_key=idempotency_key,
        )
        shipment.transportador_id = bid.transportista_id
        shipment.precio_aceptado = bid.monto
        db.commit()
    db.refresh(bid)
    return BidOut(...)`,
    },
  },
  {
    step: 16,
    from: 1,
    to: 0,
    label: 'QR #3',
    color: '#ff5252',
    type: 'dashed',
    desc: 'El sistema genera QR #3 para la entrega.',
    code: {
      file: 'backend/app/shipments/qr.py',
      functionName: 'issue_qr_token',
      language: 'python',
      snippet: `def issue_qr_token(*, now: datetime | None = None) -> tuple[str, str, datetime, datetime]:
    """Genera un token opaco y su hash para validación en servidor."""
    issued_at = now or datetime.now(timezone.utc)
    expires_at = issued_at + timedelta(seconds=QR_TTL_SECONDS)
    token = secrets.token_urlsafe(32)
    return token, qr_token_hash(token), issued_at, expires_at`,
    },
  },
  {
    step: 17,
    from: 3,
    to: 1,
    label: 'Escanear QR #3',
    color: '#ff5252',
    desc: 'El transportista escanea el QR de entrega.',
    code: {
      file: 'src/shared/qr/client.ts',
      functionName: 'decodeQrFromVideo',
      language: 'typescript',
      snippet: [
        'export function decodeQrFromVideo(',
        '  video: HTMLVideoElement,',
        '  canvas: HTMLCanvasElement,',
        '  options: QrDecodeOptions = {},',
        '): string | null {',
        "  const { maxSide = 720, inversionAttempts = 'dontInvert' } = options;",
        '  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;',
        '  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));',
        '  const width = Math.max(1, Math.round(video.videoWidth * scale));',
        '  const height = Math.max(1, Math.round(video.videoHeight * scale));',
        '  canvas.width = width;',
        '  canvas.height = height;',
        "  const context = canvas.getContext('2d', { willReadFrequently: true });",
        '  if (!context) return null;',
        '  context.drawImage(video, 0, 0, width, height);',
        '  const image = context.getImageData(0, 0, width, height);',
        '  return jsQR(image.data, width, height, { inversionAttempts })?.data || null;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 18,
    from: 1,
    to: 2,
    label: 'Registrar Escaneo',
    color: '#00e676',
    desc: 'El sistema registra el escaneo en la blockchain.',
    code: {
      file: 'backend/app/events/commands.py',
      functionName: 'append_event',
      language: 'python',
      snippet: `def append_event(db: Session, command: EventCommand) -> StoredEvent:
    if command.aggregate_type not in AGGREGATE_TYPES:
        raise EventValidationError(
            f"Tipo de agregado no reconocido: {command.aggregate_type}"
        )
    if command.event_type not in EVENT_TYPES:
        raise EventValidationError(f"Tipo de evento no reconocido: {command.event_type}")
    # …
    current_version = db.scalar(
        select(func.max(StoredEvent.version)).where(
            StoredEvent.aggregate_type == command.aggregate_type,
            StoredEvent.aggregate_id == command.aggregate_id,
        )
    ) or 0
    event = StoredEvent(
        aggregate_type=command.aggregate_type,
        aggregate_id=command.aggregate_id,
        event_type=command.event_type,
        version=current_version + 1,
        actor_id=command.actor_id,
        payload=command.payload,
        metadata_json=command.metadata,
        idempotency_key=command.idempotency_key,
    )
    db.add(event)
    db.flush()
    project_shipment_event(db, event)
    db.commit()
    db.refresh(event)
    return event`,
    },
  },
  {
    step: 19,
    from: 3,
    to: 1,
    label: 'Recoger (QR #4)',
    color: '#ff5252',
    desc: 'El transportista confirma la recogida con QR #4.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'issue_pickup_qr',
      language: 'python',
      snippet: `@router.post("/{shipment_id}/pickup-qr", response_model=PickupQrTokenOut)
def issue_pickup_qr(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Emite un token opaco, de un solo uso y 15 minutos para el QR de recogida."""
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede emitir el QR de recogida")
    if shipment.estado != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se emite el QR antes de la recogida (estado: {shipment.estado})",
        )
    ensure_pickup_evidence(db, shipment)

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    shipment.pickup_qr_token_hash = token_hash
    shipment.pickup_qr_expires_at = expires_at
    shipment.pickup_qr_used_at = None
    shipment.updated_at = now
    db.commit()
    return PickupQrTokenOut(
        token=token,
        issued_at=issued_at,
        expires_at=expires_at,
        shipment_id=str(shipment.id),
    )`,
    },
  },
  {
    step: 20,
    from: 1,
    to: 2,
    label: 'Registrar Recogida',
    color: '#00e676',
    desc: 'El sistema registra la recogida en la blockchain.',
    code: {
      file: 'backend/app/shipments/evidence.py',
      functionName: 'store_pickup_evidence',
      language: 'python',
      snippet: `def store_pickup_evidence_photos(
    db: Session,
    shipment_id: UUID,
    photo_data_urls: list[str],
) -> list[ShipmentAttachment]:
    records: list[ShipmentAttachment] = []
    total = len(photo_data_urls)
    for index, photo_data_url in enumerate(photo_data_urls, start=1):
        original_name = (
            "foto_recogida.jpg" if total == 1 else f"foto_recogida_{index}.jpg"
        )
        records.append(
            _store_evidence_file(
                db,
                shipment_id,
                "foto_recogida",
                "fotografía de recogida",
                photo_data_url,
                original_name,
                "REC",
                index=index,
            )
        )
    return records


def store_pickup_evidence(
    db: Session,
    shipment_id: UUID,
    photo_data_url: str,
) -> ShipmentAttachment:
    return store_pickup_evidence_photos(db, shipment_id, [photo_data_url])[0]`,
    },
  },
  {
    step: 21,
    from: 3,
    to: 4,
    label: 'Entregar',
    color: '#00d2ff',
    desc: 'El transportista entrega el paquete al receptor.',
    code: {
      file: 'src/features/dashboardtransportista/pages/DashBoardTransportistaPage.tsx',
      functionName: 'openDeliveryQr',
      language: 'typescript',
      snippet: [
        'const openDeliveryQr = useCallback((bid: MyBid) => {',
        '  const shipmentId = bid.shipment_id;',
        '  activeDeliveryShipmentIdRef.current = shipmentId;',
        '  const session = getSession();',
        '  if (!session?.user) {',
        "    showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');",
        '    return;',
        '  }',
        '  const shipment = allShipmentsById.get(shipmentId);',
        '  // …',
        '  const deliveredAt = new Date();',
        '  const carrier = {',
        '    id: session.user.id,',
        "    nombre: session.user.name || '',",
        "    correo: session.user.email || '',",
        '  };',
        '  const payload = JSON.stringify({',
        "    tipo: 'EC1_ENTREGA',",
        '    version: 1,',
        '    envio: { id: shipmentId, codigo: bid.shipment_code },',
        '    transportador: carrier,',
        "    receptor: { nombre: shipment?.recipient_name || '' },",
        '    fecha_entrega: deliveredAt.toISOString(),',
        '  });',
        '  setDeliveryQr({',
        '    shipmentId,',
        '    code: bid.shipment_code,',
        '    carrier,',
        '    recipientName: shipment?.recipient_name || \'\',',
        '    deliveredAt: deliveredAt.toISOString(),',
        '    payload,',
        '  });',
        '}, [allShipmentsById, showToast]);',
      ].join('\n'),
    },
  },
  {
    step: 22,
    from: 4,
    to: 1,
    label: 'Escanear QR Entrega',
    color: '#ff5252',
    desc: 'El receptor escanea el QR para confirmar entrega.',
    code: {
      file: 'src/shared/qr/payload.ts',
      functionName: 'parseDeliveryPayload',
      language: 'typescript',
      snippet: [
        'export function parseDeliveryPayload(raw: string): DeliveryQrPayload | null {',
        '  const data = parseDeliveryJson(raw);',
        "  if (!data || data.tipo !== 'EC1_ENTREGA') return null;",
        "  const shipmentId = data.envio?.id ? String(data.envio.id) : '';",
        "  const code = data.envio?.codigo ? String(data.envio.codigo) : '';",
        '  if (!shipmentId || !code) return null;',
        '  return {',
        '    shipmentId,',
        '    code,',
        '    carrierId: data.transportador?.id ? String(data.transportador.id) : undefined,',
        "    carrierName: data.transportador?.nombre ? String(data.transportador.nombre) : '',",
        "    recipientName: data.receptor?.nombre ? String(data.receptor.nombre) : '',",
        "    deliveredAt: data.fecha_entrega ? String(data.fecha_entrega) : '',",
        '    raw: String(raw).trim(),',
        '  };',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 23,
    from: 1,
    to: 2,
    label: 'Registrar Entrega',
    color: '#00e676',
    desc: 'El sistema registra la entrega en la blockchain.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'confirm_reception',
      language: 'python',
      snippet: `@router.post("/{shipment_id}/entregar", response_model=ShipmentListItem)
def confirm_reception(
    shipment_id: UUID,
    command: ReceptionObservationCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El receptor confirma la recepción: el envío pasa de en tránsito a entregado."""
    allowed = user.is_admin or shipment.destinatario_id == user_id
    if not allowed:
        raise HTTPException(status_code=403, detail="Solo el destinatario puede confirmar la recepción")
    # …
    if command.delivery_qr_generated_at is not None:
        ensure_qr_fresh(command.delivery_qr_generated_at, label="QR de entrega")

    now = datetime.now(timezone.utc)
    _record_status_transition(
        db,
        shipment,
        "ENTREGADO",
        user_id,
        now,
        observation=observacion,
        operation="reception",
        idempotency_key=idempotency_key,
    )
    store_reception_evidence(
        db,
        shipment.id,
        signature_data_url,
        photo_data_urls,
        actor_id=user_id,
    )
    shipment.hora_entrega_real = now
    settle_shipment_commissions(db, shipment, "delivery", now)
    db.commit()
    return _shipment_response(db, shipment)`,
    },
  },
  {
    step: 24,
    from: 1,
    to: 0,
    label: 'Notificación Entrega',
    color: '#ff9100',
    type: 'dashed',
    desc: 'El sistema notifica al remitente que la entrega fue completada.',
    code: {
      file: 'backend/app/notifications/derivation.py',
      functionName: 'build_status_item',
      language: 'python',
      snippet: `def build_status_item(
    *,
    notification_id: str,
    status: str,
    shipment_id: str,
    created_at: datetime,
    actor_name: str | None = None,
    detail: str | None = None,
) -> NotificationItem:
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type=status_notification_type(status),
        notification_code=status_notification_code(status),
        title=status_title(status, code),
        description=status_description(status, actor_name, detail),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="timeline",
    )`,
    },
  },
  {
    step: 25,
    from: 4,
    to: 1,
    label: 'Firmar Entrega',
    color: '#00e676',
    desc: 'El receptor firma digitalmente la recepción.',
    code: {
      file: 'src/services/auth/shipments.ts',
      functionName: 'confirmReception',
      language: 'typescript',
      snippet: [
        'export async function confirmReception(',
        '  session: AuthSession,',
        '  shipmentId: string,',
        "  observacion = '',",
        '  evidence: ReceptionEvidence = {},',
        '): Promise<VisibleShipment> {',
        '  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/entregar`, {',
        "    method: 'POST',",
        '    headers: {',
        "      'Content-Type': 'application/json',",
        '      Authorization: `Bearer ${session.access_token}`,',
        '    },',
        '    body: JSON.stringify({',
        '      observacion: observacion.trim(),',
        '      checklist: evidence.checklist,',
        '      signature_data_url: evidence.signatureDataUrl || null,',
        '      photo_data_urls: evidence.photoDataUrls || [],',
        '      delivery_qr_generated_at: evidence.deliveryQrGeneratedAt || null,',
        '      latitude: evidence.latitude ?? null,',
        '      longitude: evidence.longitude ?? null,',
        '      accuracy_m: evidence.accuracyM ?? null,',
        '    }),',
        '  });',
        '  if (!response.ok) throw new Error(await getErrorMessage(response));',
        '  return (await response.json()) as VisibleShipment;',
        '}',
      ].join('\n'),
    },
  },
  {
    step: 26,
    from: 1,
    to: 2,
    label: 'Registrar Firma',
    color: '#00e676',
    desc: 'El sistema registra la firma del receptor en la blockchain.',
    code: {
      file: 'backend/app/shipments/evidence.py',
      functionName: 'store_reception_evidence',
      language: 'python',
      snippet: `def store_reception_evidence(
    db: Session,
    shipment_id: UUID,
    signature_data_url: str | None,
    photo_data_urls: list[str],
    *,
    actor_id: UUID | None = None,
) -> list[ShipmentAttachment]:
    if not signature_data_url and not photo_data_urls:
        return []

    records: list[ShipmentAttachment] = []
    if signature_data_url:
        existing_signature = db.scalar(
            select(ShipmentAttachment.id).where(
                ShipmentAttachment.shipment_id == shipment_id,
                ShipmentAttachment.kind == "firma",
            )
        )
        if existing_signature is None:
            records.append(
                _store_evidence_file(
                    db,
                    shipment_id,
                    "firma",
                    "firma",
                    signature_data_url,
                    "firma_receptor.png",
                    "FIR",
                )
            )
    # …`,
    },
  },
  {
    step: 27,
    from: 1,
    to: 0,
    label: 'Completado',
    color: '#00e676',
    type: 'dashed',
    desc: 'El sistema notifica al remitente que el envío fue completado.',
    code: {
      file: 'backend/app/notifications/derivation.py',
      functionName: 'status_description',
      language: 'python',
      snippet: `def status_description(
    status: str,
    actor_name: str | None = None,
    detail: str | None = None,
) -> str:
    base = STATUS_DESCRIPTIONS.get(status, "El envío actualizó su estado.")
    if status == "DEVOLUCION" and detail and detail.strip():
        base = f"{base} Motivo: {detail.strip()}"
    if actor_name and status not in {"ENTREGADO"}:
        return f"{base} Actualizado por {actor_name}."
    return base`,
    },
  },
  {
    step: 28,
    from: 2,
    to: 1,
    label: 'Confirmar',
    color: '#00e676',
    type: 'dashed',
    desc: 'La blockchain confirma la finalización del proceso.',
    code: {
      file: 'backend/app/shipments/router.py',
      functionName: 'close_shipment',
      language: 'python',
      snippet: `@router.post("/{shipment_id}/cerrar", response_model=ShipmentListItem)
def close_shipment(
    shipment_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Cierra un envío entregado o una devolución recibida."""
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede cerrar el envío")
    if shipment.estado == "CERRADO":
        return _shipment_response(db, shipment)
    if shipment.estado not in ("ENTREGADO", "DEVOLUCION_RECIBIDA"):
        raise HTTPException(
            status_code=409,
            detail=f"Solo se pueden cerrar envíos entregados o devoluciones recibidas (estado: {shipment.estado})",
        )

    now = datetime.now(timezone.utc)
    _record_status_transition(
        db,
        shipment,
        "CERRADO",
        user_id,
        now,
        operation="close",
        idempotency_key=idempotency_key,
    )
    shipment.updated_at = now
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)`,
    },
  },
];

export const SEQUENCE_LEGEND = [
  { label: 'Solicitud / Acción', color: '#00d2ff' },
  { label: 'Verificación Blockchain', color: '#7b2ff7' },
  { label: 'Registro / Confirmación', color: '#00e676' },
  { label: 'Notificación', color: '#ff9100' },
  { label: 'QR / Escaneo', color: '#ff5252' },
];
