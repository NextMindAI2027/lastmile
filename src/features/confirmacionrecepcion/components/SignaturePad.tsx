import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

type SignaturePadProps = {
  onChange: (hasSignature: boolean) => void;
  onExport?: (dataUrl: string) => void;
};

type Point = { x: number; y: number };

export default function SignaturePad({ onChange, onExport }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const signedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onExportRef = useRef(onExport);
  const [signed, setSigned] = useState(false);

  onChangeRef.current = onChange;
  onExportRef.current = onExport;

  const updateSigned = (value: boolean) => {
    if (signedRef.current === value) return;
    signedRef.current = value;
    setSigned(value);
    onChangeRef.current(value);
  };

  const getContext = () => canvasRef.current?.getContext('2d') ?? null;

  const getPoint = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const startDrawing = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const context = getContext();
    if (!context) return;

    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    const point = getPoint(event);
    drawingRef.current = true;
    lastPointRef.current = point;

    context.beginPath();
    context.arc(point.x, point.y, 1.25, 0, Math.PI * 2);
    context.fill();
    updateSigned(true);
  };

  const draw = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const context = getContext();
    const lastPoint = lastPointRef.current;
    if (!context || !lastPoint) return;

    event.preventDefault();
    const point = getPoint(event);
    context.beginPath();
    context.moveTo(lastPoint.x, lastPoint.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPointRef.current = point;
    updateSigned(true);
  };

  const stopDrawing = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    lastPointRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (signedRef.current) {
      onExportRef.current?.(event.currentTarget.toDataURL('image/png'));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const context = getContext();
    if (!canvas || !context) return;

    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    drawingRef.current = false;
    lastPointRef.current = null;
    updateSigned(false);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    let frame = 0;

    const prepareContext = (dpr: number) => {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.strokeStyle = '#1e293b';
      context.fillStyle = '#1e293b';
      context.lineWidth = 2.4;
      context.lineCap = 'round';
      context.lineJoin = 'round';
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      if (canvas.width === width && canvas.height === height) {
        prepareContext(dpr);
        return;
      }

      const snapshot = signedRef.current ? canvas.toDataURL('image/png') : '';
      canvas.width = width;
      canvas.height = height;
      prepareContext(dpr);

      if (!snapshot) return;
      const image = new Image();
      image.onload = () => {
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.drawImage(image, 0, 0, width, height);
        context.restore();
      };
      image.src = snapshot;
    };

    const scheduleResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(resize);
    };

    resize();
    const observer = new ResizeObserver(scheduleResize);
    observer.observe(canvas);
    window.addEventListener('resize', scheduleResize);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', scheduleResize);
    };
  }, []);

  return (
    <div className={`reception-signature${signed ? ' is-signed' : ''}`} id="signatureWrapper">
      <canvas
        ref={canvasRef}
        id="signaturePad"
        className="reception-signature-canvas"
        aria-label="Área de firma digital táctil"
        onPointerDown={startDrawing}
        onPointerMove={draw}
        onPointerUp={stopDrawing}
        onPointerCancel={stopDrawing}
      />
      {!signed && (
        <div className="reception-signature-placeholder" id="signaturePlaceholder" aria-hidden="true">
          <span className="reception-signature-placeholder-icon">✍️</span>
          <span>Área de firma táctil</span>
        </div>
      )}
      <div className="reception-signature-actions">
        <span className={`reception-signature-status${signed ? ' is-signed' : ''}`} id="signatureStatus">
          <span className="reception-signature-dot" />
          <span>{signed ? 'Firma capturada ✓' : 'Sin firma'}</span>
        </span>
        <button type="button" className="reception-signature-clear" id="signatureClear" onClick={clear}>
          Limpiar
        </button>
      </div>
    </div>
  );
}
