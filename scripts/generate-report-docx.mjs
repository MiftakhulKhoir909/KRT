import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  PageBreak,
  PageNumber,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const MD_PATH = join(ROOT, "docs", "laporan-perencanaan-kasrt.md");
const OUT_PATH = join(ROOT, "docs", "laporan-perencanaan-kasrt.docx");
const IMG_DIR = join(ROOT, "docs", "images");

const FONT = "Times New Roman";
const BODY_SIZE = 24; // 12pt
const LINE_SPACING = 360; // 1.5

const md = readFileSync(MD_PATH, "utf8").replace(/\r\n/g, "\n");
const lines = md.split("\n");

// ---------- 1. Ekstrak diagram Mermaid ----------

const mermaidBlocks = [];
{
  let inside = false;
  let lang = "";
  let buf = [];
  for (const line of lines) {
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence && !inside) {
      inside = true;
      lang = fence[1] || "";
      buf = [];
      continue;
    }
    if (inside && /^```\s*$/.test(line)) {
      if (lang === "mermaid") mermaidBlocks.push(buf.join("\n"));
      inside = false;
      continue;
    }
    if (inside) buf.push(line);
  }
}

if (!existsSync(IMG_DIR)) mkdirSync(IMG_DIR, { recursive: true });

function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function renderDiagram(code, index) {
  const encoded = Buffer.from(code, "utf8").toString("base64url");
  const url = `https://mermaid.ink/img/${encoded}?type=png&bgColor=FFFFFF`;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length < 100) throw new Error("berkas terlalu kecil");
      const path = join(IMG_DIR, `diagram-${index}.png`);
      writeFileSync(path, buf);
      return { path, ...pngSize(buf) };
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.warn(`Diagram ${index} gagal dirender: ${lastError?.message}`);
  return null;
}

const diagrams = [];
for (let i = 0; i < mermaidBlocks.length; i += 1) {
  diagrams.push(await renderDiagram(mermaidBlocks[i], i + 1));
}
console.log(`Diagram dirender: ${diagrams.filter(Boolean).length}/${mermaidBlocks.length}`);

// ---------- 2. Parser Markdown sederhana ----------

const BORDER = { style: BorderStyle.SINGLE, size: 4, color: "999999" };

function parseInline(text, forceBold = false) {
  const runs = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      runs.push(
        new TextRun({
          text: text.slice(last, match.index),
          font: FONT,
          size: BODY_SIZE,
          bold: forceBold,
        }),
      );
    }
    const token = match[0];
    if (token.startsWith("**")) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          font: FONT,
          size: BODY_SIZE,
          bold: true,
        }),
      );
    } else {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: "Consolas",
          size: BODY_SIZE - 2,
        }),
      );
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) {
    runs.push(
      new TextRun({ text: text.slice(last), font: FONT, size: BODY_SIZE, bold: forceBold }),
    );
  }
  return runs.length > 0 ? runs : [new TextRun({ text: "", font: FONT, size: BODY_SIZE })];
}

function headingParagraph(text, level) {
  if (level === 1) {
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 240 },
      keepNext: true,
      children: [
        new TextRun({ text, font: FONT, size: 32, bold: true }),
      ],
    });
  }
  if (level === 2) {
    return new Paragraph({
      spacing: { before: 280, after: 140 },
      keepNext: true,
      children: [new TextRun({ text, font: FONT, size: 28, bold: true })],
    });
  }
  return new Paragraph({
    spacing: { before: 220, after: 100 },
    keepNext: true,
    children: [new TextRun({ text, font: FONT, size: 26, bold: true })],
  });
}

function bodyParagraph(text, options = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFY,
    spacing: { after: 140, line: LINE_SPACING },
    ...options,
    children: parseInline(text),
  });
}

function listParagraph(text, level) {
  return new Paragraph({
    bullet: { level: Math.min(level, 2) },
    spacing: { after: 60, line: 300 },
    children: parseInline(text),
  });
}

function numberedParagraph(marker, text) {
  return new Paragraph({
    indent: { left: 420, hanging: 240 },
    spacing: { after: 80, line: 320 },
    children: parseInline(`${marker} ${text}`),
  });
}

function cellParagraph(text, bold = false) {
  return new Paragraph({
    spacing: { before: 40, after: 40, line: 260 },
    children: parseInline(text, bold),
  });
}

function buildTable(rows) {
  const [header, ...body] = rows;
  const toRow = (cells, isHeader) =>
    new TableRow({
      tableHeader: isHeader,
      children: cells.map(
        (cell) =>
          new TableCell({
            borders: { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER },
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            shading: isHeader
              ? { type: ShadingType.CLEAR, fill: "E7E6E6" }
              : undefined,
            children: [cellParagraph(cell, isHeader)],
          }),
      ),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [toRow(header, true), ...body.map((row) => toRow(row, false))],
  });
}

function imageParagraph(diagram) {
  if (!diagram) {
    return bodyParagraph("[Diagram tidak dapat dirender saat pembuatan dokumen.]");
  }
  const maxWidth = 590;
  const maxHeight = 800;
  const scale = Math.min(1, maxWidth / diagram.width, maxHeight / diagram.height);
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 160, after: 200 },
    children: [
      new ImageRun({
        type: "png",
        data: readFileSync(diagram.path),
        transformation: {
          width: Math.round(diagram.width * scale),
          height: Math.round(diagram.height * scale),
        },
      }),
    ],
  });
}

