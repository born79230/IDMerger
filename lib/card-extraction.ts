import type { PhysicalCardSpec } from "@/packages/layout-core/src";

export type Point = {
  x: number;
  y: number;
};

export type DetectionResult = {
  points: [Point, Point, Point, Point];
  confidence: number;
  detected: boolean;
};

export type ExtractedCard = {
  image: HTMLImageElement;
  url: string;
  width: number;
  height: number;
};

type CvApi = typeof import("@techstark/opencv-js") & Record<string, unknown>;

declare global {
  interface Window {
    cv?: CvApi | Promise<CvApi>;
  }
}

let openCvPromise: Promise<CvApi> | null = null;

const DEFAULT_CORNERS: [Point, Point, Point, Point] = [
  { x: 0.07, y: 0.08 },
  { x: 0.93, y: 0.08 },
  { x: 0.93, y: 0.92 },
  { x: 0.07, y: 0.92 },
];

function waitForRuntime(candidate: CvApi | Promise<CvApi>): Promise<CvApi> {
  if (typeof (candidate as Promise<CvApi>).then === "function") {
    return candidate as Promise<CvApi>;
  }

  const api = candidate as CvApi & {
    Mat?: unknown;
    onRuntimeInitialized?: () => void;
  };
  if (api.Mat) return Promise.resolve(api);

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error("证件识别引擎加载超时，请重试。")),
      20000,
    );
    api.onRuntimeInitialized = () => {
      window.clearTimeout(timeout);
      resolve(api);
    };
  });
}

export function getOpenCv(): Promise<CvApi> {
  if (openCvPromise) return openCvPromise;

  openCvPromise = new Promise<CvApi>((resolve, reject) => {
    const fail = (message: string) => {
      openCvPromise = null;
      reject(new Error(message));
    };

    const finish = () => {
      if (!window.cv) {
        fail("证件识别引擎未能启动，请刷新页面重试。");
        return;
      }
      waitForRuntime(window.cv).then(resolve, (error) => {
        openCvPromise = null;
        reject(error);
      });
    };

    if (window.cv) {
      finish();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>("script[data-opencv]");
    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener(
        "error",
        () => fail("证件识别引擎加载失败，请检查网络后重试。"),
        { once: true },
      );
      return;
    }

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    const script = document.createElement("script");
    script.src = `${basePath}/vendor/opencv.js`;
    script.async = true;
    script.dataset.opencv = "true";
    script.addEventListener("load", finish, { once: true });
    script.addEventListener(
      "error",
      () => fail("证件识别引擎加载失败，请刷新页面重试。"),
      { once: true },
    );
    document.head.appendChild(script);
  });

  return openCvPromise;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function orderCorners(points: Point[]): [Point, Point, Point, Point] {
  if (points.length !== 4) throw new Error("需要四个证件角点。");
  const cx = points.reduce((sum, p) => sum + p.x, 0) / 4;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / 4;

  // Sort clockwise around centroid in screen coordinates (+y down).
  const sorted = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );

  let topLeftIndex = 0;
  let minSum = sorted[0].x + sorted[0].y;
  for (let i = 1; i < 4; i += 1) {
    const sum = sorted[i].x + sorted[i].y;
    if (sum < minSum) {
      minSum = sum;
      topLeftIndex = i;
    }
  }

  return [
    sorted[topLeftIndex],
    sorted[(topLeftIndex + 1) % 4],
    sorted[(topLeftIndex + 2) % 4],
    sorted[(topLeftIndex + 3) % 4],
  ];
}

function makeWorkingCanvas(image: HTMLImageElement, maxDimension: number) {
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持图片抠图。" );
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, scale };
}

