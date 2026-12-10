import type { DocumentLayout, PaperSpec } from "@/packages/layout-core/src";
import { setJpegDpi, setPngDpi } from "@/lib/image-density";

export type RasterFormat = "png" | "jpg";
export type ExportFormat = RasterFormat | "pdf";

export type ExportResult = {
  blob: Blob;
  extension: ExportFormat;
  mimeType: string;
  width: number;
  height: number;
  quality?: number;
  dpi: number;
  scale: number;
  metLimit: boolean;
};

type SourcePair = {
  front: CanvasImageSource | null;
  back: CanvasImageSource | null;
};

const MAX_CANVAS_DIMENSION = 8192;
const MIN_RENDER_SCALE = 0.16;

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("浏览器无法生成该格式的文件。"));
      },
      mimeType,
      quality,
    );
  });
}

function drawPlaceholder(
  context: CanvasRenderingContext2D,
  rect: { x: number; y: number; width: number; height: number },
  scale: number,
  label: string,
) {
  const x = rect.x * scale;
  const y = rect.y * scale;
  const width = rect.width * scale;
  const height = rect.height * scale;
  context.fillStyle = "#f3f1eb";
  context.fillRect(x, y, width, height);
  context.strokeStyle = "#c7c3b8";
  context.lineWidth = Math.max(1, scale * 2);
  context.setLineDash([Math.max(5, scale * 10), Math.max(4, scale * 7)]);
  context.strokeRect(x, y, width, height);
  context.setLineDash([]);
  context.fillStyle = "#77746b";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `600 ${Math.max(12, Math.min(width / 12, 32))}px sans-serif`;
  context.fillText(label, x + width / 2, y + height / 2);
}

export function renderDocumentCanvas(input: {
  layout: DocumentLayout;
  sources: SourcePair;
  scale?: number;
  showPlaceholders?: boolean;
}): HTMLCanvasElement {
  const scale = input.scale ?? 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(input.layout.page.width * scale));
  canvas.height = Math.max(1, Math.round(input.layout.page.height * scale));
  const context = canvas.getContext("2d");

  if (!context) throw new Error("当前浏览器不支持 Canvas。请更换浏览器后重试。");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  const drawSide = (
    source: CanvasImageSource | null,
    rect: DocumentLayout["front"],
    label: string,
  ) => {
    if (source) {
      context.drawImage(
        source,
        rect.x * scale,
        rect.y * scale,
        rect.width * scale,
        rect.height * scale,
      );
    } else if (input.showPlaceholders) {
      drawPlaceholder(context, rect, scale, label);
    }
  };

  drawSide(input.sources.front, input.layout.front, "证件正面");
  drawSide(input.sources.back, input.layout.back, "证件背面");
  return canvas;
}

async function encodeJpegWithinLimit(
  canvas: HTMLCanvasElement,
  maxBytes?: number,
): Promise<{ blob: Blob; quality: number; metLimit: boolean }> {
  const full = await canvasToBlob(canvas, "image/jpeg", 0.94);
  if (!maxBytes || full.size <= maxBytes) {
    return { blob: full, quality: 0.94, metLimit: true };
  }

  let low = 0.34;
  let high = 0.94;
  let best: { blob: Blob; quality: number } | undefined;
  let smallest = await canvasToBlob(canvas, "image/jpeg", low);

  if (smallest.size <= maxBytes) best = { blob: smallest, quality: low };

  for (let index = 0; index < 8; index += 1) {
    const quality = (low + high) / 2;
    const blob = await canvasToBlob(canvas, "image/jpeg", quality);

    if (blob.size <= maxBytes) {
      best = { blob, quality };
      low = quality;
    } else {
      smallest = blob.size < smallest.size ? blob : smallest;
      high = quality;
    }
  }

  return best
    ? { ...best, metLimit: true }
    : { blob: smallest, quality: 0.34, metLimit: false };
}

