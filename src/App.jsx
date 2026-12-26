import { useMemo, useRef, useState } from "react";
import { createWorker } from "tesseract.js";
import { classifyLabel, describeDateStatus, findDateCandidates } from "./analysis.js";

const MODEL_ID = "onnx-community/mobilenet_v2_1.0_224";

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function App() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [ocrResult, setOcrResult] = useState(null);
  const [classification, setClassification] = useState(null);
  const [ocrStatus, setOcrStatus] = useState("idle");
  const [classificationStatus, setClassificationStatus] = useState("idle");
  const [ocrError, setOcrError] = useState("");
  const [classificationError, setClassificationError] = useState("");
  const inputRef = useRef(null);

  const dateCandidates = useMemo(
    () => (ocrResult ? findDateCandidates(ocrResult.text) : []),
    [ocrResult],
  );
  const bestDate = dateCandidates[0];

  function chooseFile(nextFile) {
    if (!nextFile) return;
    if (!nextFile.type.startsWith("image/")) {
      setOcrError("Choose an image file such as JPG, PNG, or WEBP.");
      return;
    }
    if (nextFile.size > 15 * 1024 * 1024) {
      setOcrError("This image is larger than 15 MB. Choose a smaller image.");
      return;
    }

    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    setOcrResult(null);
    setClassification(null);
    setOcrError("");
    setClassificationError("");
    setOcrStatus("idle");
    setClassificationStatus("idle");
  }

  async function scanExpiryDate() {
    setOcrStatus("loading");
    setOcrError("");
    let worker;
    try {
      worker = await createWorker("eng");
      const { data } = await worker.recognize(file);
      setOcrResult({ text: data.text, confidence: data.confidence });
      setOcrStatus("done");
    } catch (error) {
      setOcrError(`Could not read text from this image: ${error.message}`);
      setOcrStatus("error");
    } finally {
      if (worker) await worker.terminate();
    }
  }

  async function classifyProduct() {
    setClassificationStatus("loading");
    setClassificationError("");
    try {
      const { pipeline } = await import("@huggingface/transformers");
      const classifier = await pipeline("image-classification", MODEL_ID, { dtype: "fp32" });
      const predictions = await classifier(file, { top_k: 3 });
      const topPrediction = predictions[0];
      if (!topPrediction) throw new Error("The image model returned no predictions.");
      setClassification({
        label: topPrediction.label,
        category: classifyLabel(topPrediction.label),
        score: topPrediction.score,
      });
      setClassificationStatus("done");
    } catch (error) {
      setClassificationError(`Could not classify this image: ${error.message}`);
      setClassificationStatus("error");
    }
  }

  async function analyzeImage() {
    await Promise.allSettled([scanExpiryDate(), classifyProduct()]);
  }

  function clearImage() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl("");
    setOcrResult(null);
    setClassification(null);
    setOcrStatus("idle");
    setClassificationStatus("idle");
    setOcrError("");
    setClassificationError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  const isAnalyzing = ocrStatus === "loading" || classificationStatus === "loading";

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="FreshCheck home">
          <span className="brand-mark" aria-hidden="true">F</span>
          <span>freshcheck</span>
        </a>
        <span className="topbar-note"><span className="privacy-dot" /> Private, in-browser analysis</span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">YOUR KITCHEN, AT A GLANCE</p>
          <h1>Know what’s in your<br /><span>grocery bag.</span></h1>
          <p className="hero-description">
            Scan a product photo to identify its category and find a printed date.
            No account, no uploads.
          </p>
        </div>
        <div className="hero-illustration" aria-hidden="true">
          <span className="sparkle sparkle-one">✳</span>
          <span className="sparkle sparkle-two">✳</span>
          <div className="produce produce-orange" />
          <div className="produce produce-leaf" />
          <div className="produce produce-lemon" />
          <div className="produce produce-tomato" />
          <div className="produce produce-leaf leaf-small" />
        </div>
      </section>

      <section className="scanner-card" aria-label="Product scanner">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PRODUCT SCANNER</p>
            <h2>Start with a photo</h2>
          </div>
          {file && (
            <button type="button" className="text-button" onClick={clearImage}>
              Remove image
            </button>
          )}
        </div>

        {!file ? (
          <div
            className="dropzone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              chooseFile(event.dataTransfer.files[0]);
            }}
          >
            <input
              ref={inputRef}
              className="visually-hidden"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(event) => chooseFile(event.target.files[0])}
              aria-label="Choose a product image"
            />
            <div className="upload-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14.5v4A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-4" />
              </svg>
            </div>
            <h3>Drop a product photo here</h3>
            <p>For best results, make the product and its printed date clear.</p>
            <button type="button" className="primary-button" onClick={() => inputRef.current?.click()}>
              Choose a photo
            </button>
            <span className="file-hint">JPG, PNG, or WEBP · Up to 15 MB</span>
          </div>
        ) : (
          <div className="selected-image">
            <img src={previewUrl} alt="Selected grocery product" />
            <div className="selected-image-details">
              <span className="eyebrow">READY TO SCAN</span>
              <strong>{file.name}</strong>
              <span>{(file.size / (1024 * 1024)).toFixed(1)} MB</span>
              <button
                type="button"
                className="primary-button analyze-button"
                disabled={isAnalyzing}
                onClick={analyzeImage}
              >
                {isAnalyzing ? "Analyzing…" : "Analyze product"}
              </button>
            </div>
          </div>
        )}

        {(ocrError || classificationError) && (
          <div className="error-box" role="alert">
            {ocrError && <p>{ocrError}</p>}
            {classificationError && <p>{classificationError}</p>}
          </div>
        )}
      </section>

      {(file || ocrStatus === "done" || classificationStatus === "done") && (
        <section className="results-section" aria-live="polite">
          <div className="section-heading results-heading">
            <div>
              <p className="eyebrow">YOUR RESULTS</p>
              <h2>Here’s what we found</h2>
            </div>
          </div>
          <div className="results-grid">
            <article className="result-card date-card">
              <div className="result-icon date-icon" aria-hidden="true">◷</div>
              <div className="result-content">
                <span className="result-label">BEST-BEFORE / EXPIRY DATE</span>
                {ocrStatus === "loading" ? (
                  <p className="result-value muted">Reading date text…</p>
                ) : bestDate ? (
                  <>
                    <p className="result-value">{formatDate(bestDate.date)}</p>
                    <span className={`status-pill ${describeDateStatus(bestDate.date) === "Past date" ? "status-warning" : "status-neutral"}`}>
                      {describeDateStatus(bestDate.date)}
                    </span>
                    <p className="result-note">
                      Read as “{bestDate.raw}”
                      {bestDate.precision === "month" && " · Month-only label; shown through the last day of that month"}
                      {bestDate.ambiguous && " · Numeric format is ambiguous; assumed day/month/year"}
                    </p>
                  </>
                ) : ocrStatus === "done" ? (
                  <p className="result-value muted">No clear date found</p>
                ) : (
                  <p className="result-value muted">Run a scan to look for date text</p>
                )}
              </div>
            </article>

            <article className="result-card category-card">
              <div className="result-icon category-icon" aria-hidden="true">✳</div>
              <div className="result-content">
                <span className="result-label">PRODUCT CATEGORY</span>
                {classificationStatus === "loading" ? (
                  <p className="result-value muted">Identifying product…</p>
                ) : classification ? (
                  <>
                    <p className="result-value">{classification.category}</p>
                    <p className="result-note">
                      Model guess: “{classification.label}” · {Math.round(classification.score * 100)}% score
                    </p>
                  </>
                ) : (
                  <p className="result-value muted">Run a scan to identify the product</p>
                )}
              </div>
            </article>
          </div>
          {ocrResult?.text && (
            <details className="ocr-details">
              <summary>View text detected on the label ({Math.round(ocrResult.confidence)}% OCR confidence)</summary>
              <pre>{ocrResult.text}</pre>
            </details>
          )}
          <p className="disclaimer">
            Results are estimates, not food-safety advice. Check the package yourself before consuming.
            ImageNet classification may misidentify packaged products.
          </p>
        </section>
      )}

      <footer className="footer">
        <span>Made for less food waste and more confident kitchens.</span>
        <span>Photos stay on your device. First scan downloads model files.</span>
      </footer>
    </main>
  );
}

export default App;
