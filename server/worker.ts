// Lazy-cached route handlers so Cloudflare Worker script startup stays < 5ms
// (avoids eager evaluation of all 50+ tRPC/Zod/Drizzle modules during 400ms startup validation).
let cachedTrpcBundle: Promise<{
  fetchRequestHandler: typeof import("@trpc/server/adapters/fetch").fetchRequestHandler;
  appRouter: typeof import("./routers").appRouter;
  authenticateClerkOrSession: typeof import("./_core/context").authenticateClerkOrSession;
}> | null = null;

function loadTrpcBundle() {
  if (!cachedTrpcBundle) {
    cachedTrpcBundle = Promise.all([
      import("@trpc/server/adapters/fetch"),
      import("./routers"),
      import("./_core/context"),
    ]).then(([trpcFetch, routersMod, ctxMod]) => ({
      fetchRequestHandler: trpcFetch.fetchRequestHandler,
      appRouter: routersMod.appRouter,
      authenticateClerkOrSession: ctxMod.authenticateClerkOrSession,
    }));
  }
  return cachedTrpcBundle;
}

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    // Attach native D1 & Workers AI bindings if present
    if (env.DB) {
      (globalThis as any).__CF_ENV_DB__ = env.DB;
    }
    if (env.AI) {
      (globalThis as any).__CF_ENV_AI__ = env.AI;
    }
    (globalThis as any).__CF_ENV__ = env;
    (globalThis as any).__CF_WAIT_UNTIL__ =
      ctx && typeof ctx.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined;
    process.env.DISABLE_DEV_AUTH_FALLBACK = "true";
    if (env) {
      for (const key of Object.keys(env)) {
        if (typeof env[key] === "string" && key !== "NODE_ENV") {
          process.env[key] = env[key];
        }
      }
    }

    const url = new URL(request.url);

    // 1. Handle tRPC API Requests (with CORS support for public Waypoint Places Wix Velo / Website embeds)
    if (url.pathname.startsWith("/api/trpc")) {
      const isPublicPlacesRpc = url.pathname.includes("waypointPlaces.");
      const corsHeaders: Record<string, string> = isPublicPlacesRpc
        ? {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization, trpc-accept, x-trpc-source",
          }
        : {};

      if (isPublicPlacesRpc && request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      const { fetchRequestHandler, appRouter, authenticateClerkOrSession } = await loadTrpcBundle();

      const trpcRes = await fetchRequestHandler({
        endpoint: "/api/trpc",
        req: request,
        router: appRouter,
        createContext: async () => {
          let user: any = null;
          try {
            user = await authenticateClerkOrSession(request);
          } catch (e) {
            console.warn("[Worker Auth] Context authentication error:", e);
            user = null;
          }
          return { req: request as any, res: {} as any, user };
        },
      });

      if (!isPublicPlacesRpc) return trpcRes;
      const mergedHeaders = new Headers(trpcRes.headers);
      for (const [k, v] of Object.entries(corsHeaders)) {
        mergedHeaders.set(k, v);
      }
      return new Response(trpcRes.body, {
        status: trpcRes.status,
        statusText: trpcRes.statusText,
        headers: mergedHeaders,
      });
    }

    // 2. Handle Local Dev Login Route (Strictly restricted to localhost; 9060031 / katkins-admin-openid disabled per WAP 1A.1)
    if (url.pathname === "/api/auth/dev-login") {
      const isLocalHost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      if (!isLocalHost) {
        return new Response(JSON.stringify({ error: "Dev login is disabled outside localhost." }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({ error: "Development login account (9060031 / katkins-admin-openid) has no staff access." }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // 2b. Handle Quo (OpenPhone) Webhook Ingestion
    const cleanPath = url.pathname.replace(/\/$/, "");
    if (
      cleanPath === "/api/integrations/quo/webhooks" ||
      cleanPath === "/api/quo/webhook"
    ) {
      const { handleQuoWebhookRequest } = await import("./quoWebhook");
      return await handleQuoWebhookRequest(request);
    }

    // 2c. Handle Myco Webhook Ingestion
    if (cleanPath === "/api/myco/webhook" || cleanPath === "/api/webhooks/myco") {
      const { handleMycoWebhookRequest } = await import("./mycoWebhook");
      return await handleMycoWebhookRequest(request);
    }

    // 2d. Handle Waypoint Places Isolated Public Snapshot & PMTiles Byte-Range Endpoints
    if (cleanPath.startsWith("/api/places/")) {
      const { handleWaypointPlacesWorkerRequest } = await import("./waypointPlacesRoutes");
      const placesRes = await handleWaypointPlacesWorkerRequest(request);
      if (placesRes) return placesRes;
    }

    // 2e. Handle Waypoint Radio Admin Presign & Audio Upload Endpoints
    if (cleanPath === "/api/radio/presign" || cleanPath === "/api/radio/upload") {
      const { handleRadioWorkerRequest } = await import("./radioUpload");
      const radioRes = await handleRadioWorkerRequest(request);
      if (radioRes) return radioRes;
    }

    // 2f. Handle Company Media Library Asset Delivery & Upload Endpoints
    if (cleanPath.startsWith("/api/media/")) {
      const { handleWorkerMediaRequest } = await import("./mediaRoutes");
      const mediaRes = await handleWorkerMediaRequest(request);
      if (mediaRes) return mediaRes;
    }

    // 2g. Handle PG-020 State Complaint Forms Immutable Version File Delivery
    if (cleanPath.startsWith("/api/state-complaint-forms/")) {
      const { handleWorkerStateComplaintFormRequest } = await import("./stateComplaintFormRoutes");
      const scfRes = await handleWorkerStateComplaintFormRequest(request);
      if (scfRes) return scfRes;
    }

    // 3. Handle AssemblyAI Temporary Token Endpoint for First Mate (Strictly active Waypoint staff only)
    if (url.pathname === "/api/first-mate/assembly-token") {
      try {
        const { authenticateClerkOrSession } = await import("./_core/context");
        const { resolveStaffAccess } = await import("./_core/staffAccess");
        const authUser = await authenticateClerkOrSession(request);
        if (!authUser) {
          return new Response(JSON.stringify({ error: "Authentication required" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        }
        const staffAccess = await resolveStaffAccess(authUser);
        if (!staffAccess.isStaff || staffAccess.accountStatus !== "active") {
          return new Response(
            JSON.stringify({ error: "Forbidden: active staff authorization required" }),
            {
              status: 403,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            }
          );
        }

        // Enforce centralized multi-tenant AI & Data Privacy policy BEFORE cloud STT token minting
        const { assertCloudFeaturePermitted } = await import("./services/aiPrivacy/enforcementEngine");
        const { resolveAuthenticatedCompanyId } = await import("./services/aiPrivacy/orgAuth");
        try {
          await assertCloudFeaturePermitted({
            companyId: resolveAuthenticatedCompanyId(authUser),
            featureId: "meeting_transcription",
            capability: "stt",
            providerId: "assemblyai",
            actorUserId: authUser.id,
            actorRole: "staff",
            surface: "staff_crm",
          });
        } catch (policyErr: any) {
          return new Response(
            JSON.stringify({
              error: policyErr?.message || "Cloud meeting transcription is blocked by company AI & Data Privacy policy.",
              code: "LOCAL_ONLY_FAIL_CLOSED",
            }),
            { status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
          );
        }

        const apiKey = process.env.ASSEMBLYAI_API_KEY || (env && env.ASSEMBLYAI_API_KEY);
        const expiresInSeconds = 480;
        if (apiKey) {
          const response = await fetch("https://streaming.assemblyai.com/v3/token", {
            method: "POST",
            headers: {
              Authorization: apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ expires_in_seconds: expiresInSeconds }),
          });
          if (response.ok) {
            const data = (await response.json()) as any;
            return new Response(
              JSON.stringify({ token: data.token, expiresInSeconds, provider: "AssemblyAI" }),
              { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
            );
          }
        }
        return new Response(
          JSON.stringify({
            token: `mock-assemblyai-realtime-token-${Date.now()}`,
            expiresInSeconds,
            provider: "AssemblyAI (Mock)",
          }),
          { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
        );
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: "Failed to generate AssemblyAI token" }),
          { status: 500, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
        );
      }
    }

    // 4. Handle company logo uploads (Strictly company admin / platform owner)
    if (url.pathname === "/api/upload-logo" && request.method === "POST") {
      try {
        const { authenticateClerkOrSession } = await import("./_core/context");
        const { resolveAuthenticatedCompanyId, resolveUserOrgRole } = await import(
          "./services/aiPrivacy/orgAuth"
        );
        const authUser = await authenticateClerkOrSession(request);
        if (!authUser) {
          return new Response(JSON.stringify({ error: "Authentication required" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        }
        const orgRole = resolveUserOrgRole(authUser);
        if (orgRole !== "platform_owner" && orgRole !== "company_admin") {
          return new Response(
            JSON.stringify({ error: "Forbidden: company admin access required to upload company logo" }),
            {
              status: 403,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            }
          );
        }

        const formData = await request.formData();
        const file = (formData.get("file") || formData.get("logo") || formData.get("image")) as File | null;
        if (!file) {
          return new Response(JSON.stringify({ error: "No logo file provided" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        const MAX_LOGO_BYTES = 4 * 1024 * 1024;
        if (file.size > MAX_LOGO_BYTES) {
          return new Response(JSON.stringify({ error: "Logo file exceeds 4 MB limit" }), {
            status: 413,
            headers: { "Content-Type": "application/json" },
          });
        }
        const ext = (file.name?.split(".").pop() || "").toLowerCase();
        const allowedLogoExts = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
        const allowedLogoMimes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
        const mimeType = (file.type || "").toLowerCase();
        if (ext === "svg" || mimeType.includes("svg")) {
          return new Response(
            JSON.stringify({ error: "SVG uploads are blocked for security. Please upload PNG, JPG, WEBP, or GIF." }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
        const safeExt = allowedLogoExts.has(ext) ? ext : "";
        if (!safeExt && !allowedLogoMimes.has(mimeType)) {
          return new Response(JSON.stringify({ error: "Only PNG, JPG, WEBP, or GIF logos are accepted" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        const arrayBuf = await file.arrayBuffer();
        if (arrayBuf.byteLength > MAX_LOGO_BYTES) {
          return new Response(JSON.stringify({ error: "Logo file exceeds 4 MB limit" }), {
            status: 413,
            headers: { "Content-Type": "application/json" },
          });
        }
        const buffer = Buffer.from(arrayBuf);
        const companyId = resolveAuthenticatedCompanyId(authUser);
        const finalExt = safeExt || "png";
        const finalMime = allowedLogoMimes.has(mimeType) ? mimeType : "image/png";
        const key = `company-logos/${companyId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${finalExt}`;
        try {
          const { storagePut } = await import("./storage");
          const { url: storageUrl } = await storagePut(key, buffer, finalMime);
          return new Response(JSON.stringify({ url: storageUrl, logoUrl: storageUrl, companyId }), {
            status: 200,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        } catch (r2Err: any) {
          console.warn("[Worker LogoUpload] storagePut failed, falling back to base64 Data URL:", r2Err);
          const dataUrl = `data:${finalMime};base64,${buffer.toString("base64")}`;
          return new Response(JSON.stringify({ url: dataUrl, logoUrl: dataUrl, companyId }), {
            status: 200,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        }
      } catch (err: any) {
        console.error("[Worker LogoUpload Error]", err);
        return new Response(JSON.stringify({ error: "Failed to process logo upload" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    // 4a. Handle image uploads for BrainDump & Tasks (Strictly active Waypoint staff only)
    if (url.pathname === "/api/images/upload" && request.method === "POST") {
      try {
        const { authenticateClerkOrSession } = await import("./_core/context");
        const { resolveStaffAccess } = await import("./_core/staffAccess");
        const authUser = await authenticateClerkOrSession(request);
        if (!authUser) {
          return new Response(JSON.stringify({ error: "Authentication required" }), {
            status: 401,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        }
        const staffAccess = await resolveStaffAccess(authUser);
        if (!staffAccess.isStaff || staffAccess.accountStatus !== "active") {
          return new Response(
            JSON.stringify({ error: "Forbidden: staff authorization required to upload internal images" }),
            {
              status: 403,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            }
          );
        }

        const formData = await request.formData();
        const file = formData.get("image") as File | null;
        if (!file) {
          return new Response(JSON.stringify({ error: "No image file provided" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }
        const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
        if (file.size > MAX_IMAGE_BYTES) {
          return new Response(JSON.stringify({ error: "Image file exceeds 10 MB limit" }), {
            status: 413,
            headers: { "Content-Type": "application/json" }
          });
        }
        const ext = (file.name?.split(".").pop() || "").toLowerCase();
        const allowedImageExts = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
        const allowedImageMimes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
        const safeExt = allowedImageExts.has(ext) ? ext : "";
        const mimeType = file.type || "";
        if (!safeExt && !allowedImageMimes.has(mimeType.toLowerCase())) {
          return new Response(JSON.stringify({ error: "Only PNG, JPG, WEBP, or GIF images are accepted" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }
        const arrayBuf = await file.arrayBuffer();
        if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
          return new Response(JSON.stringify({ error: "Image file exceeds 10 MB limit" }), {
            status: 413,
            headers: { "Content-Type": "application/json" }
          });
        }
        const buffer = Buffer.from(arrayBuf);
        const finalExt = safeExt || "png";
        const key = `braindump-images/${Date.now()}_${Math.random().toString(36).slice(2)}.${finalExt}`;
        try {
          const { storagePut } = await import("./storage");
          const { url: storageUrl } = await storagePut(key, buffer, mimeType || "image/png");
          return new Response(JSON.stringify({ url: storageUrl }), {
            status: 200,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
          });
        } catch (r2Err: any) {
          console.warn("[Worker ImageUpload] R2 storagePut failed, falling back to base64 Data URL:", r2Err);
          const base64 = buffer.toString("base64");
          const fallbackMime = allowedImageMimes.has(mimeType.toLowerCase()) ? mimeType : "image/png";
          const dataUrl = `data:${fallbackMime};base64,${base64}`;
          return new Response(JSON.stringify({ url: dataUrl }), {
            status: 200,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
          });
        }
      } catch (err: any) {
        console.error("[Worker ImageUpload Error]", err);
        return new Response(JSON.stringify({ error: "Failed to process image upload" }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    // 4b. Handle file presign endpoints for Cloudflare Worker (Authenticated & Ownership/RBAC Enforced)
    if (
      (url.pathname === "/api/files/iep-presign" || url.pathname === "/api/files/presign") &&
      request.method === "POST"
    ) {
      try {
        const body = (await request.json().catch(() => ({}))) as any;
        const { authorizeFileUploadRequest } = await import("./fileUpload");
        const targetContactId = body?.clientId
          ? Number(body.clientId)
          : body?.studentContactId
          ? Number(body.studentContactId)
          : null;
        const auth = await authorizeFileUploadRequest(request, {}, { targetContactId });
        if (auth.status !== 200) {
          return new Response(JSON.stringify({ error: auth.message || "Unauthorized" }), {
            status: auth.status,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          });
        }

        const fileName = body.fileName;
        const fileSize = Number(body.fileSize || 0);
        if (!fileName || typeof fileName !== "string") {
          return new Response(JSON.stringify({ error: "fileName is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const isIepPresign = url.pathname === "/api/files/iep-presign";
        const ext = fileName.toLowerCase().split(".").pop() || "";
        if (isIepPresign) {
          const allowed = ["pdf", "doc", "docx", "png", "jpg", "jpeg"];
          if (!allowed.includes(ext)) {
            return new Response(
              JSON.stringify({ error: "Only PDF, DOC, DOCX, or image files are accepted." }),
              { status: 400, headers: { "Content-Type": "application/json" } }
            );
          }
          if (fileSize > 100 * 1024 * 1024) {
            return new Response(JSON.stringify({ error: "File size exceeds 100MB limit." }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }
        } else {
          if (ext !== "pdf") {
            return new Response(JSON.stringify({ error: "Only PDF files are accepted." }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }
          if (fileSize > 1024 * 1024 * 1024) {
            return new Response(JSON.stringify({ error: "File size exceeds 1GB limit." }), {
              status: 400,
              headers: { "Content-Type": "application/json" },
            });
          }
        }

        const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
        const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const prefix = isIepPresign ? "iep-documents" : "client-files";
        const fileKey =
          !isIepPresign && body?.scanSessionId && targetContactId
            ? `client-files/student-${targetContactId}/${String(body.scanSessionId).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)}_${sanitizedName}`
            : `${prefix}/${Date.now()}_${hash}_${sanitizedName}`;
        const mimeMap: Record<string, string> = {
          pdf: "application/pdf",
          doc: "application/msword",
          docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          png: "image/png",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
        };
        const mimeType = mimeMap[ext] || "application/octet-stream";
        const { getR2SignedUploadUrl } = await import("./_core/r2Client");
        const uploadUrl = await getR2SignedUploadUrl(fileKey, mimeType);
        return new Response(
          JSON.stringify({
            uploadUrl,
            fileKey,
            fileUrl: `/storage/${fileKey}`,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          }
        );
      } catch (err: any) {
        console.error("[Worker Presign Error]", err);
        return new Response(
          JSON.stringify({ error: "Failed to generate upload URL" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          }
        );
      }
    }

    // 4b-bis. Handle Parent Portal Camera Scanner chunked upload, completion, OCR self-chain & file confirmation
    if (
      cleanPath === "/api/files/scan-upload/chunk" ||
      cleanPath === "/api/files/scan-upload/complete" ||
      cleanPath === "/api/files/confirm" ||
      cleanPath === "/api/internal/scan-ocr/step"
    ) {
      try {
        const { handleScanUploadWorkerRequest } = await import("./fileUpload");
        const scanRes = await handleScanUploadWorkerRequest(request);
        if (scanRes) return scanRes;
      } catch (scanRouteErr: any) {
        console.error("[Worker ScanUpload Route Error]", scanRouteErr);
        return new Response(
          JSON.stringify({
            error: scanRouteErr?.message || "Scan upload handler error",
          }),
          {
            status: 500,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          }
        );
      }
    }

    // 4c. Handle Authenticated Outbound Local AI Pull-Worker Protocol (`/api/rre-worker/*`)
    if (url.pathname.startsWith("/api/rre-worker/")) {
      const { handleRreWorkerRequest } = await import("./routers/rreWorker");
      return await handleRreWorkerRequest(request);
    }

    // 5. Handle Storage requests (Strictly Authenticated, RBAC & Ownership Enforced)
    if (url.pathname.startsWith("/storage/")) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204 });
      }

      try {
        const key = decodeURIComponent(url.pathname.replace(/^\/storage\//, ""));
        const { authorizeStorageKeyAccess } = await import("./_core/storageProxy");
        const authResult = await authorizeStorageKeyAccess(request, {}, key);
        if (authResult.status !== 200) {
          return new Response(
            JSON.stringify({ error: authResult.message || "Access denied" }),
            {
              status: authResult.status,
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
              },
            }
          );
        }

        const isRadioAudio = key.startsWith("Waypoint Radio/");

        // 0. Fast Edge CDN path for bundled Waypoint Radio static audio assets (native 200/206 streaming, 0 D1 reads)
        if (isRadioAudio && env.ASSETS) {
          try {
            const encodedAssetPath =
              "/radio-audio/" +
              key
                .split("/")
                .map((seg) => encodeURIComponent(seg))
                .join("/");
            const assetReq = new Request(new URL(encodedAssetPath, request.url), request);
            const assetRes = await env.ASSETS.fetch(assetReq);
            const assetCt = (assetRes.headers.get("content-type") || "").toLowerCase();
            if (
              (assetRes.status === 200 || assetRes.status === 206) &&
              !assetCt.includes("text/html")
            ) {
              const outHeaders = new Headers(assetRes.headers);
              outHeaders.set("Cache-Control", "private, max-age=3600");
              outHeaders.set("Vary", "Cookie, Authorization");
              if (!outHeaders.has("Accept-Ranges")) {
                outHeaders.set("Accept-Ranges", "bytes");
              }
              return new Response(assetRes.body, {
                status: assetRes.status,
                statusText: assetRes.statusText,
                headers: outHeaders,
              });
            }
          } catch (assetErr) {
            console.warn("[Worker Storage Radio Asset Lookup Error]", assetErr);
          }
        }

        // First: Check Cloudflare D1 file_blobs
        if (env.DB) {
          try {
            const row = (await env.DB.prepare(
              "SELECT mime_type, base64_data FROM file_blobs WHERE key = ?"
            ).bind(key).first()) as { mime_type?: string; base64_data?: string } | null;

            if (row && row.base64_data) {
              const binStr = atob(row.base64_data);
              const bytes = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i++) {
                bytes[i] = binStr.charCodeAt(i);
              }
              return new Response(bytes, {
                status: 200,
                headers: {
                  "Content-Type": row.mime_type || "application/pdf",
                  ...(String(row.mime_type || "application/pdf").includes("pdf")
                    ? { "Content-Disposition": "inline" }
                    : {}),
                  "Cache-Control": isRadioAudio ? "private, max-age=3600" : "private, no-store",
                  "Vary": "Cookie, Authorization",
                },
              });
            }
          } catch (d1Err) {
            console.warn("[Worker Storage D1 Lookup Error]", d1Err);
          }

          // First-b: Stream chunked Vault Scanned PDFs stored in D1 `vault_file_chunks`
          // Streams 2 chunks (~1 MB raw) per D1 pull so 15–60 MB PDFs use ~2 MB Worker RAM and never hit D1's query limit!
          try {
            const metaRow = (await env.DB.prepare(
              "SELECT COUNT(*) AS cnt, MAX(mime_type) AS mime_type, MAX(total_bytes) AS total_bytes FROM vault_file_chunks WHERE file_key = ?"
            )
              .bind(key)
              .first()) as { cnt?: number; mime_type?: string; total_bytes?: number } | null;

            const chunkCount = Number(metaRow?.cnt || 0);
            if (chunkCount > 0) {
              const ct = String(metaRow?.mime_type || "application/pdf");
              const totalBytes = Number(metaRow?.total_bytes || 0);
              const baseHeaders: Record<string, string> = {
                "Content-Type": ct,
                ...(ct.includes("pdf") ? { "Content-Disposition": "inline" } : {}),
                "Cache-Control": "private, no-store",
                "Vary": "Cookie, Authorization",
                "X-Waypoint-Storage": "d1_vault_file_chunks",
              };

              if (request.method === "HEAD") {
                return new Response(null, {
                  status: 200,
                  headers: totalBytes > 0 ? { ...baseHeaders, "Content-Length": String(totalBytes) } : baseHeaders,
                });
              }

              let nextIdx = 0;
              const CHUNKS_PER_PULL = 2;
              const stream = new ReadableStream<Uint8Array>({
                async pull(controller) {
                  try {
                    if (nextIdx >= chunkCount) {
                      controller.close();
                      return;
                    }
                    const endIdx = Math.min(chunkCount, nextIdx + CHUNKS_PER_PULL);
                    const chunkRes = await env.DB.prepare(
                      "SELECT chunk_index, data_b64 FROM vault_file_chunks WHERE file_key = ? AND chunk_index >= ? AND chunk_index < ? ORDER BY chunk_index ASC"
                    )
                      .bind(key, nextIdx, endIdx)
                      .all();
                    const rows = Array.isArray(chunkRes?.results) ? chunkRes.results : [];
                    nextIdx = endIdx;
                    if (rows.length === 0) {
                      controller.close();
                      return;
                    }
                    for (const row of rows) {
                      const decoded = Buffer.from(String((row as any).data_b64 || ""), "base64");
                      if (decoded.length > 0) {
                        controller.enqueue(new Uint8Array(decoded));
                      }
                    }
                    if (nextIdx >= chunkCount) {
                      controller.close();
                    }
                  } catch (streamErr) {
                    controller.error(streamErr);
                  }
                },
              });

              return new Response(stream, {
                status: 200,
                headers: baseHeaders,
              });
            }
          } catch (vcErr) {
            console.warn("[Worker Storage Vault Chunk Lookup Error]", vcErr);
          }

          // Second: Check chunked Waypoint Radio audio stored in D1 radio_audio_chunks (range-sliced for large files)
          try {
            const metaRow = (await env.DB.prepare(
              "SELECT total_chunks, mime_type, total_bytes, LENGTH(data_b64) AS first_b64_len FROM radio_audio_chunks WHERE file_key = ? AND chunk_index = 0 LIMIT 1"
            )
              .bind(key)
              .first()) as {
              total_chunks?: number;
              mime_type?: string;
              total_bytes?: number;
              first_b64_len?: number;
            } | null;

            if (metaRow && Number(metaRow.total_bytes || 0) > 0) {
              const totalLen = Number(metaRow.total_bytes);
              const totalChunks = Math.max(1, Number(metaRow.total_chunks || 1));
              const mimeType = String(metaRow.mime_type || "audio/mpeg");
              const chunkSizeBytes =
                totalChunks === 1
                  ? totalLen
                  : Math.floor((Number(metaRow.first_b64_len || 0) * 3) / 4);

              const baseHeaders: Record<string, string> = {
                "Content-Type": mimeType,
                "Accept-Ranges": "bytes",
                "Cache-Control": "private, max-age=3600",
                "Vary": "Cookie, Authorization",
              };

              if (request.method === "HEAD") {
                return new Response(null, {
                  status: 200,
                  headers: { ...baseHeaders, "Content-Length": String(totalLen) },
                });
              }

              // Default range window capped at 2MB so large D1-uploaded songs never exceed D1's single-query response limit
              const MAX_D1_WINDOW = 2 * 1024 * 1024;
              const rangeHeader = request.headers.get("range");
              let start = 0;
              let end = totalLen - 1;
              let isPartial = false;

              if (rangeHeader && rangeHeader.startsWith("bytes=")) {
                const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
                if (match) {
                  start = match[1] ? parseInt(match[1], 10) : 0;
                  const reqEnd = match[2] ? Math.min(totalLen - 1, parseInt(match[2], 10)) : totalLen - 1;
                  end = Math.min(reqEnd, start + MAX_D1_WINDOW - 1);
                  isPartial = true;
                }
              } else if (totalLen > MAX_D1_WINDOW) {
                end = MAX_D1_WINDOW - 1;
                isPartial = true;
              }

              if (start >= totalLen || start > end) {
                return new Response("Range Not Satisfiable", {
                  status: 416,
                  headers: { ...baseHeaders, "Content-Range": `bytes */${totalLen}` },
                });
              }

              const startChunk = chunkSizeBytes > 0 ? Math.floor(start / chunkSizeBytes) : 0;
              const endChunk =
                chunkSizeBytes > 0
                  ? Math.min(totalChunks - 1, Math.floor(end / chunkSizeBytes))
                  : totalChunks - 1;

              const chunkRes = await env.DB.prepare(
                "SELECT chunk_index, data_b64 FROM radio_audio_chunks WHERE file_key = ? AND chunk_index >= ? AND chunk_index <= ? ORDER BY chunk_index ASC"
              )
                .bind(key, startChunk, endChunk)
                .all();
              const chunks = Array.isArray(chunkRes?.results) ? chunkRes.results : [];
              if (chunks.length > 0) {
                const combined = Buffer.concat(
                  chunks.map((c: any) => Buffer.from(String(c.data_b64 || ""), "base64"))
                );
                const sliceOffset = Math.max(0, start - startChunk * chunkSizeBytes);
                const sliceLen = end - start + 1;
                const payload = combined.subarray(sliceOffset, sliceOffset + sliceLen);

                return new Response(payload, {
                  status: isPartial ? 206 : 200,
                  headers: isPartial
                    ? {
                        ...baseHeaders,
                        "Content-Range": `bytes ${start}-${start + payload.length - 1}/${totalLen}`,
                        "Content-Length": String(payload.length),
                      }
                    : {
                        ...baseHeaders,
                        "Content-Length": String(payload.length),
                      },
                });
              }
            }
          } catch (chunkErr) {
            console.warn("[Worker Storage Radio Chunk Lookup Error]", chunkErr);
          }
        }

        // Third: Fall back to R2 signed URL (short-lived, private no-store redirect)
        const { getR2SignedDownloadUrl } = await import("./_core/r2Client");
        const signedUrl = await getR2SignedDownloadUrl(key, 300);
        return new Response(null, {
          status: 307,
          headers: {
            Location: signedUrl,
            "Cache-Control": "private, no-store",
            "Vary": "Cookie, Authorization",
          },
        });
      } catch (err: any) {
        console.error("[Worker Storage Error]", err);
        return new Response("Storage error", { status: 500 });
      }
    }

    // 6. Handle favicon requests gracefully
    if (url.pathname === "/favicon.ico") {
      return new Response(null, { status: 204 });
    }

    // 4. Fall back to asset handling / single-page application routing
    try {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status === 404 && !url.pathname.includes(".")) {
        // SPA fallback: serve index.html for client-side routes
        return await env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
      }
      return assetResponse;
    } catch (err) {
      return new Response(null, { status: 404 });
    }
  },

  async scheduled(event: any, env: any, ctx: any): Promise<void> {
    if (env?.DB) {
      (globalThis as any).__CF_ENV_DB__ = env.DB;
    }
    if (env?.AI) {
      (globalThis as any).__CF_ENV_AI__ = env.AI;
    }
    (globalThis as any).__CF_ENV__ = env;
    (globalThis as any).__CF_WAIT_UNTIL__ =
      ctx && typeof ctx.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined;
    process.env.DISABLE_DEV_AUTH_FALLBACK = "true";
    if (env) {
      for (const key of Object.keys(env)) {
        if (typeof env[key] === "string" && key !== "NODE_ENV") {
          process.env[key] = env[key];
        }
      }
    }

    const work = async () => {
      try {
        const scheduledTime = event?.scheduledTime ? new Date(event.scheduledTime) : new Date();
        const db = await import("./db");
        await db.evaluateScheduledTimeTriggers({ now: scheduledTime });
        await db.processDueAutomationJobs({
          now: scheduledTime,
          workerId: `cf-cron-${scheduledTime.getTime()}`,
        });
        const rrePipeline = await import("./services/rrePipeline");
        await rrePipeline.runBlueprintCallSafetyNetScan({
          nowMs: scheduledTime.getTime(),
          executeCloudStepsImmediately: false,
        });
        await rrePipeline.processRreCloudQueueTick({
          workerId: `cf-rre-cron-${scheduledTime.getTime()}`,
          maxSteps: 6,
          nowMs: scheduledTime.getTime(),
        });
        const { processPendingVaultScanOcrJobs } = await import(
          "./services/searchablePdfOcrService"
        );
        await processPendingVaultScanOcrJobs(2, 6, 16);
        const { runScheduledWaypointPlacesRefresh } = await import(
          "./services/waypointPlacesDataEngine"
        );
        await runScheduledWaypointPlacesRefresh({
          sourceId: "all",
          forceDue: false,
          allowLiveFetch: true,
          triggeredBy: `Cloudflare Worker Cron (${event?.cron || "0 3 * * *"})`,
        });
      } catch (err) {
        console.error("[Worker Scheduled Automations Error]", err);
      }
    };

    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(work());
    } else {
      await work();
    }
  },
};
