import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import multer from "multer";
import type { RequestHandler } from "express";

const uploadDirectory = resolve(process.cwd(), "uploads", "stock-bills");
mkdirSync(uploadDirectory, { recursive: true });

const extensionByMimeType: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (_request, file, callback) => {
      callback(null, `${randomUUID()}${extensionByMimeType[file.mimetype] ?? ".img"}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!extensionByMimeType[file.mimetype]) {
      callback(new Error("Only JPEG, PNG, and WebP bill photos are supported"));
      return;
    }
    callback(null, true);
  },
});

export const uploadStockBillImage: RequestHandler = (request, response, next) => {
  upload.single("billImage")(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      response.status(413).json({ message: "Bill photo must be 5 MB or smaller" });
      return;
    }
    response.status(400).json({
      message: error instanceof Error ? error.message : "Invalid bill photo upload",
    });
  });
};