function isTableStart(i) {
  return (
    lines[i]?.trim().startsWith("|") &&
    /^\|[\s:|-]+\|$/.test(lines[i + 1]?.trim() ?? "")
  );
}

function splitRow(row) {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

// ---------- 3. Susun dokumen ----------

const children = [];

// Sampul
{
  const coverEnd = lines.findIndex((line) => line.includes("<!-- cover-end -->"));
  const coverLines = (coverEnd === -1 ? [] : lines.slice(0, coverEnd)).filter(
    (line) => line.trim() !== "",
  );
  for (const line of coverLines) {
    if (line.startsWith("# ")) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 1800, after: 200 },
          children: [new TextRun({ text: line.slice(2), font: FONT, size: 40, bold: true })],
        }),
      );
    } else if (line.startsWith("### ")) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 900 },
          children: [new TextRun({ text: line.slice(4), font: FONT, size: 28, bold: true })],
        }),
      );
    } else if (line.startsWith("<!--")) {
      continue;
    } else {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120, line: 320 },
          children: [new TextRun({ text: line, font: FONT, size: 24 })],
        }),
      );
    }
  }
  children.push(new Paragraph({ children: [new PageBreak()] }));
}

let i = 0;
let diagramIndex = 0;
let skipUntil = 0;
{
  const coverEnd = lines.findIndex((line) => line.includes("<!-- cover-end -->"));
  skipUntil = coverEnd === -1 ? 0 : coverEnd + 1;
}
i = skipUntil;

while (i < lines.length) {
  const raw = lines[i];
  const line = raw.trim();

  if (line === "" || /^<!--\s*cover-end\s*-->$/.test(line)) {
    i += 1;
    continue;
  }

  if (line.includes("<!-- pagebreak -->")) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    i += 1;
    continue;
  }

  if (line === "---") {
    i += 1;
    continue;
  }

  // Blok kode
  const fence = line.match(/^```(\w*)\s*$/);
  if (fence) {
    const lang = fence[1] || "";
    i += 1;
    const code = [];
    while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
      code.push(lines[i]);
      i += 1;
    }
    i += 1;
    if (lang === "mermaid") {
      children.push(imageParagraph(diagrams[diagramIndex]));
      diagramIndex += 1;
    } else {
      for (const codeLine of code) {
        children.push(
          new Paragraph({
            spacing: { after: 0, line: 240 },
            indent: { left: 300 },
            children: [
              new TextRun({ text: codeLine || " ", font: "Consolas", size: 18 }),
            ],
          }),
        );
      }
      children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    }
    continue;
  }

  // Judul
  const heading = line.match(/^(#{1,4})\s+(.*)$/);
  if (heading) {
    children.push(headingParagraph(heading[2], heading[1].length));
    i += 1;
    continue;
  }

  // Tabel
  if (isTableStart(i)) {
    const rows = [splitRow(lines[i])];
    i += 2;
    while (i < lines.length && lines[i].trim().startsWith("|")) {
      rows.push(splitRow(lines[i]));
      i += 1;
    }
    children.push(buildTable(rows));
    children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    continue;
  }

  // Daftar berbutir
  const bullet = raw.match(/^(\s*)-\s+(.*)$/);
  if (bullet) {
    const level = Math.floor(bullet[1].length / 2);
    children.push(listParagraph(bullet[2], level));
    i += 1;
    continue;
  }

  // Daftar bernomor
  const numbered = line.match(/^(\d+)\.\s+(.*)$/);
  if (numbered) {
    children.push(numberedParagraph(`${numbered[1]}.`, numbered[2]));
    i += 1;
    continue;
  }

  // Kutipan
  if (line.startsWith("> ")) {
    children.push(
      bodyParagraph(line.slice(2), { indent: { left: 420 } }),
    );
    i += 1;
    continue;
  }

  // Paragraf biasa: gabungkan baris berurutan yang bukan blok khusus
  const paragraphLines = [line];
  i += 1;
  while (i < lines.length) {
    const next = lines[i].trim();
    if (
      next === "" ||
      next.startsWith("#") ||
      next.startsWith("|") ||
      next.startsWith("```") ||
      next.startsWith("> ") ||
      next.startsWith("- ") ||
      /^\d+\.\s/.test(next) ||
      next === "---" ||
      next.includes("<!--")
    ) {
      break;
    }
    paragraphLines.push(next);
    i += 1;
  }
  children.push(bodyParagraph(paragraphLines.join(" ")));
}

const doc = new Document({
  creator: "KasRT",
  title: "Laporan Perencanaan Aplikasi Web KasRT",
  description: "Laporan perencanaan aplikasi pengelolaan keuangan RT",
  styles: {
    default: {
      document: {
        run: { font: FONT, size: BODY_SIZE },
        paragraph: { spacing: { line: LINE_SPACING } },
      },
    },
  },
  sections: [
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838 }, // A4
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
        },
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  children: [PageNumber.CURRENT],
                  font: FONT,
                  size: 20,
                }),
              ],
            }),
          ],
        }),
      },
      children,
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
writeFileSync(OUT_PATH, buffer);
console.log(`Dokumen ditulis: ${OUT_PATH}`);
