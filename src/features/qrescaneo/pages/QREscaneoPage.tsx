import { useEffect, useRef, useState } from 'react';
import {
  acceptReturn,
  acceptRouteReturn,
  completeGroupPickup,
  completePickup,
  getSession,
  receiveReturn,
  receiveRouteReturn,
} from '../../../services/auth';
import { decodeQrFromFile, decodeQrFromVideo, stopMediaStream } from '../../../shared/qr/client';
import {
  formatClockTime,
  formatPickupLocation,
  parseDeliveryPayload,
  parseGroupDeliveryPayload,
  parseGroupPickupPayload,
  parseGroupReturnDeliveryPayload,
  parseGroupReturnPayload,
  parsePickupPayload,
  parseReturnDeliveryPayload,
  parseReturnPayload,
} from '../../../shared/qr/payload';
import type {
  DeliveryQrPayload,
  GroupDeliveryQrPayload,
  GroupPickupQrPayload,
  PickupLocation,
  PickupQrPayload,
} from '../../../shared/qr/payload';
import QrToast, { useQrToast } from '../../../shared/qr/QrToast';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import './qr-escaneo.css';

export type ScannedDeliveryPayload = DeliveryQrPayload;
export type ScannedGroupDeliveryPayload = GroupDeliveryQrPayload;

type ScannedPickupPayload = PickupQrPayload & { carrierId: string };

type ShipmentContext = {
  shipmentId?: string;
  code?: string;
  mode?: 'pickup' | 'delivery' | 'return' | 'return-delivery';
};

type Props = {
  embedded?: boolean;
  autoStart?: boolean;
  shipment?: ShipmentContext;
  mode?: 'pickup' | 'delivery' | 'return' | 'return-delivery';
  onConfirmPickup?: (payload: ScannedPickupPayload | GroupPickupQrPayload) => Promise<unknown>;
  onDeliveryScanned?: (payload: ScannedDeliveryPayload | ScannedGroupDeliveryPayload) => void;
};

type ScanHistoryEntry = {
  code: string;
  time: string;
  location: PickupLocation | null;
};

type FlashState = {
  available: boolean;
  on: boolean;
  disabled: boolean;
  label: string;
};

// El historial real de la sesión sobrevive al montaje y desmontaje del panel.
const sessionScans: ScanHistoryEntry[] = [];

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Permiso de cámara denegado. Actívalo en el navegador y vuelve a intentar.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No se encontró una cámara en este dispositivo.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'La cámara está siendo usada por otra aplicación.';
  }
  return 'No se pudo acceder a la cámara.';
}

const pad = (value: number) => String(value).padStart(2, '0');

