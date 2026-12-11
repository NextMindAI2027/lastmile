/* Interacciones compartidas del layout Envío Fácil. No depende de librerías. */
(() => {
  const body = document.body;
  const menuToggle = document.querySelector("[data-ec-menu-toggle]");
  const overlay = document.querySelector("[data-ec-overlay]");
  const userToggle = document.querySelector("[data-ec-user-toggle]");
  const userMenu = document.querySelector("[data-ec-user-menu]");

  const closeSidebar = () => {
    body.classList.remove("ec-nav-open");
    menuToggle?.setAttribute("aria-expanded", "false");
  };

  menuToggle?.addEventListener("click", () => {
    const isOpen = body.classList.toggle("ec-nav-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });
  overlay?.addEventListener("click", closeSidebar);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSidebar();
      userMenu?.classList.remove("is-open");
      userToggle?.setAttribute("aria-expanded", "false");
    }
  });

  userToggle?.addEventListener("click", () => {
    const isOpen = userMenu?.classList.toggle("is-open") ?? false;
    userToggle.setAttribute("aria-expanded", String(isOpen));
  });
  document.addEventListener("click", (event) => {
    if (userMenu && !userMenu.contains(event.target) && !userToggle?.contains(event.target)) {
      userMenu.classList.remove("is-open");
      userToggle?.setAttribute("aria-expanded", "false");
    }
  });

  const currentFile = location.pathname.split("/").pop()?.toLowerCase();
  document.querySelectorAll("[data-ec-nav] a[href]").forEach((link) => {
    const targetFile = link.getAttribute("href")?.split("/").pop()?.toLowerCase();
    if (targetFile && targetFile === currentFile) link.setAttribute("aria-current", "page");
  });

  // Captura de fotografía y lectura de QR usan la cámara solo tras una acción explícita.
  const cameraVideo = document.querySelector("[data-ec-camera-video]");
  if (cameraVideo) {
    const cameraRoot = cameraVideo.closest("[data-ec-camera]");
    const startButton = cameraRoot.querySelector("[data-ec-camera-start]");
    const captureButton = cameraRoot.querySelector("[data-ec-camera-capture]");
    const saveButton = cameraRoot.querySelector("[data-ec-camera-save]");
    const preview = cameraRoot.querySelector("[data-ec-camera-preview]");
    const status = cameraRoot.querySelector("[data-ec-media-status]");
    let stream = null;
    let photoUrl = null;
    const setStatus = (message, state = "") => {
      if (!status) return;
      status.textContent = message;
      status.dataset.state = state;
    };
    const stopCamera = () => {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      cameraVideo.srcObject = null;
    };
    startButton?.addEventListener("click", async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("Este navegador no permite acceder a la cámara. Abre la página mediante HTTPS o localhost.", "error");
        return;
      }
      try {
        stopCamera();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        cameraVideo.srcObject = stream;
        await cameraVideo.play();
        captureButton.disabled = false;
        setStatus("Cámara activa. Encuadra la imagen y toma la foto.", "success");
      } catch (error) {
        const message = error.name === "NotAllowedError" ? "Permite el acceso a la cámara para continuar." : "No fue posible activar la cámara en este dispositivo.";
        setStatus(message, "error");
      }
    });
    captureButton?.addEventListener("click", () => {
      if (!cameraVideo.videoWidth) return;
      const canvas = document.createElement("canvas");
      canvas.width = cameraVideo.videoWidth;
      canvas.height = cameraVideo.videoHeight;
      canvas.getContext("2d").drawImage(cameraVideo, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) { setStatus("No se pudo generar la fotografía.", "error"); return; }
        if (photoUrl) URL.revokeObjectURL(photoUrl);
        photoUrl = URL.createObjectURL(blob);
        preview.src = photoUrl;
        preview.hidden = false;
        saveButton.disabled = false;
        setStatus("Fotografía tomada. Puedes guardarla en tu dispositivo.", "success");
      }, "image/jpeg", .92);
    });
    saveButton?.addEventListener("click", () => {
      if (!photoUrl) return;
      const link = document.createElement("a");
      link.href = photoUrl;
      link.download = `fotografia-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`;
      link.click();
      setStatus("La fotografía se descargó correctamente.", "success");
    });
    window.addEventListener("pagehide", () => { stopCamera(); if (photoUrl) URL.revokeObjectURL(photoUrl); }, { once: true });
  }

  const qrRoot = document.querySelector("[data-ec-qr-scanner]");
  if (qrRoot) {
    const video = qrRoot.querySelector("[data-ec-camera-video]");
    const startButton = qrRoot.querySelector("[data-ec-qr-start]");
    const stopButton = qrRoot.querySelector("[data-ec-qr-stop]");
    const result = qrRoot.querySelector("[data-ec-qr-result]");
    const status = qrRoot.querySelector("[data-ec-media-status]");
    let stream = null;
    let detector = null;
    let scanning = false;
    const setQrStatus = (message, state = "") => { status.textContent = message; status.dataset.state = state; };
    const stopScan = () => {
      scanning = false;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      video.srcObject = null;
      startButton.disabled = false;
      stopButton.disabled = true;
    };
    const scanFrame = async () => {
      if (!scanning) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length) {
          result.textContent = codes[0].rawValue;
          setQrStatus("Código QR leído correctamente.", "success");
          stopScan();
          return;
        }
      } catch (_) { /* Continúa buscando en el siguiente fotograma. */ }
      if (scanning) requestAnimationFrame(scanFrame);
    };
    startButton?.addEventListener("click", async () => {
      if (!("BarcodeDetector" in window)) {
        setQrStatus("La lectura automática de QR no está disponible en este navegador. Prueba con Chrome o Edge actualizado.", "error");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setQrStatus("Este navegador no permite acceder a la cámara. Abre la página mediante HTTPS o localhost.", "error");
        return;
      }
      try {
        const formats = await BarcodeDetector.getSupportedFormats();
        if (!formats.includes("qr_code")) throw new Error("QR no compatible");
        detector = new BarcodeDetector({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        video.srcObject = stream;
        await video.play();
        scanning = true;
        startButton.disabled = true;
        stopButton.disabled = false;
        result.textContent = "Aún no se ha leído ningún código.";
        setQrStatus("Apunta la cámara al código QR.");
        requestAnimationFrame(scanFrame);
      } catch (_) {
        stopScan();
        setQrStatus("No se pudo iniciar el lector. Revisa los permisos de cámara y vuelve a intentarlo.", "error");
      }
    });
    stopButton?.addEventListener("click", () => { stopScan(); setQrStatus("Lectura detenida."); });
    window.addEventListener("pagehide", stopScan, { once: true });
  }

  const year = document.querySelector("[data-ec-year]");
  if (year) year.textContent = String(new Date().getFullYear());
})();
