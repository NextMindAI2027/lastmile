import type {
  ChatDemoConversation,
  ChatFilterValue,
  ChatParticipant,
  ChatStatusOption,
} from '../models/chatDemo.model';

export const CURRENT_USER: ChatParticipant = {
  id: 'remitente',
  name: 'Juan Pérez',
  role: 'remitente',
  initials: 'JP',
};

export const CHAT_STATUS_OPTIONS: ChatStatusOption[] = [
  { value: 'transito', label: 'En Tránsito', emoji: '🚚', color: 'transito' },
  { value: 'pendiente', label: 'Pendiente', emoji: '⏳', color: 'pendiente' },
  { value: 'entregado', label: 'Entregado', emoji: '✅', color: 'entregado' },
  { value: 'puja', label: 'En Puja', emoji: '💰', color: 'puja' },
  { value: 'alerta', label: 'Alerta', emoji: '⚠️', color: 'alerta' },
];

export const CHAT_FILTERS: Array<{ value: ChatFilterValue; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'transito', label: '🚚 Tránsito' },
  { value: 'pendiente', label: '⏳ Pendientes' },
  { value: 'entregado', label: '✅ Entregados' },
  { value: 'puja', label: '💰 Pujas' },
  { value: 'alerta', label: '⚠️ Alertas' },
];

export const CHAT_SIMULATED_RESPONSES = [
  'Recibido, gracias por la información 👍',
  'Perfecto, tomo nota.',
  'Entendido, estaré pendiente.',
  'Ok, cualquier cosa me avisas.',
  '¡Gracias! Seguimos en contacto.',
];

