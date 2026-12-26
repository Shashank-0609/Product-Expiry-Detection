# FreshCheck

A browser-based demo inspired by the grocery classification and expiry-date recognition project. Add a product photo to read date text and get a coarse grocery category guess.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Choose a photo or take one with a mobile device, then select **Analyze product**.

## What the demo does

- Reads English text from the image with Tesseract.js and looks for common expiry/best-before date formats.
- Runs a pretrained MobileNetV2 ImageNet classifier in the browser and maps its label to a broad grocery category.
- Keeps the uploaded photo in the browser; it is not sent to an application server.
- Downloads the OCR language data and image model the first time they are needed. An internet connection is required for those downloads.

## Limitations

This is a working demo, not a reproduction of the original trained system. The original project’s datasets and trained models are not bundled here. The generic ImageNet classifier can misidentify packaged grocery products, and OCR can miss or misread low-contrast, rotated, or blurry labels. Numeric dates with two plausible month/day values are interpreted as day/month/year and flagged as ambiguous. Month-only dates are displayed through the last day of that month. Always verify a printed date on the package; the app is not food-safety advice.

## Checks

```bash
npm test
npm run build
```
