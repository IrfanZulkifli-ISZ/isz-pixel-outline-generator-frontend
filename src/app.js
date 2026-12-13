// Use "http://localhost:8000" for local testing, then swap to your deployed backend URL
const API_BASE_URL = "https://pixel-enchanting-animation-gen.onrender.com";

const form = document.getElementById("generator-form");
const spriteInput = document.getElementById("sprite-input");

const processTypeSelect = document.getElementById("process-type");
const frameSizeInput = document.getElementById("frame-size");
const glowColorInput = document.getElementById("glow-color");
const glowAnimationSelect = document.getElementById("glow-animation");
const animateSpdInput = document.getElementById("animate-spd");
const animateSpdVal = document.getElementById("animate-spd-val");
const shineAnimationCheckbox = document.getElementById("shine-animation");

const beamControlsDiv = document.getElementById("beam-controls");
const beamAxisSelect = document.getElementById("beam-axis");
const beamDirectionSelect = document.getElementById("beam-direction");
const beamThicknessInput = document.getElementById("beam-thickness");
const beamFrameStartInput = document.getElementById("beam-frame-start");
const beamFrameEndInput = document.getElementById("beam-frame-end");

const frameCountInput = document.getElementById("frame-count");
const frameDurationMsInput = document.getElementById("frame-duration-ms");
const frameCountVal = document.getElementById("frame-count-val");
const frameDurationMsVal = document.getElementById("frame-duration-ms-val");
const outputFormatSelect = document.getElementById("output-format");

const generateBtn = document.getElementById("generate-btn");
const statusBox = document.getElementById("status-box");
const statusText = document.getElementById("status-text");
const previewImg = document.getElementById("preview-img");
const previewPlaceholder = document.getElementById("preview-placeholder");
const zoomCheckbox = document.getElementById("zoom-checkbox");
const downloadBtn = document.getElementById("download-btn");

let currentPreviewUrl = null;
let currentDownloadUrl = null;

// Pre-warm sleeping free-tier backend as soon as user lands on the page
fetch(`${API_BASE_URL}/health`).catch(() => {});

// Live labels & conditional UI
function updateLabels() {
  animateSpdVal.textContent = Number(animateSpdInput.value).toFixed(1);
  frameCountVal.textContent = frameCountInput.value;
  frameDurationMsVal.textContent = frameDurationMsInput.value;
}

function syncBeamControlsState() {
  const enabled = shineAnimationCheckbox.checked;
  beamControlsDiv.style.opacity = enabled ? "1" : "0.5";
  beamControlsDiv.querySelectorAll("input, select").forEach((el) => {
    el.disabled = !enabled;
  });
}

animateSpdInput.addEventListener("input", updateLabels);
frameCountInput.addEventListener("input", updateLabels);
frameDurationMsInput.addEventListener("input", updateLabels);
shineAnimationCheckbox.addEventListener("change", syncBeamControlsState);

updateLabels();
syncBeamControlsState();

