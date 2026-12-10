"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { PhysicalCardSpec } from "@/packages/layout-core/src";
import {
  detectCardCorners,
  extractCard,
  type ExtractedCard,
  type Point,
} from "@/lib/card-extraction";

const DEFAULT_POINTS: [Point, Point, Point, Point] = [
  { x: 0.07, y: 0.08 },
  { x: 0.93, y: 0.08 },
  { x: 0.93, y: 0.92 },
  { x: 0.07, y: 0.92 },
];

export function CardCropEditor(props: {
  sideLabel: string;
  fileName: string;
  image: HTMLImageElement;
  physicalCard: PhysicalCardSpec;
  initialPoints?: [Point, Point, Point, Point];
  onCancel: () => void;
  onConfirm: (
    result: ExtractedCard,
    points: [Point, Point, Point, Point],
  ) => void;
}) {
  const {
    sideLabel,
    fileName,
    image,
    physicalCard,
    initialPoints,
    onCancel,
    onConfirm,
  } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeHandle = useRef<number | null>(null);
  const [points, setPoints] = useState<[Point, Point, Point, Point]>(
    initialPoints ?? DEFAULT_POINTS,
  );
  const [isDetecting, setIsDetecting] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [detectionLabel, setDetectionLabel] = useState(
    initialPoints ? "已载入上次校正位置" : "正在寻找证件边缘…",
  );
  const [error, setError] = useState<string | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const maxWidth = 920;
    const maxHeight = 560;
    const scale = Math.min(
      1,
      maxWidth / image.naturalWidth,
      maxHeight / image.naturalHeight,
    );
    const targetWidth = Math.max(1, Math.round(image.naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(image.naturalHeight * scale));
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    const context = canvas.getContext("2d");
    if (!context) return;

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const canvasPoints = points.map((point) => ({
      x: point.x * canvas.width,
      y: point.y * canvas.height,
    }));

    context.beginPath();
    context.rect(0, 0, canvas.width, canvas.height);
    context.moveTo(canvasPoints[0].x, canvasPoints[0].y);
    for (let index = 1; index < canvasPoints.length; index += 1) {
      context.lineTo(canvasPoints[index].x, canvasPoints[index].y);
    }
    context.closePath();
    context.fillStyle = "rgba(10, 18, 14, 0.58)";
    context.fill("evenodd");

    context.beginPath();
    context.moveTo(canvasPoints[0].x, canvasPoints[0].y);
    for (let index = 1; index < canvasPoints.length; index += 1) {
      context.lineTo(canvasPoints[index].x, canvasPoints[index].y);
    }
    context.closePath();
    context.strokeStyle = "#f5c978";
    context.lineWidth = 2;
    context.stroke();

    canvasPoints.forEach((point, index) => {
      context.beginPath();
      context.arc(point.x, point.y, 10, 0, Math.PI * 2);
      context.fillStyle = "#ffffff";
      context.fill();
      context.lineWidth = 3;
      context.strokeStyle = "#174c3a";
      context.stroke();
      context.fillStyle = "#174c3a";
      context.font = "700 10px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(index + 1), point.x, point.y + 0.5);
    });
  }, [image, points]);

  useEffect(() => {
    draw();
  }, [draw]);

  const runDetection = useCallback(async () => {
    setIsDetecting(true);
    setError(null);
    setDetectionLabel("正在寻找证件边缘…");
    try {
      const result = await detectCardCorners(image, physicalCard);
      setPoints(result.points);
      setDetectionLabel(
        result.detected
          ? `已自动识别 · 可信度 ${Math.round(result.confidence * 100)}%`
          : "未找到完整边缘，请拖动四个角点校正",
      );
    } catch (caught) {
      setDetectionLabel("自动识别不可用，请手动校正四角");
      setError(caught instanceof Error ? caught.message : "自动识别失败。" );
    } finally {
      setIsDetecting(false);
    }
  }, [image, physicalCard]);

  useEffect(() => {
    if (initialPoints) return;
    const timeout = window.setTimeout(() => void runDetection(), 0);
    return () => window.clearTimeout(timeout);
  }, [initialPoints, runDetection]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isExtracting) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExtracting, onCancel]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const bounds = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pointer = pointFromEvent(event);
    const closest = points
      .map((point, index) => ({
        index,
        distance: Math.hypot(
          (point.x - pointer.x) * canvas.width,
          (point.y - pointer.y) * canvas.height,
        ),
      }))
      .sort((a, b) => a.distance - b.distance)[0];

    if (closest && closest.distance <= 32) {
      activeHandle.current = closest.index;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const index = activeHandle.current;
    if (index === null) return;
    const nextPoint = pointFromEvent(event);
    setPoints((current) => {
      const next = [...current] as [Point, Point, Point, Point];
      next[index] = nextPoint;
      return next;
    });
  };

  const stopDragging = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (activeHandle.current !== null) {
      event.currentTarget.releasePointerCapture(event.pointerId);
      activeHandle.current = null;
    }
  };

  const confirm = async () => {
    setIsExtracting(true);
    setError(null);
    try {
      const result = await extractCard(image, points, physicalCard);
      onConfirm(result, points);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "抠图失败，请重试。" );
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <div className="crop-overlay" role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <div className="crop-dialog">
        <header className="crop-header">
          <div>
            <p className="eyebrow">{sideLabel} · 边界校正</p>
            <h2 id="crop-title">把四个角对准证件边缘</h2>
            <p>{fileName}</p>
          </div>
          <button type="button" className="crop-close" onClick={onCancel} aria-label="关闭抠图窗口">×</button>
        </header>

        <div className="crop-canvas-shell">
          <canvas
            ref={canvasRef}
            aria-label="拖动四个编号角点，框选证件边缘"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDragging}
            onPointerCancel={stopDragging}
          />
          {isDetecting && <div className="crop-loading">正在识别证件边缘…</div>}
        </div>

        <div className="crop-info-row">
          <span className={detectionLabel.startsWith("已自动") ? "detected" : ""}>
            <i aria-hidden="true" /> {detectionLabel}
          </span>
          <span>成品尺寸：{physicalCard.widthMm} × {physicalCard.heightMm} mm</span>
        </div>
        {error && <p className="crop-error" role="alert">{error}</p>}

        <footer className="crop-actions">
          <p>建议让角点落在卡片圆角的最外沿；确认后会自动拉正透视。</p>
          <div>
            <button type="button" className="secondary-button" disabled={isDetecting || isExtracting} onClick={() => void runDetection()}>
              重新自动识别
            </button>
            <button type="button" className="primary-button crop-confirm" disabled={isDetecting || isExtracting} onClick={() => void confirm()}>
              {isExtracting ? "正在抠图…" : "确认抠图"}<span aria-hidden="true">→</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
