const input = document.querySelector("#image-input");
const dropzone = document.querySelector("#dropzone");
const previewWrap = document.querySelector("#preview-wrap");
const preview = document.querySelector("#image-preview");
const fileName = document.querySelector("#file-name");
const extractButton = document.querySelector("#extract-button");
const extractLabel = document.querySelector("#extract-label");
const removeButton = document.querySelector("#remove-image");
const recognitionMode = document.querySelector("#recognition-mode");
const textOutput = document.querySelector("#text-output");
const placeholder = document.querySelector("#editor-placeholder");
const copyButton = document.querySelector("#copy-button");
const downloadButton = document.querySelector("#download-button");
const wordCount = document.querySelector("#word-count");
const characterCount = document.querySelector("#character-count");
const progressArea = document.querySelector("#progress-area");
const progressLabel = document.querySelector("#progress-label");
const progressValue = document.querySelector("#progress-value");
const progressFill = document.querySelector("#progress-fill");
const editorStatus = document.querySelector("#editor-status");
const errorMessage = document.querySelector("#error-message");

const maxFileSize = 20 * 1024 * 1024;
let selectedFile = null;
let previewUrl = null;
let isProcessing = false;
let handwritingRecognizerPromise = null;
let tesseractLoadPromise = null;
const handwritingModel = "Xenova/trocr-small-handwritten";
const transformersModule = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function updateCounts() {
  const text = textOutput.value.trim();
  const words = text ? text.split(/\s+/).length : 0;
  wordCount.textContent = `${words} ${words === 1 ? "word" : "words"}`;
  characterCount.textContent = `${textOutput.value.length} ${textOutput.value.length === 1 ? "character" : "characters"}`;
  const hasText = text.length > 0;
  copyButton.disabled = !hasText;
  downloadButton.disabled = !hasText;
}

function setSelectedFile(file) {
  clearError();
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showError("Choose an image file such as JPG, PNG, or WEBP.");
    return;
  }
  if (file.size > maxFileSize) {
    showError("This image is larger than 20 MB. Choose a smaller image to continue.");
    return;
  }
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  selectedFile = file;
  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  previewWrap.hidden = false;
  dropzone.hidden = true;
  fileName.textContent = file.name;
  extractButton.disabled = false;
  extractLabel.textContent = "Extract text";
  editorStatus.className = "ready-badge";
  editorStatus.innerHTML = "<span></span> Ready";
  textOutput.value = "";
  textOutput.disabled = true;
  placeholder.hidden = false;
  updateCounts();
}

function resetImage() {
  if (isProcessing) return;
  selectedFile = null;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  preview.removeAttribute("src");
  input.value = "";
  previewWrap.hidden = true;
  dropzone.hidden = false;
  extractButton.disabled = true;
  textOutput.value = "";
  textOutput.disabled = true;
  placeholder.hidden = false;
  progressArea.hidden = true;
  editorStatus.className = "ready-badge";
  editorStatus.innerHTML = "<span></span> Ready";
  updateCounts();
  clearError();
}

function updateProgress(message) {
  const labels = {
    "loading tesseract core": "Loading OCR engine…",
    "initializing tesseract": "Starting text recognition…",
    "loading language traineddata": "Loading English language data…",
    "initializing api": "Preparing image…",
    "recognizing text": "Recognizing printed text…"
  };
  const label = labels[message.status] || "Processing image…";
  const percent = getProgressPercent(message.progress);
  progressLabel.textContent = label;
  progressValue.textContent = `${percent}%`;
  progressFill.style.width = `${percent}%`;
}

