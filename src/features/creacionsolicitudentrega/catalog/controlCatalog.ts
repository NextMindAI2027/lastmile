import type { ChatbotControlHelp } from '../../chatbot/controlHelp';

export type ControlCatalogStep = 0 | 1 | 2 | 3 | 4 | 5;

export interface ControlCatalogEntry extends ChatbotControlHelp {
  id: string;
  step: ControlCatalogStep;
  paso: string;
  label: string;
  tipo_control: string;
  tipo_dato: string;
  requerido: boolean;
  Utilidad_Dato_Control: string;
}

const STEP_LABELS: Record<ControlCatalogStep, string> = {
  0: 'Navegación del stepper',
  1: 'Datos del Remitente',
  2: 'Datos del Paquete / Carga',
  3: 'Datos del Destinatario',
  4: 'Adjuntos Envío',
  5: 'Pago Flete',
};

function control(
  step: ControlCatalogStep,
  data: Omit<ControlCatalogEntry, 'step' | 'paso'>,
): ControlCatalogEntry {
  return { ...data, step, paso: STEP_LABELS[step] };
}

export const CONTROL_CATALOG: ControlCatalogEntry[] = [
  control(1, {
    id: 'originAddress',
    label: 'Dirección de Origen',
    tipo_control: 'Input de texto',
    tipo_dato: 'Texto (dirección)',
    requerido: true,
    Utilidad_Dato_Control: 'Define el lugar donde se recogerá el envío. Se usa para calcular la ruta, mostrar el origen al transportista, validar la cobertura y completar la dirección estructurada de recogida.',
  }),
  control(1, {
    id: 'originAddressValidate',
    label: 'Validar dirección de origen',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (sin dato)',
    requerido: false,
    Utilidad_Dato_Control: 'Abre el selector de dirección para elegir departamento, ciudad y dirección exacta de origen, y deja la dirección lista para validación.',
  }),
  control(1, {
    id: 'senderName',
    label: 'Contacto del remitente',
    tipo_control: 'Input de texto',
    tipo_dato: 'Texto (nombre)',
    requerido: true,
    Utilidad_Dato_Control: 'Nombre de la persona que entrega el envío. Se usa como contacto del origen para coordinar la recogida e identificar quién entrega el paquete o la carga.',
  }),
  control(1, {
    id: 'senderPhone',
    label: 'Teléfono del remitente',
    tipo_control: 'Input telefónico',
    tipo_dato: 'Texto numérico (10 dígitos)',
    requerido: true,
    Utilidad_Dato_Control: 'Número de contacto del remitente. Se usa para coordinar la recogida, confirmar datos y notificar novedades del envío.',
  }),
  control(2, {
    id: 'description',
    label: 'Descripción',
    tipo_control: 'Textarea',
    tipo_dato: 'Texto libre',
    requerido: true,
    Utilidad_Dato_Control: 'Describe el contenido del paquete o carga. Se usa para que el transportista sepa qué transporta y para validar la solicitud.',
  }),
  control(2, {
    id: 'weight',
    label: 'Peso (kg)',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número decimal (kg)',
    requerido: true,
    Utilidad_Dato_Control: 'Peso total del paquete o carga. Se usa para calcular el flete, estimar la capacidad y controlar el límite de 32 kg para paquetería.',
  }),
  control(2, {
    id: 'length',
    label: 'Largo (cm)',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número decimal (cm)',
    requerido: false,
    Utilidad_Dato_Control: 'Dimensión mayor del paquete. Se usa para estimar el volumen y la capacidad necesaria del vehículo.',
  }),
  control(2, {
    id: 'width',
    label: 'Ancho (cm)',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número decimal (cm)',
    requerido: false,
    Utilidad_Dato_Control: 'Dimensión horizontal del paquete. Se usa junto con largo y alto para estimar el volumen y la capacidad del vehículo.',
  }),
  control(2, {
    id: 'height',
    label: 'Alto (cm)',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número decimal (cm)',
    requerido: false,
    Utilidad_Dato_Control: 'Dimensión vertical del paquete. Se usa junto con largo y ancho para estimar el volumen y la capacidad del vehículo.',
  }),
  control(2, {
    id: 'declaredValue',
    label: 'Valor Declarado',
    tipo_control: 'Input de moneda',
    tipo_dato: 'Moneda (COP)',
    requerido: true,
    Utilidad_Dato_Control: 'Valor comercial del contenido. Se usa para definir la responsabilidad y cobertura del envío y para soportar reclamaciones.',
  }),
  control(2, {
    id: 'distanceKm',
    label: 'Distancia estimada (km)',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número decimal (km)',
    requerido: false,
    Utilidad_Dato_Control: 'Distancia aproximada entre origen y destino. Se usa para estimar el costo del flete y como referencia para la puja de transportistas.',
  }),
  control(2, {
    id: 'preferredCarrier',
    label: 'Transportador preferente (opcional)',
    tipo_control: 'Dropdownlist (select)',
    tipo_dato: 'Selección única (ID del transportador)',
    requerido: false,
    Utilidad_Dato_Control: 'Restringe la puja a un transportista de confianza. Si queda vacío, el envío se publica como puja abierta para todos los transportistas elegibles.',
  }),
  control(3, {
    id: 'prevShipmentsBtn',
    label: 'Envío Anterior',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (sin dato)',
    requerido: false,
    Utilidad_Dato_Control: 'Abre el listado de envíos entregados anteriores para reutilizar los datos del destinatario en el envío actual.',
  }),
  control(3, {
    id: 'recipientEmail',
    label: 'Correo del destinatario',
    tipo_control: 'Input de correo electrónico',
    tipo_dato: 'Correo electrónico',
    requerido: true,
    Utilidad_Dato_Control: 'Correo del destinatario. Se usa para verificar si está registrado, completar automáticamente sus datos y enviar notificaciones del envío.',
  }),
  control(3, {
    id: 'destinationAddress',
    label: 'Dirección de Destino',
    tipo_control: 'Input de texto',
    tipo_dato: 'Texto (dirección)',
    requerido: true,
    Utilidad_Dato_Control: 'Define el lugar donde se entregará el envío. Se usa para calcular la ruta, mostrar el destino y validar la cobertura de entrega.',
  }),
  control(3, {
    id: 'destinationAddressValidate',
    label: 'Validar dirección de destino',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (sin dato)',
    requerido: false,
    Utilidad_Dato_Control: 'Abre el selector de dirección para elegir departamento, ciudad y dirección exacta de destino, y deja la dirección lista para validación.',
  }),
  control(3, {
    id: 'recipientName',
    label: 'Contacto del destinatario',
    tipo_control: 'Input de texto',
    tipo_dato: 'Texto (nombre)',
    requerido: true,
    Utilidad_Dato_Control: 'Nombre de la persona que recibe el envío. Se usa como contacto en destino para coordinar y confirmar la entrega.',
  }),
  control(3, {
    id: 'recipientPhone',
    label: 'Teléfono del destinatario',
    tipo_control: 'Input telefónico',
    tipo_dato: 'Texto numérico (10 dígitos)',
    requerido: true,
    Utilidad_Dato_Control: 'Número de contacto del destinatario. Se usa para coordinar la entrega y notificar su estado.',
  }),
  control(3, {
    id: 'deliveryDate',
    label: 'Fecha y Hora de Entrega Deseada · Fecha',
    tipo_control: 'Input de fecha',
    tipo_dato: 'Fecha (AAAA-MM-DD)',
    requerido: true,
    Utilidad_Dato_Control: 'Fecha en que debe realizarse la entrega. Se usa para programar el envío y debe ser igual o posterior a la fecha actual.',
  }),
  control(3, {
    id: 'deliveryHour',
    label: 'Fecha y Hora de Entrega Deseada · Hora',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número (1 a 12)',
    requerido: true,
    Utilidad_Dato_Control: 'Hora deseada de entrega en formato de 12 horas. Se combina con los minutos y a.m./p.m. para calcular la fecha y hora de entrega.',
  }),
  control(3, {
    id: 'deliveryMinute',
    label: 'Fecha y Hora de Entrega Deseada · Minutos',
    tipo_control: 'Input numérico',
    tipo_dato: 'Número (00 a 59)',
    requerido: true,
    Utilidad_Dato_Control: 'Minutos de la hora de entrega deseada. Se combinan con la hora y a.m./p.m. para programar la entrega.',
  }),
  control(3, {
    id: 'deliveryMeridiem',
    label: 'Fecha y Hora de Entrega Deseada · Meridiano',
    tipo_control: 'Dropdownlist (select)',
    tipo_dato: 'Selección única (a.m./p.m.)',
    requerido: true,
    Utilidad_Dato_Control: 'Indica si la hora de entrega es de la mañana (a.m.) o de la tarde/noche (p.m.). Se usa para construir la fecha y hora completa de entrega.',
  }),
  control(4, {
    id: 'uploadDocType',
    label: 'Tipo de Documento',
    tipo_control: 'Dropdownlist (select)',
    tipo_dato: 'Selección única (tipo de documento)',
    requerido: true,
    Utilidad_Dato_Control: 'Clasifica el archivo adjunto (factura, remisión, etc.). Se usa para nombrar el documento y asociarlo correctamente al envío.',
  }),
  control(4, {
    id: 'uploadDocNumber',
    label: 'Número de Documento',
    tipo_control: 'Input de texto',
    tipo_dato: 'Texto (mínimo 3 caracteres)',
    requerido: true,
    Utilidad_Dato_Control: 'Número o referencia del documento adjunto. Se usa para identificar el soporte y generar el nombre preliminar del archivo.',
  }),
  control(4, {
    id: 'uploadPhysicalDocument',
    label: 'Doc. Físico',
    tipo_control: 'Botón de alternancia (checkbox)',
    tipo_dato: 'Booleano',
    requerido: false,
    Utilidad_Dato_Control: 'Indica si el documento físico también se entrega con el envío. Se usa para informar al transportista que debe recibir o portar el original.',
  }),
  control(4, {
    id: 'uploadAttach',
    label: 'Adjuntar',
    tipo_control: 'Botón',
    tipo_dato: 'Acción / Archivo',
    requerido: false,
    Utilidad_Dato_Control: 'Abre el selector de archivos y agrega el documento al envío. Se habilita cuando el tipo y el número de documento son válidos.',
  }),
  control(4, {
    id: 'uploadDeleteDocument',
    label: 'Borrar documento',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (sin dato)',
    requerido: false,
    Utilidad_Dato_Control: 'Elimina un documento adjunto de la lista antes de crear la solicitud; pide confirmación para evitar pérdidas accidentales.',
  }),
  control(5, {
    id: 'paymentTiming:contra_entrega',
    label: 'Momento del pago · Pago Contra Entrega',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: contra_entrega)',
    requerido: true,
    Utilidad_Dato_Control: 'Define que el receptor paga el flete al recibir el paquete o la carga. Se usa para informar al transportista cuándo recibirá el pago.',
  }),
  control(5, {
    id: 'paymentTiming:pago_recogida',
    label: 'Momento del pago · Pago Recogida',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: pago_recogida)',
    requerido: true,
    Utilidad_Dato_Control: 'Define que el remitente paga el flete al entregar el paquete o la carga al transportista. Se usa para informar al transportista cuándo recibirá el pago.',
  }),
  control(5, {
    id: 'paymentMethod:efectivo',
    label: 'Forma de pago · Efectivo',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: efectivo)',
    requerido: true,
    Utilidad_Dato_Control: 'Indica que el flete se paga en efectivo y en mano al transportista.',
  }),
  control(5, {
    id: 'paymentMethod:transferencia',
    label: 'Forma de pago · Transferencia',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: transferencia)',
    requerido: true,
    Utilidad_Dato_Control: 'Indica que el flete se paga por medios digitales; habilita la selección de la plataforma de transferencia.',
  }),
  control(5, {
    id: 'paymentProvider:nequi',
    label: 'Plataforma de transferencia · NEQUI',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: nequi)',
    requerido: true,
    Utilidad_Dato_Control: 'Define que la transferencia se hará por NEQUI. Se usa para indicar al transportista el medio acordado para recibir el pago; es obligatorio cuando la forma de pago es Transferencia.',
  }),
  control(5, {
    id: 'paymentProvider:daviplata',
    label: 'Plataforma de transferencia · Daviplata',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: daviplata)',
    requerido: true,
    Utilidad_Dato_Control: 'Define que la transferencia se hará por Daviplata. Se usa para indicar al transportista el medio acordado para recibir el pago; es obligatorio cuando la forma de pago es Transferencia.',
  }),
  control(5, {
    id: 'paymentProvider:otros',
    label: 'Plataforma de transferencia · Otros',
    tipo_control: 'Radio button',
    tipo_dato: 'Selección única (valor: otros)',
    requerido: true,
    Utilidad_Dato_Control: 'Define que la transferencia se hará por otra plataforma. Se usa para indicar al transportista que el medio de pago se acordará directamente; es obligatorio cuando la forma de pago es Transferencia.',
  }),
  control(5, {
    id: 'paymentObservation',
    label: 'Observación del pago',
    tipo_control: 'Textarea',
    tipo_dato: 'Texto libre (máx. 1000 caracteres)',
    requerido: false,
    Utilidad_Dato_Control: 'Notas adicionales para coordinar el pago con el transportista. Se guardan en la transición de estado del envío.',
  }),
  control(0, {
    id: 'prevBtn',
    label: 'Anterior',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (sin dato)',
    requerido: false,
    Utilidad_Dato_Control: 'Retrocede al paso anterior del stepper sin perder los datos ingresados.',
  }),
  control(0, {
    id: 'nextBtn',
    label: 'Continuar',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (sin dato)',
    requerido: false,
    Utilidad_Dato_Control: 'Valida los campos obligatorios del paso actual y avanza al siguiente paso del stepper.',
  }),
  control(0, {
    id: 'submitBtn',
    label: 'Crear Solicitud',
    tipo_control: 'Botón',
    tipo_dato: 'Acción (envío de datos)',
    requerido: false,
    Utilidad_Dato_Control: 'Valida todos los pasos y envía la solicitud de envío con los datos, adjuntos y datos de pago registrados.',
  }),
];

export const CONTROL_CATALOG_BY_ID: Map<string, ControlCatalogEntry> = new Map(
  CONTROL_CATALOG.map(entry => [entry.id, entry]),
);

export function getControlCatalogEntry(id: string | null | undefined): ControlCatalogEntry | null {
  if (!id) return null;
  return CONTROL_CATALOG_BY_ID.get(id) ?? null;
}