// Toggle 4x crisp pixel zoom on preview
function applyZoom() {
  if (!previewImg.naturalWidth) return;
  const scale = zoomCheckbox.checked ? 4 : 1;
  previewImg.style.width = `${previewImg.naturalWidth * scale}px`;
  previewImg.style.height = `${previewImg.naturalHeight * scale}px`;
}
zoomCheckbox.addEventListener("change", applyZoom);

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const file = spriteInput.files[0];
  if (!file) return;

  // Client-side dimension check before hitting the API
  const validDimensions = await checkImageDimensions(file, 256, 256);
  if (!validDimensions) {
    alert("Please upload an image that is 256×256 pixels or smaller.");
    return;
  }

  const beamStart = Number(beamFrameStartInput.value);
  const beamEnd = Number(beamFrameEndInput.value);
  if (shineAnimationCheckbox.checked && beamStart > beamEnd) {
    alert("Beam Start Frame must be less than or equal to Beam End Frame.");
    return;
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("process_type", processTypeSelect.value);
  formData.append("frame_size", String(parseInt(frameSizeInput.value, 10)));
  formData.append("glow_color", glowColorInput.value);
  formData.append("glow_animation", glowAnimationSelect.value);
  formData.append("animate_spd", String(parseFloat(animateSpdInput.value)));
  formData.append("shine_animation", String(shineAnimationCheckbox.checked)); // "true" or "false"
  formData.append("beam_axis", beamAxisSelect.value);
  formData.append("beam_direction", beamDirectionSelect.value);
  formData.append("beam_thickness", String(parseInt(beamThicknessInput.value, 10)));
  formData.append("beam_frame_start", String(parseInt(beamFrameStartInput.value, 10)));
  formData.append("beam_frame_end", String(parseInt(beamFrameEndInput.value, 10)));
  formData.append("frame_count", String(parseInt(frameCountInput.value, 10)));
  formData.append("frame_duration_ms", String(parseInt(frameDurationMsInput.value, 10)));
  formData.append("output_format", outputFormatSelect.value);

  // UI loading state + cold-start timer
  generateBtn.disabled = true;
  statusBox.classList.remove("hidden");
  statusText.textContent = "Generating highlight animation...";

  const coldStartTimer = setTimeout(() => {
    statusText.textContent = "Waking up the server (free-tier cold start takes ~30–50s)...";
  }, 4000);

  try {
    const isBatch = processTypeSelect.value === "batch";

    // 1. Always fetch a single visual preview (GIF or PNG spritesheet)
    const previewForm = new FormData();
    for (const [k, v] of formData.entries()) previewForm.append(k, v);
    if (isBatch) previewForm.append("batch_preview", "true");

    const previewRes = await fetch(`${API_BASE_URL}/api/generate`, {
      method: "POST",
      body: previewForm,
    });
    if (!previewRes.ok) {
      const errData = await previewRes.json().catch(() => ({}));
      throw new Error(errData.detail || `Server error (${previewRes.status})`);
    }
    const previewBlob = await previewRes.blob();

    // 2. If batch, also fetch the full ZIP archive for the download button
    let downloadBlob = previewBlob;
    let downloadFilename = `enchanted_sprite.${outputFormatSelect.value === "gif" ? "gif" : "png"}`;

    if (isBatch) {
      statusText.textContent = "Packaging batch sprites into ZIP...";
      const zipForm = new FormData();
      for (const [k, v] of formData.entries()) zipForm.append(k, v);
      zipForm.append("batch_preview", "false");

      const zipRes = await fetch(`${API_BASE_URL}/api/generate`, {
        method: "POST",
        body: zipForm,
      });
      if (!zipRes.ok) {
        const errData = await zipRes.json().catch(() => ({}));
        throw new Error(errData.detail || `ZIP error (${zipRes.status})`);
      }
      downloadBlob = await zipRes.blob();
      downloadFilename = "enchanted_sprites_batch.zip";
    }

    // Clean up old blob URLs
    if (currentPreviewUrl) URL.revokeObjectURL(currentPreviewUrl);
    if (currentDownloadUrl && currentDownloadUrl !== currentPreviewUrl) {
      URL.revokeObjectURL(currentDownloadUrl);
    }

    currentPreviewUrl = URL.createObjectURL(previewBlob);
    currentDownloadUrl = isBatch ? URL.createObjectURL(downloadBlob) : currentPreviewUrl;

    previewImg.onload = applyZoom;
    previewImg.src = currentPreviewUrl;
    previewImg.classList.remove("hidden");
    previewPlaceholder.classList.add("hidden");

    downloadBtn.href = currentDownloadUrl;
    downloadBtn.download = downloadFilename;
    downloadBtn.textContent = isBatch ? "Download Batch (.ZIP)" : "Download File";
    downloadBtn.classList.remove("disabled");

    statusBox.classList.add("hidden");
  } catch (err) {
    statusText.textContent = `Error: ${err.message}`;
  } finally {
    clearTimeout(coldStartTimer);
    generateBtn.disabled = false;
  }
});

function checkImageDimensions(file, maxW, maxH) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img.width <= maxW && img.height <= maxH);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}
