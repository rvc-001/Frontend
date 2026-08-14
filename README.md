# Media Asset CMS Engine

A high-performance, secure, and modern digital asset management platform designed to upload, optimize, preview, and dynamically manage media resources. Powered by a Next.js (App Router) frontend and a FastAPI backend with direct AWS S3 integration.

### Deployed Live Links
* **Frontend**: [https://frontend-chi-nine-15.vercel.app/](https://frontend-chi-nine-15.vercel.app/)
* **Backend**: [https://build91-backend.onrender.com](https://build91-backend.onrender.com)

---

## Architecture Diagram

```text
Client (Next.js Frontend)
  └─ [Gallery / Dashboard]
      └─ [Canvas & FFmpeg.wasm Optimizer]
          └─ [Direct S3 PUT Uploader]
                 │
                 │ (1) Req URL / (3) Recv Presigned URL
                 ▼
Server (FastAPI Backend)
  └─ [API Gateway Routers]  <--->  [S3 Client / Signer]
                 │
                 │ (6) Direct S3 PUT Upload
                 ▼
Cloud Storage (AWS S3)
  ├─ [V2Images (Dev Image Bucket)]
  └─ [V2Videos (Prod Video Bucket)]
```

---

## Key Features Implemented

### 1. Secure Multi-Bucket S3 Integration
* Uses pre-signed upload URLs to allow secure client-side uploads directly to S3 without exposing AWS credentials on the client.
* **Auto-Routing**: Uploads are automatically routed to their corresponding target bucket:
  * **Images** target `build91matcher-dev` (represented as `V2Images`).
  * **Videos** target `build91matcher-prod` (represented as `V2Videos`).

### 2. Smart Content Overwrite & Replacement
* Swap any asset version seamlessly without breaking references on external platforms (websites, external APIs, etc.).
* Implements a secure **two-step confirmation flow**:
  1. Uploads the new asset to S3 under a unique temporary key (`temp_replace_*`).
  2. The backend copies this temporary object over the original object in S3, keeping the exact filename and structure, then cleans up the temp object.

### 3. On-the-Fly Optimization & Downsizing
The frontend now follows a reduction-first media strategy: it only offers and applies actions that can make a file smaller.

* **Images**:
  * Converts images to smaller delivery formats, primarily `.webp`, with JPEG as a compatibility fallback.
  * Downsizes the longest edge with the Canvas API instead of allowing any enlargement path.
  * Hides enhancement-style choices such as lossless PNG or "original size" selections, so the UI only presents reduction-oriented targets.
  * Automatically shows a before/after size comparison after compression so users can see the savings immediately.

* **Videos**:
  * Uses `@ffmpeg/ffmpeg` in the browser to transcode videos locally before upload.
  * Calculates video dimensions first, then applies a reduction target that keeps the output at or below the source resolution.
  * Normalizes odd dimensions to even values so encoders are less likely to fail.
  * Uses lightweight codec settings and fallback transcode plans to reduce the chance of wasm memory errors.
  * Supports MP4 and WebM output paths, with the final UI showing the compressed size next to the original size.

#### Final Compression Rules We Settled On
* Never offer an option that increases image or video size.
* Only display lower resolution choices when a source file is larger than the preset.
* Prefer `.webp` for images because it gives the best size reduction in most cases.
* Prefer reduced-resolution video over same-size re-encodes.
* Fall back to the original file if compression does not improve the result or if the browser transcode fails.

### 4. CORS & COEP Security Workaround
* Solved the browser resource blocks caused by Cross-Origin Embedder Policy (`require-corp`), which is required to use `SharedArrayBuffer` for FFmpeg Wasm.
* Implemented `crossOrigin="anonymous"` attributes for standard tags (`<img />` and `<video />`) to force secure CORS handshakes with S3, ensuring media loads correctly in secure, cross-origin isolated contexts.
* **FastAPI Backend CORS**: Configured `CORSMiddleware` in `main.py` to accept requests from both the local client (`http://localhost:3000`) and other wildcard origins.

### 5. S3 Response Content-Type Overrides
* Implemented dynamic MIME type detection on the backend. When generating signed GET URLs, it forces S3 to return the correct `Content-Type` header (e.g. `image/jpeg` rather than `application/octet-stream`), ensuring the browser previews the media instead of triggering a download.

### 6. Gallery Search & Advanced Filtering
* Implemented client-side controls in the gallery:
  * **Search Bar**: Quick case-insensitive filename substring search.
  * **Format Selector**: Dynamically compiles all unique extensions from loaded items (e.g., `WEBP`, `JPEG`, `PNG`, `MP4`) to filter by format.
  * **Sorting**: Sorts items dynamically by **Upload Date** (Newest/Oldest) or **File Size** (Largest/Smallest).

### 7. Attribute & Metadata Management
* Implemented an interactive metadata editor panel directly inside the asset preview modal to manage Alt-text, custom tags, and expiry dates on-demand.
* Rather than requiring a separate SQL/NoSQL database, this feature leverages native S3 Object Tagging (`get_object_tagging` and `put_object_tagging` APIs) to store attributes.
* **Hex Encoding Safeguards**: S3 tag values strictly prohibit special characters like commas. The backend transparently hex-encodes metadata fields before saving to S3 and decodes them when requested, supporting standard comma-separated tags, spaces, and complex punctuation out-of-the-box.

---

## Local Installation & Setup

### Prerequisite: S3 configuration
Make sure you have an `.env` file in the `Backend` directory containing:
```env
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key
AWS_REGION=ap-south-1
IMAGE_BUCKET=build91matcher-dev
VIDEO_BUCKET=build91matcher-prod
```

### 1. Setup Backend (FastAPI)
1. Navigate to the Backend folder:
   ```bash
   cd Backend
   ```
2. Activate the virtual environment:
   * **Windows (PowerShell)**:
     ```powershell
     .\venv\Scripts\activate
     ```
   * **Linux/macOS**:
     ```bash
     source venv/bin/activate
     ```
3. Install required packages (if not already done):
   ```bash
   pip install -r requirements.txt
   ```
4. Start the FastAPI local server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```

The backend API documentation will be available at [http://localhost:8000/docs](http://localhost:8000/docs).

### 2. Setup Frontend (Next.js)
1. Open a new terminal and navigate to the Frontend directory:
   ```bash
   cd Frontend
   ```
2. Configure `.env` in the `Frontend` directory with:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8000/api
   ```
3. Install Node packages:
   ```bash
   npm install
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) in your browser to view the application.