export async function detectCardCorners(
  image: HTMLImageElement,
  physicalCard: PhysicalCardSpec,
): Promise<DetectionResult> {
  const cv = (await getOpenCv()) as Record<string, any>;
  const { canvas } = makeWorkingCanvas(image, 1000);
  const source = cv.imread(canvas);
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  const closed = new cv.Mat();
  const hierarchy = new cv.Mat();
  const contours = new cv.MatVector();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));

  try {
    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    cv.Canny(blurred, edges, 45, 135);
    cv.morphologyEx(edges, closed, cv.MORPH_CLOSE, kernel);
    cv.dilate(closed, closed, kernel);
    cv.findContours(closed, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    const imageArea = canvas.width * canvas.height;
    const targetRatio = Math.max(physicalCard.widthMm, physicalCard.heightMm) /
      Math.min(physicalCard.widthMm, physicalCard.heightMm);
    let best:
      | { points: [Point, Point, Point, Point]; score: number; confidence: number }
      | undefined;

    for (let index = 0; index < contours.size(); index += 1) {
      const contour = contours.get(index);
      const approximation = new cv.Mat();
      try {
        const area = Math.abs(cv.contourArea(contour));
        const areaRatio = area / imageArea;
        if (areaRatio < 0.07 || areaRatio > 0.995) continue;

        const perimeter = cv.arcLength(contour, true);
        cv.approxPolyDP(contour, approximation, perimeter * 0.022, true);
        if (approximation.rows !== 4 || !cv.isContourConvex(approximation)) continue;

        const raw: Point[] = [];
        for (let pointIndex = 0; pointIndex < 4; pointIndex += 1) {
          raw.push({
            x: approximation.data32S[pointIndex * 2],
            y: approximation.data32S[pointIndex * 2 + 1],
          });
        }
        const ordered = orderCorners(raw);
        const width = (distance(ordered[0], ordered[1]) + distance(ordered[3], ordered[2])) / 2;
        const height = (distance(ordered[0], ordered[3]) + distance(ordered[1], ordered[2])) / 2;
        const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height));
        const ratioError = Math.abs(Math.log(ratio / targetRatio));
        if (ratioError > 0.48) continue;

        const rectangularity = Math.max(0, 1 - ratioError / 0.48);
        const score = areaRatio * (0.45 + rectangularity * 0.55);
        if (!best || score > best.score) {
          best = {
            score,
            confidence: Math.min(0.98, 0.45 + areaRatio * 0.45 + rectangularity * 0.25),
            points: ordered.map((point) => ({
              x: point.x / canvas.width,
              y: point.y / canvas.height,
            })) as [Point, Point, Point, Point],
          };
        }
      } finally {
        approximation.delete();
        contour.delete();
      }
    }

    return best
      ? { points: best.points, confidence: best.confidence, detected: true }
      : { points: DEFAULT_CORNERS, confidence: 0, detected: false };
  } finally {
    source.delete();
    gray.delete();
    blurred.delete();
    edges.delete();
    closed.delete();
    hierarchy.delete();
    contours.delete();
    kernel.delete();
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("无法生成抠图结果。"))),
      "image/png",
    );
  });
}

function applyRoundedCardMask(
  source: HTMLCanvasElement,
  physicalCard: PhysicalCardSpec,
): HTMLCanvasElement {
  if (!physicalCard.cornerRadiusMm) return source;
  const radius = Math.min(
    source.width / 2,
    (physicalCard.cornerRadiusMm / physicalCard.widthMm) * source.width,
  );
  const output = document.createElement("canvas");
  output.width = source.width;
  output.height = source.height;
  const context = output.getContext("2d");
  if (!context) return source;
  context.beginPath();
  context.roundRect(0, 0, output.width, output.height, radius);
  context.clip();
  context.drawImage(source, 0, 0);
  return output;
}

export async function extractCard(
  image: HTMLImageElement,
  normalizedPoints: [Point, Point, Point, Point],
  physicalCard: PhysicalCardSpec,
): Promise<ExtractedCard> {
  const cv = (await getOpenCv()) as Record<string, any>;
  const { canvas } = makeWorkingCanvas(image, 4096);
  const ordered = orderCorners(normalizedPoints);
  const ratio = physicalCard.widthMm / physicalCard.heightMm;
  const longestEdge = 1800;
  const targetWidth = ratio >= 1 ? longestEdge : Math.round(longestEdge * ratio);
  const targetHeight = ratio >= 1 ? Math.round(longestEdge / ratio) : longestEdge;
  const source = cv.imread(canvas);
  const destination = new cv.Mat();
  const sourcePoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
    ordered[0].x * canvas.width,
    ordered[0].y * canvas.height,
    ordered[1].x * canvas.width,
    ordered[1].y * canvas.height,
    ordered[2].x * canvas.width,
    ordered[2].y * canvas.height,
    ordered[3].x * canvas.width,
    ordered[3].y * canvas.height,
  ]);
  const destinationPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0,
    0,
    targetWidth - 1,
    0,
    targetWidth - 1,
    targetHeight - 1,
    0,
    targetHeight - 1,
  ]);
  const transform = cv.getPerspectiveTransform(sourcePoints, destinationPoints);

  try {
    cv.warpPerspective(
      source,
      destination,
      transform,
      new cv.Size(targetWidth, targetHeight),
      cv.INTER_CUBIC,
      cv.BORDER_REPLICATE,
    );
    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = targetWidth;
    outputCanvas.height = targetHeight;
    cv.imshow(outputCanvas, destination);
    const maskedCanvas = applyRoundedCardMask(outputCanvas, physicalCard);
    const blob = await canvasToBlob(maskedCanvas);
    const url = URL.createObjectURL(blob);
    const outputImage = new Image();
    outputImage.src = url;
    try {
      await outputImage.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("无法读取抠图结果。" );
    }
    return {
      image: outputImage,
      url,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    source.delete();
    destination.delete();
    sourcePoints.delete();
    destinationPoints.delete();
    transform.delete();
  }
}