function getProgressPercent(progress) {
  if (typeof progress !== "number" || !Number.isFinite(progress)) return 0;
  const percent = progress <= 1 ? progress * 100 : progress;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

function updateModelProgress(message) {
  const labels = {
    initiate: "Connecting to handwriting model…",
    download: "Downloading handwriting model…",
    progress: "Downloading handwriting model…",
    done: "Preparing handwriting model…",
    ready: "Handwriting model ready"
  };
  progressLabel.textContent = labels[message.status] || "Loading handwriting model…";
  const percent = getProgressPercent(message.progress);
  progressValue.textContent = `${percent}%`;
  progressFill.style.width = `${percent}%`;
}

async function getLineImages(image) {
  await image.decode();
  const maxSide = 3200;
  const maxPixels = 8_000_000;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight), Math.sqrt(maxPixels / (image.naturalWidth * image.naturalHeight)));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not prepare the image for handwriting recognition.");
  context.drawImage(image, 0, 0, width, height);

  const pixels = context.getImageData(0, 0, width, height).data;
  const rowInk = new Uint32Array(height);
  const threshold = 205;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const gray = 0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2];
      if (gray < threshold) rowInk[y]++;
    }
  }

  const minRowInk = Math.max(5, Math.round(width * 0.002));
  const rowGap = Math.max(5, Math.round(height * 0.006));
  const bands = [];
  let bandStart = -1;
  let lastInkRow = -1;
  const addBand = () => {
    if (lastInkRow - bandStart >= Math.max(8, height * 0.006)) {
      bands.push([bandStart, lastInkRow]);
    }
    bandStart = -1;
    lastInkRow = -1;
  };

  for (let y = 0; y < height; y++) {
    if (rowInk[y] >= minRowInk) {
      if (bandStart < 0) bandStart = y;
      lastInkRow = y;
    } else if (bandStart >= 0 && y - lastInkRow > rowGap) {
      addBand();
    }
  }
  if (bandStart >= 0) addBand();

  const verticalPadding = Math.max(8, Math.round(height * 0.01));
  const horizontalPadding = Math.max(10, Math.round(width * 0.0075));
  return bands.map(([top, bottom]) => {
    let left = width;
    let right = -1;
    for (let y = top; y <= bottom; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const gray = 0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2];
        if (gray < threshold) {
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
      }
    }

    const cropX = Math.max(0, left - horizontalPadding);
    const cropY = Math.max(0, top - verticalPadding);
    const cropRight = Math.min(width, right + horizontalPadding + 1);
    const cropBottom = Math.min(height, bottom + verticalPadding + 1);
    const lineCanvas = document.createElement("canvas");
    lineCanvas.width = cropRight - cropX;
    lineCanvas.height = cropBottom - cropY;
    const lineContext = lineCanvas.getContext("2d");
    if (!lineContext) throw new Error("Could not crop a handwritten line.");
    lineContext.drawImage(canvas, cropX, cropY, lineCanvas.width, lineCanvas.height, 0, 0, lineCanvas.width, lineCanvas.height);
    const linePixels = lineContext.getImageData(0, 0, lineCanvas.width, lineCanvas.height);
    for (let offset = 0; offset < linePixels.data.length; offset += 4) {
      const gray = 0.299 * linePixels.data[offset] + 0.587 * linePixels.data[offset + 1] + 0.114 * linePixels.data[offset + 2];
      const value = gray < threshold ? 0 : 255;
      linePixels.data[offset] = value;
      linePixels.data[offset + 1] = value;
      linePixels.data[offset + 2] = value;
      linePixels.data[offset + 3] = 255;
    }
    lineContext.putImageData(linePixels, 0, 0);
    return lineCanvas.toDataURL("image/png");
  });
}

function getHandwritingRecognizer() {
  if (!handwritingRecognizerPromise) {
    handwritingRecognizerPromise = import(transformersModule)
      .then(({ pipeline }) => pipeline("image-to-text", handwritingModel, {
        dtype: "q8",
        progress_callback: updateModelProgress
      }))
      .catch(error => {
        handwritingRecognizerPromise = null;
        throw error;
      });
  }
  return handwritingRecognizerPromise;
}

function getTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractLoadPromise) {
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      script.onload = () => {
        if (window.Tesseract) {
          resolve(window.Tesseract);
        } else {
          reject(new Error("The printed-text OCR engine did not initialize."));
        }
      };
      script.onerror = () => reject(new Error("The printed-text OCR engine could not load."));
      document.head.append(script);
    }).catch(error => {
      tesseractLoadPromise = null;
      throw error;
    });
  }
  return tesseractLoadPromise;
}

async function extractText() {
  if (!selectedFile || isProcessing) return;
  clearError();

  isProcessing = true;
  extractButton.disabled = true;
  extractLabel.textContent = "Working…";
  removeButton.disabled = true;
  recognitionMode.disabled = true;
  progressArea.hidden = false;
  progressFill.style.width = "0%";
  editorStatus.className = "ready-badge is-working";
  editorStatus.innerHTML = "<span></span> Processing";

  let worker;
  try {
    if (recognitionMode.value === "handwriting") {
      progressLabel.textContent = "Finding handwritten lines…";
      progressValue.textContent = "0%";
      progressFill.style.width = "0%";
      const lines = await getLineImages(preview);
      if (lines.length === 0) {
        throw new Error("No text lines were found. Try a clearer image with stronger contrast.");
      }

      const recognizer = await getHandwritingRecognizer();
      const recognizedLines = [];
      for (let index = 0; index < lines.length; index++) {
        progressLabel.textContent = `Recognizing line ${index + 1} of ${lines.length}…`;
        const result = await recognizer(lines[index]);
        recognizedLines.push(result[0]?.generated_text?.trim() || "");
        const percent = Math.round(((index + 1) / lines.length) * 100);
        progressValue.textContent = `${percent}%`;
        progressFill.style.width = `${percent}%`;
      }
      textOutput.value = recognizedLines.join("\n").trim();
    } else {
      const tesseract = await getTesseract();
      worker = await tesseract.createWorker("eng", 1, { logger: updateProgress });
      const result = await worker.recognize(selectedFile);
      textOutput.value = result.data.text.trim();
    }
    textOutput.disabled = false;
    placeholder.hidden = true;
    editorStatus.className = "ready-badge is-done";
    editorStatus.innerHTML = "<span></span> Complete";
    if (!textOutput.value) {
      showError("No text was detected. Try a sharper, well-lit photo with the text filling more of the frame.");
    }
    updateCounts();
  } catch (error) {
    editorStatus.className = "ready-badge";
    editorStatus.innerHTML = "<span></span> Ready";
    showError(`Text recognition failed: ${error.message || "Please try again with another image."}`);
  } finally {
    if (worker) await worker.terminate();
    isProcessing = false;
    extractButton.disabled = !selectedFile;
    extractLabel.textContent = "Extract text";
    removeButton.disabled = false;
    recognitionMode.disabled = false;
    progressArea.hidden = true;
  }
}

input.addEventListener("change", () => setSelectedFile(input.files[0]));
removeButton.addEventListener("click", resetImage);
extractButton.addEventListener("click", extractText);
textOutput.addEventListener("input", updateCounts);

for (const eventName of ["dragenter", "dragover"]) {
  dropzone.addEventListener(eventName, event => {
    event.preventDefault();
    dropzone.classList.add("is-dragging");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  dropzone.addEventListener(eventName, event => {
    event.preventDefault();
    dropzone.classList.remove("is-dragging");
  });
}
dropzone.addEventListener("drop", event => setSelectedFile(event.dataTransfer.files[0]));

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(textOutput.value);
    copyButton.innerHTML = "<span aria-hidden=\"true\">✓</span> Copied";
    window.setTimeout(() => { copyButton.innerHTML = "<span aria-hidden=\"true\">▢</span> Copy"; }, 1600);
  } catch (error) {
    showError("Could not copy to the clipboard. Select the text and copy it manually.");
  }
});

downloadButton.addEventListener("click", () => {
  const blob = new Blob([textOutput.value], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${selectedFile ? selectedFile.name.replace(/\.[^.]+$/, "") : "recognized-text"}.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

updateCounts();
