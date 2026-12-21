# Modelo de datos de la aplicación

Este documento describe los tipos exportados por [`domain.model.ts`](./domain.model.ts). El modelo se deriva de los campos y flujos que aparecen en las pantallas actuales; no representa todavía un esquema de base de datos ni una API implementada.

## Convenciones

- `?` indica que el campo es opcional.
- `EntityId` admite identificadores de texto o numéricos.
- Las fechas y horas se representan como `string` (se recomienda ISO 8601).
- `Money` representa importes normalizados en pesos colombianos (`COP`). Los campos de formulario monetarios permanecen como texto mientras pueden contener formato de presentación.
- Los tipos `*FormData` representan entradas de pantalla; los modelos de entidad representan datos normalizados.

## Tipos compartidos

| Tipo | Valores o campos |
|---|---|
| `EntityId` | `string \| number` |
| `UserRole` | `remitente`, `transportista`, `receptor`, `administrador` |
| `ShipmentCategory` | `transito`, `pendiente`, `puja`, `entregado`, `alerta` |
| `ShipmentStatus` | `creado`, `asignado`, `en_puja`, `en_transito`, `entregado`, `retrasado`, `cancelado` |
| `CurrencyCode` | `COP` |
| `BidStatus` | `pendiente`, `aceptada`, `rechazada`, `retirada` |
| `AttachmentKind` | `image`, `document`, `video`, `other` |
| `MessageSender` | `UserRole`, `sistema`, `own` |
| `NotificationType` | `package`, `bid`, `blockchain`, `signature`, `system` |
| `QrCodePurpose` | `assignment`, `pickup`, `delivery`, `sharing`, `lookup` |
| `ShipmentCardActionIcon` | `timeline`, `map`, `file`, `star`, `eye`, `info`, `chat`, `phone`, `alert`, `edit`, `qr` |
| `CapturedPhotoType` | `general`, `damage`, `label`, `seal` |

## Usuarios y autenticación

### `Money`

| Campo | Tipo | Descripción |
|---|---|---|
| `amount` | `number` | Importe numérico normalizado. |
| `currency` | `CurrencyCode` | Moneda del importe. |

### `UserSummary`

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | `EntityId` | Identificador del usuario. |
| `fullName` | `string` | Nombre para mostrar. |
| `role` | `UserRole` | Rol del usuario. |
| `email?` | `string` | Correo electrónico. |
| `phone?` | `string` | Teléfono. |
| `avatarUrl?` | `string` | Imagen de perfil. |
| `initials?` | `string` | Iniciales para avatar. |
| `verified?` | `boolean` | Estado de verificación. |
| `rating?` | `number` | Calificación agregada. |
| `completedTrips?` | `number` | Viajes completados. |

### `UserProfile extends UserSummary`

Agrega `address?`, `city?`, `country?`, `shipmentCount?` y `activeMonths?` para los datos de perfil mostrados en la aplicación.

### `ProfileFormData`

Campos del formulario de perfil: `firstName`, `lastName`, `email`, `phone`, `address`, `city` y `country` (todos `string`).

### `LoginFormData`

`email: string`, `password: string`, `remember: boolean`.

### `RegistrationFormData`

`role: UserRole`, `fullName: string`, `email: string`, `phone?: string`, `password: string`, `confirmPassword: string` y `termsAccepted: boolean`.

### `PasswordChangeFormData`

`currentPassword: string`, `newPassword: string` y `confirmPassword: string`.

### `UserSession`

`accessToken: string`, `user: UserProfile`, `expiresAt: string` y `remember: boolean`.

## Solicitud y seguimiento de envíos

### `PackageDimensionsCm`

Dimensiones normalizadas en centímetros: `length`, `width` y `height` (`number`).

### `ShipmentEndpoint`

Representa origen o destino: `address: string`, `contactName?: string` y `contactPhone?: string`.

### `ShipmentRequest`

Solicitud normalizada: `description: string`, `weightKg: number`, `dimensions?: PackageDimensionsCm`, `declaredValue: Money`, `origin: ShipmentEndpoint`, `destination: ShipmentEndpoint` y `deliveryDate?: string`.

### `ShipmentRequestFormData`

Campos tal como los recoge el formulario:

- `description: string`, `weightKg: string` y `declaredValue: string`.
- `dimensions?: { length: string; width: string; height: string }`.
- `originAddress: string`, `originContact?: string`, `originPhone?: string`.
- `destinationAddress: string`, `destinationContact?: string`, `destinationPhone?: string`.
- `deliveryDate?: string`.

### `Shipment`

| Campo | Tipo |
|---|---|
| `id` | `EntityId` |
| `code` | `string` |
| `request` | `ShipmentRequest` |
| `status` | `ShipmentStatus` |
| `category` | `ShipmentCategory` |
| `sender` | `UserSummary` |
| `recipient?`, `carrier?` | `UserSummary` |
| `assignedAt?`, `createdAt`, `updatedAt?` | `string` |
| `progressPercent?` | `number` |
| `price?` | `Money` |
| `bidCount?` | `number` |
| `favorite?` | `boolean` |

### `ShipmentListItemViewModel`

Datos listos para una tarjeta de envío: `id`, `code`, `category`, `route` (tupla `[originCity, destinationCity]`), `statusLabel`, `description`, `progressPercent`, `progressLabel`, `lastActivityLabel`, `transportLabel`, `priceLabel`, `actions: ShipmentCardAction[]`; también `recipientName?`, `recipientInitials?`, `carrierName?` y `carrierInitials?`.

### `ShipmentCardAction`

`label: string`, `icon: ShipmentCardActionIcon` y `primary: boolean`.

### `ShipmentSearchFilters`

`query: string`, `category?: ShipmentCategory | 'all'`, `sort?: 'default' | 'title-asc' | 'title-desc' | 'progress-desc' | 'progress-asc'` y `favoritesOnly?: boolean`.

## Pujas y adjuntos

### `FreightBidFormData`

Campos de la oferta: `freightValue`, `deliveryTime`, `deliveryDate` (`string`), `insurance`, `gpsTracking`, `expressDelivery` (`boolean`) y `message?: string`.

### `FreightBid extends FreightBidFormData`

Agrega `id: EntityId`, `shipmentId: EntityId`, `carrier: UserSummary`, `amount: Money`, `status: BidStatus` y `createdAt: string`.

### `ShipmentAttachment`

`id: EntityId`, `shipmentId?: EntityId`, `messageId?: EntityId`, `fileName: string`, `mimeType: string`, `sizeBytes: number`, `kind: AttachmentKind`, `url?: string` y `uploadedAt: string`.

### `AttachmentFormData`

`files: File[]` y `observations?: string`.

## Chat y notificaciones

### `ChatMessage`

`id: EntityId`, `conversationId: EntityId`, `senderId?: EntityId`, `senderRole: MessageSender`, `senderName: string`, `text: string`, `sentAt: string`, `readAt?: string` y `attachments: ShipmentAttachment[]`.

### `ChatConversation`

`id: EntityId`, `shipmentId: EntityId`, `shipmentCode: string`, `participants: UserSummary[]`, `messages: ChatMessage[]`, `unreadCount: number`, `lastMessageAt?: string` y `searchQuery?: string`.

### `AppNotification`

`id: EntityId`, `type: NotificationType`, `title: string`, `message: string`, `createdAt: string`, `read: boolean` y `shipmentId?: EntityId`.

## Recepción y calificación

### `DeliveryChecklist`

Tres verificaciones obligatorias (`boolean`): `packagingIntact`, `declaredWeightMatches` y `contentsMatchRequest`. El backend conserva `security_seals_intact` como campo opcional por compatibilidad, pero ya no lo valida.

### `DeliveryReceiptFormData`

`shipmentId: EntityId`, `checklist: DeliveryChecklist`, `observations?: string`, `packagePhoto?: File` y `recipientSignatureDataUrl?: string`.

### `DeliveryReceipt`

`id: EntityId`, `shipmentId: EntityId`, `recipientId: EntityId`, `checklist: DeliveryChecklist`, `observations?: string`, `photo?: ShipmentAttachment`, `signatureDataUrl?: string`, `receivedAt: string` y `blockchainTransactionId?: string`.

### `ShipmentRatingFormData`

`shipmentId: EntityId`, `carrierId: EntityId`, `punctuality: number`, `packageCondition: number`, `communication: number` y `comment: string`.

## QR, pagos y blockchain

### `ShipmentQrCode`

`id: EntityId`, `shipmentId?: EntityId`, `purpose: QrCodePurpose`, `payload: string`, `url?: string`, `createdAt: string`, `expiresAt?: string` y `scannedAt?: string`.

