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

let currentObjectUrl = null;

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
    const response = await fetch(`${API_BASE_URL}/api/generate`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.detail || `Server error (${response.status})`);
    }

    const blob = await response.blob();

    // Clean up previous blob URL from browser memory
    if (currentObjectUrl) {
      URL.revokeObjectURL(currentObjectUrl);
    }
    currentObjectUrl = URL.createObjectURL(blob);

    // Render preview and enable download
    const ext = outputFormatSelect.value === "gif" ? "gif" : "png";
    const filename =
      processTypeSelect.value === "batch"
        ? `enchanted_batch.${ext}`
        : `enchanted_sprite.${ext}`;

    previewImg.onload = applyZoom;
    previewImg.src = currentObjectUrl;
    previewImg.classList.remove("hidden");
    previewPlaceholder.classList.add("hidden");

    downloadBtn.href = currentObjectUrl;
    downloadBtn.download = filename;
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