const CONVERSATIONS: ChatDemoConversation[] = [
  {
    id: 1,
    code: '#001',
    title: 'Paquete #001',
    route: ['Bogotá', 'Medellín'],
    emoji: '📦',
    category: 'transito',
    status: 'EN TRÁNSITO',
    participants: [
      { id: 'remitente', name: 'Juan Pérez', role: 'remitente', initials: 'JP' },
      { id: 'transportista', name: 'Transp. Rápidos', role: 'transportista', initials: 'TR' },
      { id: 'receptor', name: 'María Gómez', role: 'receptor', initials: 'MG' },
    ],
    unread: 2,
    lastTime: '14:32',
    lastMessage: 'El paquete va en camino, llegará a las 18:30',
    lastSender: 'Transportista',
    messages: [
      { id: 1, sender: 'sistema', text: '🔗 Conversación creada para el paquete #001', time: '09:30', date: 'Hoy' },
      { id: 2, sender: 'remitente', text: 'Hola, acabo de crear la solicitud de envío. ¿Alguien disponible para recoger hoy?', time: '09:31', date: 'Hoy' },
      { id: 3, sender: 'transportista', text: '¡Hola Juan! Yo puedo recogerlo hoy a las 14:00. Mi oferta es de $38.000 con seguro incluido hasta $3M.', time: '09:45', date: 'Hoy' },
      { id: 4, sender: 'remitente', text: 'Perfecto, acepto tu oferta. Te compartiré el QR #1 para la recogida.', time: '10:02', date: 'Hoy' },
      { id: 5, sender: 'sistema', text: '✅ Puja aceptada — Transportista asignado', time: '10:05', date: 'Hoy' },
      { id: 6, sender: 'transportista', text: 'Listo, escaneé el QR #3 de confirmación. Estaré en tu dirección a las 14:00 en punto.', time: '12:15', date: 'Hoy' },
      { id: 7, sender: 'remitente', text: 'Excelente, te espero. El paquete está en la recepción del edificio.', time: '13:50', date: 'Hoy' },
      {
        id: 8,
        sender: 'transportista',
        text: '📦 Paquete recogido exitosamente. Escaneé el QR #4 para confirmar.',
        time: '14:15',
        date: 'Hoy',
        attachment: { name: 'foto_recogida.jpg', size: '2.4 MB', type: 'image', preview: 'https://picsum.photos/seed/pkg1/400/300' },
      },
      { id: 9, sender: 'sistema', text: '🚚 Paquete en tránsito — Bogotá → Medellín', time: '14:20', date: 'Hoy' },
      { id: 10, sender: 'receptor', text: 'Hola, ¿a qué hora aproximada llegará el paquete?', time: '14:25', date: 'Hoy' },
      { id: 11, sender: 'transportista', text: 'Hola María, el paquete va en camino, llegará a las 18:30 aproximadamente. Te avisaré cuando esté cerca.', time: '14:32', date: 'Hoy' },
    ],
  },
  {
    id: 2,
    code: '#002',
    title: 'Paquete #002',
    route: ['Cali', 'Barranquilla'],
    emoji: '📦',
    category: 'pendiente',
    status: 'ASIGNADO',
    participants: [
      { id: 'remitente', name: 'Juan Pérez', role: 'remitente', initials: 'JP' },
      { id: 'transportista', name: 'Logística Express', role: 'transportista', initials: 'LE' },
      { id: 'receptor', name: 'Diego López', role: 'receptor', initials: 'DL' },
    ],
    unread: 0,
    lastTime: '12:10',
    lastMessage: 'Confirmo recogida para mañana a las 10:00',
    lastSender: 'Tú',
    messages: [
      { id: 1, sender: 'sistema', text: '🔗 Conversación creada para el paquete #002', time: '11:30', date: 'Hoy' },
      { id: 2, sender: 'transportista', text: 'Hola, acepto el envío. Puedo recoger mañana a las 10:00 AM.', time: '11:45', date: 'Hoy' },
      { id: 3, sender: 'remitente', text: 'Perfecto, confirmo recogida para mañana a las 10:00', time: '12:10', date: 'Hoy' },
    ],
  },
  {
    id: 3,
    code: '#003',
    title: 'Paquete #003',
    route: ['Medellín', 'Cartagena'],
    emoji: '✅',
    category: 'entregado',
    status: 'ENTREGADO',
    participants: [
      { id: 'remitente', name: 'Juan Pérez', role: 'remitente', initials: 'JP' },
      { id: 'transportista', name: 'Envíos del Norte', role: 'transportista', initials: 'EN' },
      { id: 'receptor', name: 'Sofía Martínez', role: 'receptor', initials: 'SM' },
    ],
    unread: 0,
    lastTime: 'Ayer',
    lastMessage: '¡Entrega completada! Gracias a todos',
    lastSender: 'Sistema',
    messages: [
      { id: 1, sender: 'sistema', text: '✅ Paquete #003 entregado exitosamente', time: '18:25', date: 'Ayer' },
      { id: 2, sender: 'receptor', text: '¡Recibido todo en perfecto estado! Gracias por el excelente servicio 🎉', time: '18:30', date: 'Ayer' },
      { id: 3, sender: 'remitente', text: '¡Excelente! Muchas gracias a ambos por la gestión.', time: '18:45', date: 'Ayer' },
    ],
  },
  {
    id: 4,
    code: '#004',
    title: 'Paquete #004',
    route: ['Bogotá', 'Bucaramanga'],
    emoji: '💰',
    category: 'puja',
    status: 'EN PUJA',
    participants: [
      { id: 'remitente', name: 'Juan Pérez', role: 'remitente', initials: 'JP' },
      { id: 'transportista', name: 'Transp. Rápidos', role: 'transportista', initials: 'TR' },
      { id: 'transportista2', name: 'Logística Express', role: 'transportista', initials: 'LE' },
    ],
    unread: 3,
    lastTime: '13:45',
    lastMessage: 'Nueva puja: $35.000 — Transp. Rápidos',
    lastSender: 'Sistema',
    messages: [
      { id: 1, sender: 'sistema', text: '💰 Paquete #004 publicado — esperando pujas', time: '13:00', date: 'Hoy' },
      { id: 2, sender: 'transportista', text: 'Ofrezco $40.000 con entrega en 8 horas', time: '13:15', date: 'Hoy' },
      { id: 3, sender: 'transportista2', text: 'Yo ofrezco $38.000 con seguro incluido', time: '13:30', date: 'Hoy' },
      { id: 4, sender: 'sistema', text: '💰 Nueva puja: $35.000 — Transp. Rápidos', time: '13:45', date: 'Hoy' },
    ],
  },
  {
    id: 5,
    code: '#005',
    title: 'Paquete #005',
    route: ['Bogotá', 'Medellín'],
    emoji: '📦',
    category: 'transito',
    status: 'EN TRÁNSITO',
    participants: [
      { id: 'remitente', name: 'Juan Pérez', role: 'remitente', initials: 'JP' },
      { id: 'transportista', name: 'Transp. Rápidos', role: 'transportista', initials: 'TR' },
    ],
    unread: 1,
    lastTime: '11:20',
    lastMessage: 'Actualización: Km 120 vía Medellín',
    lastSender: 'Transportista',
    messages: [
      { id: 1, sender: 'transportista', text: '📍 Actualización: Km 120 vía Medellín. Todo en orden.', time: '11:20', date: 'Hoy' },
    ],
  },
  {
    id: 6,
    code: '#006',
    title: 'Paquete #006',
    route: ['Cartagena', 'Bogotá'],
    emoji: '⚠️',
    category: 'alerta',
    status: 'RETARDADO',
    participants: [
      { id: 'remitente', name: 'Juan Pérez', role: 'remitente', initials: 'JP' },
      { id: 'transportista', name: 'Logística Express', role: 'transportista', initials: 'LE' },
    ],
    unread: 0,
    lastTime: '09:15',
    lastMessage: 'Retraso de 3h por condiciones viales',
    lastSender: 'Transportista',
    messages: [
      { id: 1, sender: 'sistema', text: '⚠️ ALERTA: Paquete #006 con retraso', time: '08:00', date: 'Hoy' },
      { id: 2, sender: 'transportista', text: 'Retraso de 3h por condiciones viales', time: '09:15', date: 'Hoy' },
    ],
  },
];

/** Copia profunda para que cada montaje parta del estado inicial del prototipo. */
export function createDemoConversations(): ChatDemoConversation[] {
  return CONVERSATIONS.map(conversation => ({
    ...conversation,
    route: [...conversation.route] as [string, string],
    participants: conversation.participants.map(participant => ({ ...participant })),
    messages: conversation.messages.map(message => ({
      ...message,
      attachment: message.attachment ? { ...message.attachment } : undefined,
    })),
  }));
}