### `QrScanHistoryEntry`

`id: EntityId`, `qrCodeId: EntityId`, `shipmentId?: EntityId`, `shipmentCode?: string`, `purpose: QrCodePurpose`, `scannedAt: string`, `scannedBy?: UserSummary`, `location?: string` y `result: 'valid' | 'invalid' | 'expired'`.

### `WalletTransaction`

`id: EntityId`, `type: 'deposit' | 'withdrawal' | 'shipment_payment' | 'refund'`, `amount: Money`, `status: 'pending' | 'confirmed' | 'failed'`, `description: string`, `createdAt: string`, `shipmentId?: EntityId` y `blockchainTransactionId?: string`.

### `WalletAccount`

`id: EntityId`, `ownerId: EntityId`, `address?: string`, `balance: Money` y `transactions: WalletTransaction[]`.

### `TransactionConfirmation`

`id: EntityId`, `shipmentId: EntityId`, `payerId: EntityId`, `payeeId: EntityId`, `amount: Money`, `fee?: Money`, `status: 'pending' | 'confirmed' | 'rejected'`, `authenticationMethod?: 'fingerprint' | 'face' | 'wallet'`, `createdAt: string`, `confirmedAt?: string` y `blockchainTransactionId?: string`.

### `ShipmentTimelineEvent`

`id: EntityId`, `shipmentId: EntityId`, `status: ShipmentStatus`, `title: string`, `description?: string`, `observation?: string`, `location?: string`, `actor?: UserSummary`, `occurredAt: string` y `blockchainTransactionId?: string`.

## Fotografías y paneles

### `ShipmentPhotoFormData`

`shipmentId: EntityId`, `type: CapturedPhotoType`, `file: File`, `observations?: string`, `capturedAt: string` y `location?: string`.

### `DashboardSummary`

Contadores numéricos: `totalShipments`, `shipmentsInTransit`, `shipmentsDelivered`, `shipmentsPending`, `activeBids`, `unreadNotifications` y `unreadMessages`.

### `AdminDashboardSummary extends DashboardSummary`

Agrega `totalUsers`, `activeTransporters` y `totalTransactions` (`number`), además de `latestBlockNumber?: number` y `chartSeries?: Array<{ label: string; value: number }>`.

## Agregado de aplicación

### `ApplicationDataModel`

Contenedor raíz para las colecciones usadas por las pantallas:

- `users: UserProfile[]`
- `session?: UserSession`
- `currentUser?: UserProfile`
- `shipments: Shipment[]`
- `bids: FreightBid[]`
- `conversations: ChatConversation[]`
- `attachments: ShipmentAttachment[]`
- `deliveryReceipts: DeliveryReceipt[]`
- `ratings: ShipmentRatingFormData[]`
- `notifications: AppNotification[]`
- `qrCodes: ShipmentQrCode[]`
- `qrScanHistory: QrScanHistoryEntry[]`
- `wallets: WalletAccount[]`
- `transactions: TransactionConfirmation[]`
- `timelineEvents: ShipmentTimelineEvent[]`

## Relaciones principales

```mermaid
erDiagram
    USER ||--o{ SHIPMENT : envia
    USER ||--o{ SHIPMENT : recibe
    USER ||--o{ FREIGHT_BID : transportista
    SHIPMENT ||--o{ FREIGHT_BID : recibe
    SHIPMENT ||--o{ CHAT_CONVERSATION : tiene
    CHAT_CONVERSATION ||--o{ CHAT_MESSAGE : contiene
    CHAT_MESSAGE ||--o{ ATTACHMENT : adjunta
    SHIPMENT ||--o{ DELIVERY_RECEIPT : confirma
    SHIPMENT ||--o{ RATING : recibe
    SHIPMENT ||--o{ NOTIFICATION : genera
    SHIPMENT ||--o{ QR_CODE : identifica
    QR_CODE ||--o{ QR_SCAN : registra
    USER ||--o{ WALLET : posee
    WALLET ||--o{ WALLET_TRANSACTION : registra
    SHIPMENT ||--o{ TRANSACTION : liquida
    SHIPMENT ||--o{ TIMELINE_EVENT : registra
```

Las relaciones del diagrama describen el dominio esperado a partir de los campos e interacciones de las pantallas. Los identificadores sirven como referencias; el proyecto aún no implementa persistencia ni restricciones de base de datos.
