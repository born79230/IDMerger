export const MM_PER_INCH = 25.4;

export type ImageDimensions = {
  width: number;
  height: number;
};

export type PaperSpec = {
  widthMm: number;
  heightMm: number;
  dpi: number;
  marginMm: number;
  gapMm: number;
};

export type PhysicalCardSpec = {
  widthMm: number;
  heightMm: number;
  cornerRadiusMm?: number;
};

export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ImagePlacement = Rect & {
  scale: number;
};

export type DocumentLayout = {
  page: {
    width: number;
    height: number;
  };
  margin: number;
  gap: number;
  front: ImagePlacement;
  back: ImagePlacement;
};

export const PAPER_PRESETS = {
  a4Print: {
    label: "A4 打印",
    widthMm: 210,
    heightMm: 297,
    dpi: 300,
  },
  a4Share: {
    label: "A4 轻量",
    widthMm: 210,
    heightMm: 297,
    dpi: 150,
  },
} as const;

export const CARD_PRESETS = {
  id1: {
    label: "标准卡片",
    description: "身份证 / 银行卡",
    widthMm: 85.6,
    heightMm: 54,
    cornerRadiusMm: 3.18,
  },
} as const;

function assertPositive(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive finite number.`);
  }
}

export function mmToPixels(mm: number, dpi: number): number {
  assertPositive(dpi, "dpi");
  if (!Number.isFinite(mm) || mm < 0) {
    throw new RangeError("millimetres must be a non-negative finite number.");
  }
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export function pixelsToMm(pixels: number, dpi: number): number {
  assertPositive(pixels, "pixels");
  assertPositive(dpi, "dpi");
  return (pixels / dpi) * MM_PER_INCH;
}

export function fitWithin(
  image: ImageDimensions,
  maxWidth: number,
  maxHeight: number,
): ImagePlacement {
  assertPositive(image.width, "image width");
  assertPositive(image.height, "image height");
  assertPositive(maxWidth, "maximum width");
  assertPositive(maxHeight, "maximum height");

  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);

  return {
    x: 0,
    y: 0,
    width: image.width * scale,
    height: image.height * scale,
    scale,
  };
}

export function calculateLayout(input: {
  paper: PaperSpec;
  front: ImageDimensions;
  back: ImageDimensions;
  physicalCard?: PhysicalCardSpec;
}): DocumentLayout {
  const { paper, front, back } = input;
  assertPositive(paper.widthMm, "paper width");
  assertPositive(paper.heightMm, "paper height");
  assertPositive(paper.dpi, "dpi");

  if (!Number.isFinite(paper.marginMm) || paper.marginMm < 0) {
    throw new RangeError("margin must be a non-negative finite number.");
  }
  if (!Number.isFinite(paper.gapMm) || paper.gapMm < 0) {
    throw new RangeError("gap must be a non-negative finite number.");
  }

  const page = {
    width: mmToPixels(paper.widthMm, paper.dpi),
    height: mmToPixels(paper.heightMm, paper.dpi),
  };
  const margin = mmToPixels(paper.marginMm, paper.dpi);
  const gap = mmToPixels(paper.gapMm, paper.dpi);
  const availableWidth = page.width - margin * 2;
  const availableHeight = page.height - margin * 2 - gap;

  if (availableWidth <= 0 || availableHeight <= 0) {
    throw new RangeError("Margins and gap leave no usable page area.");
  }

  if (input.physicalCard) {
    assertPositive(input.physicalCard.widthMm, "card width");
    assertPositive(input.physicalCard.heightMm, "card height");
    const cardWidth = mmToPixels(input.physicalCard.widthMm, paper.dpi);
    const cardHeight = mmToPixels(input.physicalCard.heightMm, paper.dpi);
    const contentHeight = cardHeight * 2 + gap;

    if (cardWidth > availableWidth || contentHeight > availableHeight) {
      throw new RangeError("The physical card size does not fit inside the configured page margins.");
    }

    const x = (page.width - cardWidth) / 2;
    const startY = (page.height - contentHeight) / 2;
    return {
      page,
      margin,
      gap,
      front: {
        x,
        y: startY,
        width: cardWidth,
        height: cardHeight,
        scale: cardWidth / front.width,
      },
      back: {
        x,
        y: startY + cardHeight + gap,
        width: cardWidth,
        height: cardHeight,
        scale: cardWidth / back.width,
      },
    };
  }

  const slotHeight = availableHeight / 2;
  const frontBox = fitWithin(front, availableWidth, slotHeight);
  const backBox = fitWithin(back, availableWidth, slotHeight);
  const contentHeight = frontBox.height + gap + backBox.height;
  const startY = (page.height - contentHeight) / 2;

  return {
    page,
    margin,
    gap,
    front: {
      ...frontBox,
      x: (page.width - frontBox.width) / 2,
      y: startY,
    },
    back: {
      ...backBox,
      x: (page.width - backBox.width) / 2,
      y: startY + frontBox.height + gap,
    },
  };
}

export function formatPixelSize(width: number, height: number): string {
  return `${Math.round(width)} × ${Math.round(height)} px`;
}
