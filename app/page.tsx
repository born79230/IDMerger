"use client";

import {
  type ChangeEvent,
  type DragEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CARD_PRESETS,
  PAPER_PRESETS,
  calculateLayout,
  formatPixelSize,
  type PaperSpec,
  type PhysicalCardSpec,
} from "@/packages/layout-core/src";
import {
  downloadExport,
  exportDocument,
  formatBytes,
  renderDocumentCanvas,
  type ExportFormat,
  type ExportResult,
} from "@/lib/export-document";
import type { ExtractedCard, Point } from "@/lib/card-extraction";
import { CardCropEditor } from "./CardCropEditor";

type ImageAsset = {
  file: File;
  originalImage: HTMLImageElement;
  originalUrl: string;
  width: number;
  height: number;
  extracted?: ExtractedCard;
  extractedFor?: PhysicalCardSpec;
  corners?: [Point, Point, Point, Point];
};

type PaperMode = "print" | "share" | "custom";
type CardMode = "id1" | "custom";
type Side = "front" | "back";

const PLACEHOLDER_SIZE = { width: 856, height: 540 };

async function loadImageAsset(file: File): Promise<ImageAsset> {
  const originalUrl = URL.createObjectURL(file);
  const originalImage = new Image();
  originalImage.src = originalUrl;

  try {
    await originalImage.decode();
  } catch {
    URL.revokeObjectURL(originalUrl);
    throw new Error("无法读取这张图片，请改用 JPG、PNG 或 WebP 格式。" );
  }

  return {
    file,
    originalImage,
    originalUrl,
    width: originalImage.naturalWidth,
    height: originalImage.naturalHeight,
  };
}

function disposeAsset(asset: ImageAsset | null) {
  if (!asset) return;
  URL.revokeObjectURL(asset.originalUrl);
  if (asset.extracted) URL.revokeObjectURL(asset.extracted.url);
}

function matchesCardSpec(asset: ImageAsset | null, card: PhysicalCardSpec): boolean {
  return Boolean(
    asset?.extracted &&
      asset.extractedFor &&
      Math.abs(asset.extractedFor.widthMm - card.widthMm) < 0.01 &&
      Math.abs(asset.extractedFor.heightMm - card.heightMm) < 0.01 &&
      Math.abs((asset.extractedFor.cornerRadiusMm ?? 0) - (card.cornerRadiusMm ?? 0)) < 0.01,
  );
}