export default function QREscaneoPage({
  embedded = false,
  autoStart = true,
  shipment,
  mode = 'pickup',
  onConfirmPickup,
  onDeliveryScanned,
}: Props) {
  const { toast, showToast } = useQrToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const decodeFileRef = useRef<((file: File) => Promise<void>) | null>(null);
  const flashHandlerRef = useRef<(() => Promise<void>) | null>(null);
  const callbacksRef = useRef({ onConfirmPickup, onDeliveryScanned });
  callbacksRef.current = { onConfirmPickup, onDeliveryScanned };
  const contextRef = useRef({ embedded, mode, shipment, autoStart });
  contextRef.current = { embedded, mode, shipment, autoStart };

  const [scanSeconds, setScanSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [status, setStatus] = useState('🔍 Buscando código QR');
  const [cameraBadge, setCameraBadge] = useState('CÁMARA ACTIVA');
  const [cameraOk, setCameraOk] = useState(true);
  const [cameraStarted, setCameraStarted] = useState(false);
  const [videoVisible, setVideoVisible] = useState(false);
  const [flash, setFlash] = useState<FlashState>({
    available: false,
    on: false,
    disabled: false,
    label: 'Activar Flash',
  });
  const [history, setHistory] = useState<ScanHistoryEntry[]>(() => [...sessionScans]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const timer = window.setInterval(() => setScanSeconds(current => current + 1), 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning]);

  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('qr-escaneo-standalone');
    return () => document.body.classList.remove('qr-escaneo-standalone');
  }, [embedded]);

  useEffect(() => {
    const {
      embedded: isEmbedded,
      mode: requestedMode,
      shipment: shipmentContext,
      autoStart: shouldAutoStart,
    } = contextRef.current;
    const scanMode = requestedMode === 'delivery'
      ? 'delivery'
      : requestedMode === 'return'
        ? 'return'
        : requestedMode === 'return-delivery'
          ? 'return-delivery'
          : 'pickup';
    const expectedShipmentId = shipmentContext?.shipmentId;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    let disposed = false;
    let stream: MediaStream | null = null;
    let torchTrack: MediaStreamTrack | null = null;
    let torchAvailable = false;
    let torchOn = false;
    let processing = false;
    let completed = false;
    let frameTimer: number | undefined;
    let tipTimer: number | undefined;
    let resumeTimer: number | undefined;
    let navigationTimer: number | undefined;

    setScanSeconds(0);
    setTimerRunning(true);
    setStatus('🔍 Buscando código QR');
    setCameraBadge('CÁMARA ACTIVA');
    setCameraOk(true);
    setCameraStarted(false);
    setVideoVisible(false);
    setFlash({ available: false, on: false, disabled: false, label: 'Activar Flash' });

    const updateCameraBadge = (text: string, ok: boolean) => {
      setCameraBadge(text);
      setCameraOk(ok);
    };

    const stopCamera = () => {
      window.clearTimeout(frameTimer);
      stopMediaStream(stream);
      stream = null;
      torchTrack = null;
      if (video) {
        try {
          video.pause();
        } catch {
          // El navegador pudo haber detenido la reproducción.
        }
        video.hidden = true;
        video.srcObject = null;
      }
      setVideoVisible(false);
    };

    const scheduleFrame = (delay = 200) => {
      if (disposed || completed) return;
      window.clearTimeout(frameTimer);
      frameTimer = window.setTimeout(scanFrame, delay);
    };

    const resumeScanning = (delay: number) => {
      if (disposed || completed) return;
      setStatus('🔍 Buscando código QR');
      resumeTimer = window.setTimeout(() => {
        if (disposed || completed) return;
        processing = false;
        scheduleFrame(0);
      }, delay);
    };

    const addHistoryEntry = (code: string, location: PickupLocation | null = null) => {
      const entry = { code, time: formatClockTime(), location };
      sessionScans.unshift(entry);
      if (sessionScans.length > 20) sessionScans.length = 20;
      setHistory([...sessionScans]);
    };

    const finishPickupNavigation = () => {
      navigationTimer = window.setTimeout(() => {
        if (disposed) return;
        window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
        window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
        window.dispatchEvent(new CustomEvent('refresh-receptor-shipments', { bubbles: true }));
        if (isEmbedded) window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
        else window.history.back();
      }, 1400);
    };

    const confirmPickup = async (payload: ScannedPickupPayload | GroupPickupQrPayload) => {
      const callback = callbacksRef.current.onConfirmPickup;
      if (callback) {
        await callback(payload);
        return;
      }

      const session = getSession();
      if (!session) throw new Error('Sesión no disponible');
      if (session.user.role !== 'transportista') {
        throw new Error('Solo el perfil transportador puede confirmar la recogida leyendo el QR.');
      }

      if ('shipmentIds' in payload) {
        await completeGroupPickup(
          session,
          payload.shipmentIds,
          payload.carrierId,
          payload.groupCode,
          payload.routeId,
          payload.recipientId,
          payload.token || '',
        );
        return;
      }
      await completePickup(session, payload.shipmentId, payload.code, payload.carrierId, payload.token || '');
    };

    const handleDetected = async (raw: string) => {
      if (disposed || completed || processing) return;
      processing = true;
      window.clearTimeout(frameTimer);

      if (scanMode === 'delivery') {
        const groupDelivery = parseGroupDeliveryPayload(raw);
        if (groupDelivery) {
          completed = true;
          setTimerRunning(false);
          updateCameraBadge('CÓDIGO DETECTADO', true);
          setStatus(`✅ QR grupal de entrega verificado — ${groupDelivery.shipmentIds.length} paquete(s)`);
          addHistoryEntry(groupDelivery.code);
          stopCamera();

          const callback = callbacksRef.current.onDeliveryScanned;
          if (!callback) {
            showToast(`QR de entrega grupal verificado (${groupDelivery.shipmentIds.length} paquetes)`, 'success');
            return;
          }
          try {
            await callback(groupDelivery);
          } catch (error) {
            completed = false;
            setStatus('⚠️ No se pudo abrir la confirmación de entrega grupal');
            showToast(errorMessage(error, 'No se pudo abrir la confirmación de entrega'), 'error');
          }
          return;
        }

        const delivery = parseDeliveryPayload(raw);
        if (!delivery) {
          setStatus('⚠️ El código escaneado no es un QR de entrega EC1_ENTREGA');
          showToast('Este código no es un QR de entrega válido. Pide al transportador el QR de entrega.', 'error');
          resumeScanning(2200);
          return;
        }

        if (expectedShipmentId && delivery.shipmentId !== expectedShipmentId) {
          setStatus(`⚠️ El QR pertenece a #${delivery.code}`);
          showToast(`Este QR corresponde al envío #${delivery.code}, no al envío seleccionado`, 'error');
          resumeScanning(2600);
          return;
        }

        completed = true;
        setTimerRunning(false);
        updateCameraBadge('CÓDIGO DETECTADO', true);
        setStatus('✅ QR de entrega verificado — abriendo confirmación…');
        addHistoryEntry(delivery.code);
        stopCamera();

        const callback = callbacksRef.current.onDeliveryScanned;
        if (!callback) {
          showToast(`QR de entrega #${delivery.code} verificado`, 'success');
          return;
        }
        try {
          await callback(delivery);
        } catch (error) {
          completed = false;
          setStatus('⚠️ No se pudo abrir la confirmación de entrega');
          showToast(errorMessage(error, 'No se pudo abrir la confirmación de entrega'), 'error');
        }
        return;
      }

      if (scanMode === 'return') {
        const groupReturn = parseGroupReturnPayload(raw);
        if (groupReturn) {
          if (!groupReturn.token) {
            setStatus('⚠️ El QR grupal no incluye un token de seguridad');
            showToast('El QR de devolución no es válido; genera uno nuevo', 'error');
            resumeScanning(2200);
            return;
          }
          if (expectedShipmentId && !groupReturn.shipmentIds.includes(expectedShipmentId)) {
            setStatus(`⚠️ El QR grupal no incluye el paquete seleccionado`);
            showToast('Este QR de devolución corresponde a otra parada', 'error');
            resumeScanning(2600);
            return;
          }
          completed = true;
          setTimerRunning(false);
          updateCameraBadge('CÓDIGO DETECTADO', true);
          setStatus(`✅ QR de devolución grupal verificado — ${groupReturn.shipmentIds.length} paquete(s)`);
          addHistoryEntry(groupReturn.routeCode || groupReturn.recipientName, groupReturn.location);
          stopCamera();
          try {
            const session = getSession();
            if (!session) throw new Error('Sesión no disponible');
            if (session.user.role !== 'transportista') {
              throw new Error('Solo el perfil transportador puede aceptar la devolución.');
            }
            await acceptRouteReturn(
              session,
              groupReturn.routeId,
              groupReturn.recipientId,
              groupReturn.shipmentIds,
              groupReturn.token || '',
            );
            setStatus('✅ Devolución grupal aceptada — la parada está en devolución en tránsito');
            showToast('¡Devolución grupal aceptada!', 'success');
            finishPickupNavigation();
          } catch (error) {
            completed = false;
            setStatus('⚠️ No se pudo aceptar la devolución grupal');
            showToast(errorMessage(error, 'No se pudo aceptar la devolución'), 'error');
            resumeScanning(3000);
          }
          return;
        }

        const returnPayload = parseReturnPayload(raw);
        if (!returnPayload) {
          setStatus('⚠️ El código escaneado no es un QR de devolución EC1_DEVOLUCION');
          showToast('Este código no es un QR de devolución válido. Pide al receptor el QR de devolución.', 'error');
          resumeScanning(2200);
          return;
        }

        if (!returnPayload.token) {
          setStatus('⚠️ El QR de devolución no incluye un token de seguridad');
          showToast('El QR de devolución no es válido; genera uno nuevo', 'error');
          resumeScanning(2200);
          return;
        }
        if (expectedShipmentId && returnPayload.shipmentId !== expectedShipmentId) {
          setStatus(`⚠️ El QR pertenece a #${returnPayload.code}`);
          showToast(`Este QR corresponde al envío #${returnPayload.code}, no al envío seleccionado`, 'error');
          resumeScanning(2600);
          return;
        }

        completed = true;
        setTimerRunning(false);
        updateCameraBadge('CÓDIGO DETECTADO', true);
        const returnLocationText = formatPickupLocation(returnPayload.location);
        setStatus(
          returnLocationText
            ? `✅ QR de devolución verificado · Ubicación ${returnLocationText} — aceptando devolución…`
            : '✅ QR de devolución verificado — aceptando devolución…',
        );
        addHistoryEntry(returnPayload.code, returnPayload.location);
        stopCamera();

        try {
          const session = getSession();
          if (!session) throw new Error('Sesión no disponible');
          if (session.user.role !== 'transportista') {
            throw new Error('Solo el perfil transportador puede aceptar la devolución.');
          }
          await acceptReturn(session, returnPayload.shipmentId, returnPayload.token || '');
          setStatus('✅ Devolución aceptada — el envío está en devolución en tránsito');
          showToast('¡Devolución aceptada! El envío está en devolución en tránsito.', 'success');
          finishPickupNavigation();
        } catch (error) {
          completed = false;
          setStatus('⚠️ No se pudo aceptar la devolución');
          showToast(errorMessage(error, 'No se pudo aceptar la devolución'), 'error');
          resumeScanning(3000);
        }
        return;
      }

      if (scanMode === 'return-delivery') {
        const groupReturnDelivery = parseGroupReturnDeliveryPayload(raw);
        if (groupReturnDelivery) {
          if (!groupReturnDelivery.token) {
            setStatus('⚠️ El QR grupal no incluye un token de seguridad');
            showToast('El QR de entrega de devolución no es válido; genera uno nuevo', 'error');
            resumeScanning(2200);
            return;
          }
          if (
            expectedShipmentId &&
            !groupReturnDelivery.shipmentIds.includes(expectedShipmentId)
          ) {
            setStatus('⚠️ El QR grupal no incluye el paquete seleccionado');
            showToast('Este QR de entrega de devolución corresponde a otra parada', 'error');
            resumeScanning(2600);
            return;
          }
          completed = true;
          setTimerRunning(false);
          updateCameraBadge('CÓDIGO DETECTADO', true);
          setStatus(
            `✅ QR de entrega de devolución grupal verificado — ${groupReturnDelivery.shipmentIds.length} paquete(s)`,
          );
          addHistoryEntry(
            groupReturnDelivery.routeCode || groupReturnDelivery.recipientName,
            groupReturnDelivery.location,
          );
          stopCamera();
          try {
            const session = getSession();
            if (!session) throw new Error('Sesión no disponible');
            if (session.user.role !== 'remitente' && !session.user.is_admin) {
              throw new Error('Solo el remitente puede recibir la devolución.');
            }
            await receiveRouteReturn(
              session,
              groupReturnDelivery.routeId,
              groupReturnDelivery.recipientId,
              groupReturnDelivery.shipmentIds,
              groupReturnDelivery.token || '',
            );
            setStatus('✅ Devolución grupal recibida correctamente');
            showToast('¡Devolución grupal recibida!', 'success');
            finishPickupNavigation();
          } catch (error) {
            completed = false;
            setStatus('⚠️ No se pudo recibir la devolución grupal');
            showToast(errorMessage(error, 'No se pudo recibir la devolución'), 'error');
            resumeScanning(3000);
          }
          return;
        }

        const deliveryPayload = parseReturnDeliveryPayload(raw);
        if (!deliveryPayload) {
          setStatus('⚠️ El código escaneado no es un QR de entrega de devolución EC1_DEVOLUCION_ENTREGA');
          showToast('Este código no es un QR de entrega de devolución válido. Pide al transportador el QR de entrega.', 'error');
          resumeScanning(2200);
          return;
        }

        if (!deliveryPayload.token) {
          setStatus('⚠️ El QR de entrega de devolución no incluye un token de seguridad');
          showToast('El QR de entrega de devolución no es válido; genera uno nuevo', 'error');
          resumeScanning(2200);
          return;
        }
        if (expectedShipmentId && deliveryPayload.shipmentId !== expectedShipmentId) {
          setStatus(`⚠️ El QR pertenece a #${deliveryPayload.code}`);
          showToast(`Este QR corresponde al envío #${deliveryPayload.code}, no al envío seleccionado`, 'error');
          resumeScanning(2600);
          return;
        }

        completed = true;
        setTimerRunning(false);
        updateCameraBadge('CÓDIGO DETECTADO', true);
        const deliveryLocationText = formatPickupLocation(deliveryPayload.location);
        setStatus(
          deliveryLocationText
            ? `✅ QR de entrega de devolución verificado · Ubicación ${deliveryLocationText} — recibiendo devolución…`
            : '✅ QR de entrega de devolución verificado — recibiendo devolución…',
        );
        addHistoryEntry(deliveryPayload.code, deliveryPayload.location);
        stopCamera();

        try {
          const session = getSession();
          if (!session) throw new Error('Sesión no disponible');
          if (session.user.role !== 'remitente' && !session.user.is_admin) {
            throw new Error('Solo el remitente puede recibir la devolución.');
          }
          await receiveReturn(session, deliveryPayload.shipmentId, deliveryPayload.token || '');
          setStatus('✅ Devolución recibida correctamente');
          showToast('¡Devolución recibida! El envío está en devolución recibida.', 'success');
          finishPickupNavigation();
        } catch (error) {
          completed = false;
          setStatus('⚠️ No se pudo recibir la devolución');
          showToast(errorMessage(error, 'No se pudo recibir la devolución'), 'error');
          resumeScanning(3000);
        }
        return;
      }

      const groupPayload = parseGroupPickupPayload(raw);
      if (groupPayload) {
        if (!groupPayload.token) {
          setStatus('⚠️ El QR grupal no incluye un token de seguridad');
          showToast('El QR de recogida no es válido; genera uno nuevo', 'error');
          resumeScanning(2200);
          return;
        }
        if (expectedShipmentId && !groupPayload.shipmentIds.includes(expectedShipmentId)) {
          setStatus('⚠️ El QR grupal no incluye el paquete seleccionado');
          showToast(
            `Este QR pertenece a la parada ${groupPayload.groupCode} y no incluye el paquete seleccionado`,
            'error',
          );
          resumeScanning(2600);
          return;
        }

        completed = true;
        setTimerRunning(false);
        updateCameraBadge('CÓDIGO DETECTADO', true);
        const groupLocationText = formatPickupLocation(groupPayload.location);
        const groupCount = groupPayload.shipmentIds.length;
        setStatus(
          groupLocationText
            ? `✅ QR grupal verificado · ${groupCount} paquete(s) · Ubicación ${groupLocationText}`
            : `✅ QR grupal verificado · ${groupCount} paquete(s)`,
        );
        addHistoryEntry(groupPayload.groupCode, groupPayload.location);
        setStatus(`✅ QR grupal verificado · ${groupCount} paquete(s) — confirmando recogida…`);

        try {
          await confirmPickup(groupPayload);
          playLienzoSound();
          setStatus(`✅ ¡Recogida grupal confirmada! ${groupCount} paquete(s) en tránsito`);
          showToast(`¡Recogida grupal confirmada para ${groupCount} paquete(s)!`, 'success');
          stopCamera();
          finishPickupNavigation();
        } catch (error) {
          completed = false;
          setStatus('⚠️ No se pudo confirmar la recogida grupal');
          showToast(errorMessage(error, 'No se pudo confirmar la recogida grupal'), 'error');
          resumeScanning(3000);
        }
        return;
      }

      const payload = parsePickupPayload(raw);
      if (!payload) {
        setStatus('⚠️ El código escaneado no es un QR de recogida EC1');
        showToast('El código escaneado no es un QR de recogida válido', 'error');
        resumeScanning(2200);
        return;
      }
      if (!payload.carrierId || !payload.token) {
        setStatus('⚠️ El QR de recogida no incluye un token o transportador válido');
        showToast('El código QR de recogida no es válido; genera uno nuevo', 'error');
        resumeScanning(2200);
        return;
      }

      if (expectedShipmentId && payload.shipmentId !== expectedShipmentId) {
        setStatus(`⚠️ El QR pertenece a #${payload.code}`);
        showToast(`Este QR pertenece al envío #${payload.code}, no al envío seleccionado`, 'error');
        resumeScanning(2600);
        return;
      }

      const pickupPayload: ScannedPickupPayload = { ...payload, carrierId: payload.carrierId };
      completed = true;
      setTimerRunning(false);
      updateCameraBadge('CÓDIGO DETECTADO', true);
      const pickupLocationText = formatPickupLocation(payload.location);
      setStatus(
        pickupLocationText
          ? `✅ Código verificado · Ubicación ${pickupLocationText}`
          : '✅ Código verificado',
      );
      addHistoryEntry(payload.code, payload.location);
      setStatus(
        pickupLocationText
          ? `✅ Código verificado · Ubicación ${pickupLocationText} — confirmando recogida…`
          : '✅ Código verificado — confirmando recogida…',
      );
      try {
        await confirmPickup(pickupPayload);
        playLienzoSound();
        setStatus('✅ ¡Recogida confirmada! El envío está en tránsito');
        showToast('¡Recogida confirmada! El envío está en tránsito.', 'success');
        stopCamera();
        finishPickupNavigation();
      } catch (error) {
        completed = false;
        setStatus('⚠️ No se pudo confirmar la recogida');
        showToast(errorMessage(error, 'No se pudo confirmar la recogida'), 'error');
        resumeScanning(3000);
      }
    };

    const scanFrame = () => {
      if (disposed || completed || processing) return;
      if (!video || !canvas) {
        scheduleFrame();
        return;
      }
      const found = decodeQrFromVideo(video, canvas);
      if (found) {
        void handleDetected(found);
        return;
      }
      scheduleFrame();
    };

    const setupTorch = () => {
      const capabilities = (torchTrack?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
        torch?: boolean;
      };
      torchAvailable = Boolean(capabilities.torch);
      setFlash({
        available: torchAvailable,
        on: false,
        disabled: !torchAvailable,
        label: torchAvailable ? 'Activar Flash' : 'Flash no disponible',
      });
    };

    const startCamera = async () => {
      if (!video || !canvas) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        updateCameraBadge('SIN CÁMARA', false);
        setStatus('📷 La cámara requiere HTTPS en este dispositivo');
        showToast('La cámara requiere HTTPS. Usa "Subir imagen" para leer el QR desde una foto.', 'warning');
        return;
      }

      setStatus('🖥️ Iniciando cámara…');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (error) {
        const message = cameraErrorMessage(error);
        updateCameraBadge('SIN CÁMARA', false);
        setStatus(`📷 ${message}`);
        showToast(`${message} Puedes usar "Subir imagen".`, 'error');
        return;
      }

      if (disposed) {
        stopCamera();
        return;
      }

      video.srcObject = stream;
      video.hidden = false;
      setCameraStarted(true);
      setVideoVisible(true);
      try {
        await video.play();
      } catch {
        // Algunos navegadores requieren un toque extra; el stream sigue activo.
      }

      torchTrack = stream.getVideoTracks()[0] ?? null;
      setupTorch();
      updateCameraBadge('CÁMARA ACTIVA', true);
      setStatus('🔍 Buscando código QR');
      scheduleFrame();
    };

    flashHandlerRef.current = async () => {
      if (!torchAvailable || !torchTrack || completed || disposed) return;
      torchOn = !torchOn;
      try {
        await torchTrack.applyConstraints({
          advanced: [{ torch: torchOn }],
        } as unknown as MediaTrackConstraints);
        setFlash({
          available: true,
          on: torchOn,
          disabled: false,
          label: torchOn ? 'Desactivar Flash' : 'Activar Flash',
        });
      } catch {
        torchOn = false;
        setFlash({
          available: false,
          on: false,
          disabled: true,
          label: 'Flash no disponible',
        });
        showToast('El flash no está disponible en este dispositivo', 'error');
      }
    };

    decodeFileRef.current = async (file: File) => {
      window.clearTimeout(frameTimer);
      try {
        const found = await decodeQrFromFile(file);
        if (found) {
          setStatus('📷 Código detectado en la imagen');
          await handleDetected(found);
          return;
        }
        showToast('No se encontró un código QR en la imagen', 'error');
        scheduleFrame(0);
      } catch {
        showToast('No se pudo leer la imagen', 'error');
        scheduleFrame(0);
      }
    };

    if (shouldAutoStart) {
      tipTimer = window.setTimeout(() => {
        if (!disposed) showToast('💡 Consejo: Asegúrate de tener buena iluminación', 'warning');
      }, 5000);

      void startCamera();
    } else {
      setTimerRunning(false);
      setStatus('👁️ Vista previa del escáner QR');
      setCameraBadge('VISTA PREVIA');
    }

    return () => {
      disposed = true;
      window.clearTimeout(tipTimer);
      window.clearTimeout(resumeTimer);
      window.clearTimeout(navigationTimer);
      stopCamera();
      decodeFileRef.current = null;
      flashHandlerRef.current = null;
    };
  }, [embedded, mode, shipment?.shipmentId, autoStart, showToast]);

  const handleClearHistory = () => {
    if (!window.confirm('¿Deseas limpiar el historial de escaneos?')) return;
    sessionScans.length = 0;
    setHistory([]);
    showToast('Historial limpiado', 'success');
  };

  const handleHistoryClick = (entry: ScanHistoryEntry) => {
    showToast(`Detalles de Paquete #${entry.code} — Recogida`, 'info');
  };

  const handleBack = () => {
    if (embedded) window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
    else window.history.back();
  };

  return (
    <div className={`legacy-page qr-escaneo-page${embedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <QrToast toast={toast} />

      <header className="header">
        <div className="header-content">
          <button className="back-btn" type="button" onClick={handleBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">ESCANEAR CÓDIGO QR</h1>
          <span className="live-badge">
            <span className="live-dot" />
            LIVE
          </span>
        </div>
      </header>

      <main className="main-container">
        <div className="glass-card camera-card">
          <div className="camera-viewport">
            <video
              id="scanVideo"
              ref={videoRef}
              className="scan-video"
              playsInline
              muted
              autoPlay
              hidden={!videoVisible}
            />
            <canvas id="scanCanvas" ref={canvasRef} hidden />

            <div className="camera-overlay-top">
              <div className="camera-status" style={{ opacity: cameraOk ? 1 : 0.55 }}>
                <span className="rec-dot" />
                <span id="cameraStatus">{cameraBadge}</span>
              </div>
              <div className="camera-counter">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span id="scanTimer">{`${pad(Math.floor(scanSeconds / 60))}:${pad(scanSeconds % 60)}`}</span>
              </div>
            </div>

            <div className="scan-frame">
              <div className="scan-corner tl" />
              <div className="scan-corner tr" />
              <div className="scan-corner bl" />
              <div className="scan-corner br" />
              <div className="scan-line" />

              <div className="qr-preview" style={cameraStarted ? { display: 'none' } : undefined}>
                <svg viewBox="0 0 29 29" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <rect width="29" height="29" fill="white" />
                  <rect x="0" y="0" width="7" height="7" fill="#0a0e27" />
                  <rect x="1" y="1" width="5" height="5" fill="white" />
                  <rect x="2" y="2" width="3" height="3" fill="#0a0e27" />
                  <rect x="22" y="0" width="7" height="7" fill="#0a0e27" />
                  <rect x="23" y="1" width="5" height="5" fill="white" />
                  <rect x="24" y="2" width="3" height="3" fill="#0a0e27" />
                  <rect x="0" y="22" width="7" height="7" fill="#0a0e27" />
                  <rect x="1" y="23" width="5" height="5" fill="white" />
                  <rect x="2" y="24" width="3" height="3" fill="#0a0e27" />
                  <rect x="9" y="2" width="1" height="1" fill="#0a0e27" />
                  <rect x="11" y="3" width="1" height="1" fill="#0a0e27" />
                  <rect x="13" y="2" width="1" height="1" fill="#0a0e27" />
                  <rect x="15" y="4" width="1" height="1" fill="#0a0e27" />
                  <rect x="17" y="2" width="1" height="1" fill="#0a0e27" />
                  <rect x="19" y="3" width="1" height="1" fill="#0a0e27" />
                  <rect x="9" y="9" width="1" height="1" fill="#0a0e27" />
                  <rect x="11" y="10" width="1" height="1" fill="#0a0e27" />
                  <rect x="13" y="11" width="1" height="1" fill="#0a0e27" />
                  <rect x="15" y="12" width="1" height="1" fill="#0a0e27" />
                  <rect x="17" y="13" width="1" height="1" fill="#0a0e27" />
                  <rect x="19" y="14" width="1" height="1" fill="#0a0e27" />
                  <rect x="9" y="15" width="1" height="1" fill="#0a0e27" />
                  <rect x="11" y="17" width="1" height="1" fill="#0a0e27" />
                  <rect x="13" y="19" width="1" height="1" fill="#0a0e27" />
                  <rect x="15" y="21" width="1" height="1" fill="#0a0e27" />
                  <rect x="17" y="23" width="1" height="1" fill="#0a0e27" />
                  <rect x="19" y="25" width="1" height="1" fill="#0a0e27" />
                  <rect x="21" y="9" width="1" height="1" fill="#0a0e27" />
                  <rect x="23" y="11" width="1" height="1" fill="#0a0e27" />
                  <rect x="25" y="13" width="1" height="1" fill="#0a0e27" />
                  <rect x="21" y="15" width="1" height="1" fill="#0a0e27" />
                  <rect x="23" y="17" width="1" height="1" fill="#0a0e27" />
                  <rect x="25" y="19" width="1" height="1" fill="#0a0e27" />
                  <rect x="21" y="21" width="1" height="1" fill="#0a0e27" />
                  <rect x="23" y="23" width="1" height="1" fill="#0a0e27" />
                  <rect x="25" y="25" width="1" height="1" fill="#0a0e27" />
                </svg>
              </div>
            </div>

            <div className="camera-hint">
              <div className="hint-text">
                <span className="hint-icon">👆</span>
                <span>Apunte al código QR para escanear</span>
              </div>
            </div>
          </div>

          <div className="camera-info">
            <div className="search-status">
              <span id="scanStatus">{status}</span>
              <span className="search-dots">
                <span />
                <span />
                <span />
              </span>
            </div>
            <div className="tip-text">
              <span className="tip-icon">💡</span>
              <span>Consejo: Mantén el código centrado y bien iluminado</span>
            </div>
          </div>

          <div className="camera-actions">
            <button
              className={`camera-action-btn${flash.on ? ' active' : ''}`}
              id="flashBtn"
              type="button"
              disabled={flash.disabled}
              onClick={() => {
                void flashHandlerRef.current?.();
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <span id="flashLabel">{flash.label}</span>
            </button>
            <button
              className="camera-action-btn"
              id="galleryBtn"
              type="button"
              onClick={() => {
                galleryInputRef.current?.click();
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              <span>Subir imagen</span>
            </button>
            <input
              ref={galleryInputRef}
              id="galleryInput"
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void decodeFileRef.current?.(file);
              }}
            />
          </div>
        </div>

        <div className="glass-card history-card">
          <div className="history-header">
            <div className="history-title">
              <span className="icon">📜</span>
              <span>ESCANEOS RECIENTES</span>
              <span className="history-count">{history.length}</span>
            </div>
            <button className="clear-btn" id="clearBtn" type="button" onClick={handleClearHistory}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              <span>Limpiar</span>
            </button>
          </div>

          <div className="history-list" id="historyList">
            {history.length === 0 ? (
              <div className="history-empty">
                <div className="history-empty-icon">📭</div>
                <p>No hay escaneos recientes</p>
              </div>
            ) : (
              history.map(entry => {
                const locationText = formatPickupLocation(entry.location);
                return (
                  <button
                    className="history-item"
                    key={`${entry.code}-${entry.time}`}
                    type="button"
                    onClick={() => handleHistoryClick(entry)}
                  >
                    <span className="history-icon recogida">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                      </svg>
                    </span>
                    <span className="history-content">
                      <span className="history-row-1">
                        <span className="history-time">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          {entry.time}
                        </span>
                        <span className="history-package">Paquete #{entry.code}</span>
                        <span className="history-type-badge recogida">Recogida</span>
                      </span>
                      <span className="history-row-2">
                        {locationText
                          ? `QR de recogida verificado · Ubicación ${locationText}`
                          : 'QR de recogida verificado'}
                      </span>
                    </span>
                    <span className="history-status">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