async function exportRaster(input: {
  layout: DocumentLayout;
  sources: SourcePair;
  format: RasterFormat;
  dpi: number;
  maxBytes?: number;
}): Promise<ExportResult> {
  const largestDimension = Math.max(input.layout.page.width, input.layout.page.height);
  let scale = Math.min(1, MAX_CANVAS_DIMENSION / largestDimension);
  let latest: ExportResult | undefined;

  for (let attempt = 0; attempt < 12 && scale >= MIN_RENDER_SCALE; attempt += 1) {
    const canvas = renderDocumentCanvas({
      layout: input.layout,
      sources: input.sources,
      scale,
    });

    if (input.format === "jpg") {
      const encoded = await encodeJpegWithinLimit(
        canvas,
        input.maxBytes ? Math.max(1, input.maxBytes - 64) : undefined,
      );
      const effectiveDpi = input.dpi * scale;
      const bytes = setJpegDpi(
        new Uint8Array(await encoded.blob.arrayBuffer()),
        effectiveDpi,
      );
      const jpegBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      const blob = new Blob([jpegBuffer], { type: "image/jpeg" });
      latest = {
        blob,
        extension: "jpg",
        mimeType: "image/jpeg",
        width: canvas.width,
        height: canvas.height,
        quality: encoded.quality,
        dpi: effectiveDpi,
        scale,
        metLimit: encoded.metLimit && (!input.maxBytes || blob.size <= input.maxBytes),
      };
    } else {
      const rawBlob = await canvasToBlob(canvas, "image/png");
      const effectiveDpi = input.dpi * scale;
      const bytes = setPngDpi(
        new Uint8Array(await rawBlob.arrayBuffer()),
        effectiveDpi,
      );
      const pngBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      const blob = new Blob([pngBuffer], { type: "image/png" });
      latest = {
        blob,
        extension: "png",
        mimeType: "image/png",
        width: canvas.width,
        height: canvas.height,
        dpi: effectiveDpi,
        scale,
        metLimit: !input.maxBytes || blob.size <= input.maxBytes,
      };
    }

    if (latest.metLimit || !input.maxBytes) return latest;
    scale *= 0.82;
  }

  if (!latest) throw new Error("无法生成导出文件。请检查页面尺寸设置。");
  return latest;
}

async function exportPdf(input: {
  layout: DocumentLayout;
  paper: PaperSpec;
  sources: SourcePair;
  maxBytes?: number;
}): Promise<ExportResult> {
  const overheadAllowance = input.maxBytes
    ? Math.min(32 * 1024, Math.round(input.maxBytes * 0.08))
    : undefined;
  const imageLimit = input.maxBytes
    ? Math.max(12 * 1024, input.maxBytes - (overheadAllowance ?? 0))
    : undefined;
  const raster = await exportRaster({
    layout: input.layout,
    sources: input.sources,
    format: "jpg",
    dpi: input.paper.dpi,
    maxBytes: imageLimit,
  });
  const { jsPDF } = await import("jspdf");
  const orientation = input.paper.widthMm > input.paper.heightMm ? "landscape" : "portrait";
  const document = new jsPDF({
    orientation,
    unit: "mm",
    format: [input.paper.widthMm, input.paper.heightMm],
    compress: true,
  });
  document.addImage(
    new Uint8Array(await raster.blob.arrayBuffer()),
    "JPEG",
    0,
    0,
    input.paper.widthMm,
    input.paper.heightMm,
    undefined,
    "FAST",
  );
  const blob = document.output("blob");

  return {
    blob,
    extension: "pdf",
    mimeType: "application/pdf",
    width: raster.width,
    height: raster.height,
    quality: raster.quality,
    dpi: raster.dpi,
    scale: raster.scale,
    metLimit: !input.maxBytes || blob.size <= input.maxBytes,
  };
}

export async function exportDocument(input: {
  layout: DocumentLayout;
  paper: PaperSpec;
  sources: SourcePair;
  format: ExportFormat;
  maxBytes?: number;
}): Promise<ExportResult> {
  if (!input.sources.front || !input.sources.back) {
    throw new Error("请先添加证件正面和背面图片。" );
  }

  if (input.format === "pdf") return exportPdf(input);
  if (input.format === "jpg" || input.format === "png") {
    return exportRaster({
      layout: input.layout,
      sources: input.sources,
      format: input.format,
      maxBytes: input.maxBytes,
      dpi: input.paper.dpi,
    });
  }
  throw new Error("不支持的导出格式。" );
}

export function downloadExport(result: ExportResult, baseName = "证件正反面") {
  const url = URL.createObjectURL(result.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${baseName}.${result.extension}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