function FileDropzone(props: {
  id: string;
  label: string;
  index: string;
  asset: ImageAsset | null;
  ready: boolean;
  physicalCard: PhysicalCardSpec;
  onFile: (file: File) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { id, label, index, asset, ready, physicalCard, onFile, onEdit, onRemove } = props;

  const pickFirstImage = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    pickFirstImage(event.dataTransfer.files);
  };

  return (
    <div className="upload-block">
      <div className="upload-heading">
        <span className="step-index">{index}</span>
        <span>{label}</span>
        {asset && (
          <span className={`extract-state ${ready ? "ready" : "pending"}`}>
            {ready ? "已抠图" : "待校正"}
          </span>
        )}
        {asset && (
          <div className="upload-actions">
            <button className="text-button edit" type="button" onClick={onEdit}>校正四角</button>
            <button className="text-button" type="button" onClick={onRemove}>移除</button>
          </div>
        )}
      </div>
      <label
        className={`dropzone ${asset ? "has-image" : ""} ${ready ? "is-extracted" : ""}`}
        htmlFor={id}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        {asset ? (
          <>
            {/* Local object URLs are never transmitted. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ready && asset.extracted ? asset.extracted.url : asset.originalUrl} alt={`${label}预览`} />
            <span className="image-meta">
              <strong>{asset.file.name}</strong>
              <small>
                {ready
                  ? `已拉正 · ${physicalCard.widthMm} × ${physicalCard.heightMm} mm`
                  : `${asset.width} × ${asset.height} px · 等待抠图`}
              </small>
            </span>
            <span className="replace-hint">点击换图</span>
          </>
        ) : (
          <>
            <span className="upload-symbol">＋</span>
            <span>
              <strong>拍照或选择图片</strong>
              <small>上传后自动识别证件边缘</small>
            </span>
            <em>JPG · PNG · WEBP</em>
          </>
        )}
      </label>
      <input
        id={id}
        className="file-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          pickFirstImage(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}

export default function Home() {
  const [front, setFront] = useState<ImageAsset | null>(null);
  const [back, setBack] = useState<ImageAsset | null>(null);
  const [editingSide, setEditingSide] = useState<Side | null>(null);
  const [cardMode, setCardMode] = useState<CardMode>("id1");
  const [customCardWidth, setCustomCardWidth] = useState(85.6);
  const [customCardHeight, setCustomCardHeight] = useState(54);
  const [paperMode, setPaperMode] = useState<PaperMode>("print");
  const [customWidth, setCustomWidth] = useState(210);
  const [customHeight, setCustomHeight] = useState(297);
  const [customDpi, setCustomDpi] = useState(300);
  const [marginMm, setMarginMm] = useState(18);
  const [gapMm, setGapMm] = useState(12);
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [limitMode, setLimitMode] = useState("2048");
  const [customLimitKb, setCustomLimitKb] = useState(1024);
  const [isExporting, setIsExporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<ImageAsset | null>(null);
  const backRef = useRef<ImageAsset | null>(null);

  useEffect(() => {
    frontRef.current = front;
    backRef.current = back;
  }, [front, back]);

  useEffect(
    () => () => {
      disposeAsset(frontRef.current);
      disposeAsset(backRef.current);
    },
    [],
  );

  const physicalCard = useMemo<PhysicalCardSpec>(() => {
    if (cardMode === "id1") {
      return {
        widthMm: CARD_PRESETS.id1.widthMm,
        heightMm: CARD_PRESETS.id1.heightMm,
        cornerRadiusMm: CARD_PRESETS.id1.cornerRadiusMm,
      };
    }
    return {
      widthMm: Math.min(170, Math.max(20, customCardWidth || 20)),
      heightMm: Math.min(120, Math.max(20, customCardHeight || 20)),
    };
  }, [cardMode, customCardHeight, customCardWidth]);

  const paper = useMemo<PaperSpec>(() => {
    const preset = paperMode === "share" ? PAPER_PRESETS.a4Share : PAPER_PRESETS.a4Print;
    return {
      widthMm: paperMode === "custom" ? Math.max(80, customWidth || 80) : preset.widthMm,
      heightMm: paperMode === "custom" ? Math.max(80, customHeight || 80) : preset.heightMm,
      dpi: paperMode === "custom" ? Math.max(72, customDpi || 72) : preset.dpi,
      marginMm,
      gapMm,
    };
  }, [customDpi, customHeight, customWidth, gapMm, marginMm, paperMode]);

  const frontReady = matchesCardSpec(front, physicalCard);
  const backReady = matchesCardSpec(back, physicalCard);
  const readyToExport = frontReady && backReady;

  const { layout, layoutError } = useMemo(() => {
    try {
      return {
        layout: calculateLayout({
          paper,
          front: frontReady && front?.extracted ? front.extracted : PLACEHOLDER_SIZE,
          back: backReady && back?.extracted ? back.extracted : PLACEHOLDER_SIZE,
          physicalCard,
        }),
        layoutError: null as string | null,
      };
    } catch (error) {
      return {
        layout: null,
        layoutError:
          error instanceof Error
            ? "当前证件尺寸、页边距或间距超出页面可用范围，请调小证件尺寸或边距。"
            : "页面排版参数无效。",
      };
    }
  }, [back, backReady, front, frontReady, paper, physicalCard]);

  const maxBytes = useMemo(() => {
    if (limitMode === "none") return undefined;
    const kilobytes = limitMode === "custom" ? customLimitKb : Number(limitMode);
    return Math.max(32, Number.isFinite(kilobytes) ? kilobytes : 32) * 1024;
  }, [customLimitKb, limitMode]);

  useEffect(() => {
    const visibleCanvas = canvasRef.current;
    if (!visibleCanvas || !layout) return;
    const previewScale = Math.min(1, 760 / layout.page.width);
    const rendered = renderDocumentCanvas({
      layout,
      sources: {
        front: frontReady ? front?.extracted?.image ?? null : null,
        back: backReady ? back?.extracted?.image ?? null : null,
      },
      scale: previewScale,
      showPlaceholders: true,
    });
    visibleCanvas.width = rendered.width;
    visibleCanvas.height = rendered.height;
    visibleCanvas.getContext("2d")?.drawImage(rendered, 0, 0);
  }, [back, backReady, front, frontReady, layout]);

  const selectAsset = async (side: Side, file: File) => {
    setMessage(null);
    try {
      const next = await loadImageAsset(file);
      if (side === "front") {
        disposeAsset(front);
        setFront(next);
      } else {
        disposeAsset(back);
        setBack(next);
      }
      setLastExport(null);
      setEditingSide(side);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "图片读取失败。" );
    }
  };

  const removeAsset = (side: Side) => {
    const current = side === "front" ? front : back;
    disposeAsset(current);
    if (side === "front") setFront(null);
    else setBack(null);
    setLastExport(null);
  };

  const saveExtraction = (
    side: Side,
    result: ExtractedCard,
    corners: [Point, Point, Point, Point],
  ) => {
    const update = (asset: ImageAsset | null) => {
      if (!asset) return asset;
      if (asset.extracted) URL.revokeObjectURL(asset.extracted.url);
      return { ...asset, extracted: result, extractedFor: { ...physicalCard }, corners };
    };
    if (side === "front") setFront(update);
    else setBack(update);
    setLastExport(null);
    setMessage(`${side === "front" ? "正面" : "背面"}已抠出并按实际尺寸校准。`);
    setEditingSide(null);
  };

  const handleExport = async () => {
    if (!readyToExport || !front?.extracted || !back?.extracted || !layout || layoutError) {
      setMessage(layoutError ?? "两面都需要完成四角校正和抠图后才能导出。");
      return;
    }

    setIsExporting(true);
    setMessage(null);
    try {
      const result = await exportDocument({
        layout,
        paper,
        sources: { front: front.extracted.image, back: back.extracted.image },
        format,
        maxBytes,
      });
      downloadExport(result);
      setLastExport(result);
      setMessage(
        result.metLimit
          ? "文件已按 1:1 实际尺寸生成并开始下载。"
          : "已尽量压缩，但当前格式无法达到所设体积；建议改用 JPG。",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "导出失败，请稍后重试。" );
    } finally {
      setIsExporting(false);
    }
  };

  const editingAsset = editingSide === "front" ? front : editingSide === "back" ? back : null;

  return (
    <main className="studio-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">合</span>
          <div><strong>合证</strong><span>证件正反面排版工具</span></div>
        </div>
        <div className="privacy-note"><span className="privacy-dot" aria-hidden="true" />本地识别 · 图片不会上传</div>
      </header>

      <section className="workspace" aria-label="证件排版工作区">
        <aside className="control-panel">
          <div className="panel-intro">
            <p className="eyebrow">1:1 实际尺寸</p>
            <h1>先抠出证件，再放进一页。</h1>
            <p>自动识别证件四角并拉正透视，确认边缘后再按真实毫米尺寸排版。</p>
          </div>

          <div className="card-size-panel">
            <div className="section-heading compact-heading">
              <div><p className="eyebrow">证件规格</p><h2>锁定实物尺寸</h2></div>
              <span className="one-to-one-badge">1:1</span>
            </div>
            <div className="segmented-control two" role="group" aria-label="证件实际尺寸">
              <button type="button" aria-pressed={cardMode === "id1"} onClick={() => setCardMode("id1")}>
                <strong>标准卡片</strong><small>身份证 · 85.6 × 54 mm</small>
              </button>
              <button type="button" aria-pressed={cardMode === "custom"} onClick={() => setCardMode("custom")}>
                <strong>自定义</strong><small>输入实测毫米</small>
              </button>
            </div>
            {cardMode === "custom" && (
              <div className="custom-grid card-dimensions">
                <label>证件宽度 <span><input type="number" min="20" max="170" step="0.1" value={customCardWidth} onChange={(event) => setCustomCardWidth(Number(event.target.value))} /> mm</span></label>
                <label>证件高度 <span><input type="number" min="20" max="120" step="0.1" value={customCardHeight} onChange={(event) => setCustomCardHeight(Number(event.target.value))} /> mm</span></label>
              </div>
            )}
            {!readyToExport && (front?.extracted || back?.extracted) && (
              <p className="size-change-note">更改证件宽高后，需要重新确认对应面的四角。</p>
            )}
          </div>

          <div className="upload-stack">
            <FileDropzone
              id="front-upload"
              index="01"
              label="证件正面"
              asset={front}
              ready={frontReady}
              physicalCard={physicalCard}
              onFile={(file) => void selectAsset("front", file)}
              onEdit={() => setEditingSide("front")}
              onRemove={() => removeAsset("front")}
            />
            <button type="button" className="swap-button" disabled={!front && !back} onClick={() => { setFront(back); setBack(front); setLastExport(null); }}>
              <span aria-hidden="true">↕</span> 交换正反面
            </button>
            <FileDropzone
              id="back-upload"
              index="02"
              label="证件背面"
              asset={back}
              ready={backReady}
              physicalCard={physicalCard}
              onFile={(file) => void selectAsset("back", file)}
              onEdit={() => setEditingSide("back")}
              onRemove={() => removeAsset("back")}
            />
          </div>

          <div className="settings-section">
            <div className="section-heading">
              <div><p className="eyebrow">页面规格</p><h2>选择输出用途</h2></div>
              <span>{layout ? formatPixelSize(layout.page.width, layout.page.height) : "尺寸超出范围"}</span>
            </div>
            <div className="segmented-control three" role="group" aria-label="页面规格">
              <button type="button" aria-pressed={paperMode === "print"} onClick={() => setPaperMode("print")}><strong>A4 打印</strong><small>300 DPI</small></button>
              <button type="button" aria-pressed={paperMode === "share"} onClick={() => setPaperMode("share")}><strong>A4 轻量</strong><small>150 DPI</small></button>
              <button type="button" aria-pressed={paperMode === "custom"} onClick={() => setPaperMode("custom")}><strong>自定义</strong><small>尺寸与 DPI</small></button>
            </div>
            {paperMode === "custom" && (
              <div className="custom-grid">
                <label>宽度 <span><input type="number" min="80" max="420" value={customWidth} onChange={(event) => setCustomWidth(Number(event.target.value))} /> mm</span></label>
                <label>高度 <span><input type="number" min="80" max="594" value={customHeight} onChange={(event) => setCustomHeight(Number(event.target.value))} /> mm</span></label>
                <label>DPI <span><input type="number" min="72" max="600" value={customDpi} onChange={(event) => setCustomDpi(Number(event.target.value))} /></span></label>
              </div>
            )}
            <div className="range-row"><label htmlFor="margin-range">页边距 <output>{marginMm} mm</output></label><input id="margin-range" type="range" min="8" max="30" value={marginMm} onChange={(event) => setMarginMm(Number(event.target.value))} /></div>
            <div className="range-row"><label htmlFor="gap-range">正反面间距 <output>{gapMm} mm</output></label><input id="gap-range" type="range" min="4" max="30" value={gapMm} onChange={(event) => setGapMm(Number(event.target.value))} /></div>
          </div>
        </aside>

        <section className="preview-panel">
          <div className="preview-heading">
            <div><p className="eyebrow">打印预览</p><h2>{paper.widthMm} × {paper.heightMm} mm</h2></div>
            <div className="alignment-status"><span aria-hidden="true">⌖</span>{physicalCard.widthMm} × {physicalCard.heightMm} mm · 1:1</div>
          </div>

          <div className="paper-stage">
            <div className="paper-frame"><canvas ref={canvasRef} aria-label="A4 证件 1:1 排版预览" /></div>
            <div className="stage-caption"><span>已抠图证件 · 正面在上 · 背面在下</span><span>{gapMm} mm 间距</span></div>
          </div>

          <div className="print-warning"><strong>打印提示</strong><span>打印时请选择“实际大小”或“100%”，不要选择“适合页面”。</span></div>

          <div className="export-dock">
            <div className="export-options">
              <div className="option-group">
                <span className="option-label">格式</span>
                <div className="segmented-control compact" role="group" aria-label="导出格式">
                  {(["pdf", "jpg", "png"] as ExportFormat[]).map((item) => (
                    <button key={item} type="button" aria-pressed={format === item} onClick={() => { setFormat(item); setLastExport(null); }}>{item.toUpperCase()}</button>
                  ))}
                </div>
              </div>
              <div className="option-group size-limit">
                <label className="option-label" htmlFor="size-limit">文件上限</label>
                <select id="size-limit" value={limitMode} onChange={(event) => { setLimitMode(event.target.value); setLastExport(null); }}>
                  <option value="none">不限</option><option value="512">500 KB</option><option value="1024">1 MB</option><option value="2048">2 MB</option><option value="custom">自定义</option>
                </select>
                {limitMode === "custom" && <label className="custom-limit"><input type="number" min="32" max="20480" value={customLimitKb} onChange={(event) => setCustomLimitKb(Number(event.target.value))} /> KB</label>}
              </div>
            </div>
            <div className="export-action">
              <div className="result-message" aria-live="polite">
                {lastExport ? (
                  <><strong>{formatBytes(lastExport.blob.size)}</strong><span>{lastExport.width} × {lastExport.height} px · {Math.round(lastExport.dpi)} DPI{lastExport.quality ? ` · 质量 ${Math.round(lastExport.quality * 100)}%` : ""}</span></>
                ) : (
                  <><strong>{layoutError ? "页面尺寸不足" : readyToExport ? "两面已校准，可以导出" : "等待完成两面抠图"}</strong><span>{layoutError ?? message ?? "自动抠边 → 透视拉正 → 1:1 排版"}</span></>
                )}
              </div>
              <button className="primary-button" type="button" disabled={isExporting || !readyToExport || Boolean(layoutError)} onClick={() => void handleExport()}>
                {isExporting ? "正在生成…" : `导出 ${format.toUpperCase()}`}<span aria-hidden="true">↓</span>
              </button>
            </div>
            {message && lastExport && <p className={`toast ${lastExport.metLimit ? "success" : "warning"}`}>{message}</p>}
          </div>
        </section>
      </section>

      <footer className="site-footer"><span>合证 · ID Merger</span><span>证件识别、抠图与导出全程在当前设备完成</span></footer>

      {editingSide && editingAsset && (
        <CardCropEditor
          sideLabel={editingSide === "front" ? "证件正面" : "证件背面"}
          fileName={editingAsset.file.name}
          image={editingAsset.originalImage}
          physicalCard={physicalCard}
          initialPoints={editingAsset.corners}
          onCancel={() => setEditingSide(null)}
          onConfirm={(result, corners) => saveExtraction(editingSide, result, corners)}
        />
      )}
    </main>
  );
}
