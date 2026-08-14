# Media Asset CMS Engine

A high-performance, secure, and modern digital asset management platform designed to upload, optimize, preview, and dynamically manage media resources. Powered by a Next.js (App Router) frontend and a FastAPI backend with direct AWS S3 integration.

### Deployed Live Links
* **Frontend**: [https://frontend-chi-nine-15.vercel.app/](https://frontend-chi-nine-15.vercel.app/)
* **Backend**: [https://build91-backend.onrender.com](https://build91-backend.onrender.com)

---

## Architecture Diagram

```mermaid
graph TD
    subgraph Client (Next.js Frontend)
        UI[Gallery / Dashboard]
        Compressor[Client-side Optimizer: Canvas & FFmpeg.wasm]
        Uploader[Direct S3 PUT Uploader]
    end

    subgraph Server (FastAPI Backend)
        API[API Gateway routers]
        S3Service[S3 Client / Signer]
    end

    subgraph Cloud Storage (AWS S3)
        BucketImages[(V2Images / Dev Bucket)]
        BucketVideos[(V2Videos / Prod Bucket)]
    end

    %% Client-Server Interaction
    UI -->|1. Request Presigned URL| API
    API -->|2. Generate PUT URL| S3Service
    S3Service -->|3. Signed Upload URL| UI

    %% Direct S3 Upload
    UI -->|4. Compress & Optimize| Compressor
    Compressor -->|5. PUT Object| Uploader
    Uploader -->|6. Direct Upload to S3| CloudStorage[AWS S3 Buckets]
    
    %% S3 Routing
    CloudStorage --> BucketImages
    CloudStorage --> BucketVideos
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

### 3. On-the-Fly Optimization & Compression
* **Images**: Reduces storage and increases load speeds by converting images to the modern `.webp` format and downsizing resolutions on-the-fly using the Canvas API.
* **Videos**: Features a client-side video compressor using `@ffmpeg/ffmpeg` (Wasm-based FFmpeg) which transcodes and optimizes video bitrates directly in the user's browser, bypassing the need for expensive cloud transcoding servers.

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
