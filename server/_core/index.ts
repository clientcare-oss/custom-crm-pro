import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { registerFileUploadRoutes } from "../fileUpload";
import { registerStripeRoutes } from "../stripe";
import { registerQuoWebhookRoutes } from "../quoWebhook";
import { registerClerkWebhookRoutes } from "../clerkWebhook";
import { registerRestApiRoutes } from "../restApi";
import { registerRreWorkerRoutes } from "../routers/rreWorker";
import { registerVoiceUploadRoutes } from "../voiceUpload";
import { registerImageUploadRoutes } from "../imageUpload";
import { registerMediaLibraryRoutes } from "../mediaRoutes";
import { registerStateComplaintFormRoutes } from "../stateComplaintFormRoutes";
import { registerVoyageWebhookRoutes } from "../voyageWebhook";
import { registerMycoWebhookRoutes } from "../mycoWebhook";
import { registerWaypointPlacesRoutes } from "../waypointPlacesRoutes";
import { registerRadioUploadRoutes } from "../radioUpload";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Stripe webhook must be registered BEFORE body parsers
  registerStripeRoutes(app);
  // Quo (OpenPhone) webhook — also before body parsers for raw body access
  registerQuoWebhookRoutes(app);
  // Clerk webhook — before body parsers for raw body signature verification
  registerClerkWebhookRoutes(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerFileUploadRoutes(app);
  registerVoiceUploadRoutes(app);
  registerImageUploadRoutes(app);
  registerMediaLibraryRoutes(app);
  registerStateComplaintFormRoutes(app);
  registerVoyageWebhookRoutes(app);
  registerMycoWebhookRoutes(app);
  registerWaypointPlacesRoutes(app);
  registerRadioUploadRoutes(app);
  registerRestApiRoutes(app);
  registerRreWorkerRoutes(app);
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite unless explicitly in production
  if (process.env.NODE_ENV !== "production") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${port}/ (and http://0.0.0.0:${port}/)`);
    if (process.env.VITEST !== "true") {
      void import("../services/waypointPlacesDataEngine")
        .then((m) => m.startWaypointPlacesBackgroundScheduler())
        .catch((err) => console.warn("[Waypoint Places Scheduler] Startup warning:", err));
      const schedulerInterval = setInterval(async () => {
        try {
          const db = await import("../db");
          await db.evaluateScheduledTimeTriggers();
          await db.processDueAutomationJobs({ workerId: `node-bg-${process.pid}` });
          const rrePipeline = await import("../services/rrePipeline");
          await rrePipeline.runBlueprintCallSafetyNetScan({ executeCloudStepsImmediately: false });
          await rrePipeline.processRreCloudQueueTick({
            workerId: `node-rre-${process.pid}`,
            maxSteps: 4,
          });
          const { processPendingVaultScanOcrJobs } = await import(
            "../services/searchablePdfOcrService"
          );
          await processPendingVaultScanOcrJobs(2, 6);
        } catch (err) {
          console.warn("[Background Automation Worker] Tick error:", err);
        }
      }, 60_000);
      schedulerInterval.unref?.();
    }
  });
}

startServer().catch(console.error);
