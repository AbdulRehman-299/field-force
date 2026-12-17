import PDFDocument from "pdfkit";

const TEAL_PRIMARY = "#0D9488";
const TEAL_DARK = "#0F766E";
const TEAL_SOFT = "#F0FDFA";
const TEAL_BORDER = "#99F6E4";
const SLATE_DARK = "#0F172A";
const SLATE_BODY = "#334155";
const SLATE_MUTED = "#64748B";
const BORDER_LIGHT = "#E2E8F0";
const BG_LIGHT = "#F8FAFC";

function clip(text, max = 140) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s) return "Clinical formulation available via FieldForce Medical Desk.";
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

function drawHeader(doc, monthLabel) {
  const pageWidth = doc.page.width;
  doc.save();
  doc.rect(0, 0, pageWidth, 102).fill(TEAL_PRIMARY);

  doc
    .fillColor("#FFFFFF")
    .font("Helvetica-Bold")
    .fontSize(20)
    .text("FieldForce Medical Desk", 40, 26, { width: 370 });

  doc
    .fillColor("#CCFBF1")
    .font("Helvetica")
    .fontSize(10.5)
    .text(`Monthly Medical & Portfolio Newsletter  •  ${monthLabel}`, 40, 54, { width: 390 });

  // Pill badge on top right
  const badgeX = pageWidth - 156;
  doc.roundedRect(badgeX, 32, 116, 24, 12).fill(TEAL_DARK);
  doc
    .fillColor("#FFFFFF")
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text("MEDICAL EDITION", badgeX, 40, { width: 116, align: "center" });

  doc.restore();
}

function drawFooter(doc) {
  const pageWidth = doc.page.width;
  const footerY = doc.page.height - 38;
  doc.save();
  doc.moveTo(40, footerY - 8).lineTo(pageWidth - 40, footerY - 8).lineWidth(0.75).strokeColor(BORDER_LIGHT).stroke();
  doc
    .fillColor(SLATE_MUTED)
    .font("Helvetica")
    .fontSize(8.5)
    .text("FieldForce Medical Desk  •  Prepared for Healthcare Professionals & Chemists", 40, footerY, {
      width: pageWidth - 80,
      align: "center",
    });
  doc.restore();
}

/**
 * Generates a lightweight, clinical-themed monthly newsletter PDF using pdfkit.
 * Strictly excludes internal MR names, expenses, salaries, and exact stock counts.
 */
export function buildNewsletterPdfBuffer({ monthLabel, stats, categories = [], featuredProducts = [] }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        margin: 40,
        info: {
          Title: `FieldForce Monthly Medical Newsletter - ${monthLabel}`,
          Author: "FieldForce Medical Desk",
          Subject: "Monthly Medical Highlights, Featured Portfolio & Sample Availability",
        },
      });

      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const pageWidth = doc.page.width;
      const contentWidth = pageWidth - 80;

      drawHeader(doc, monthLabel);

      let y = 122;

      // Intro paragraph
      doc
        .fillColor(SLATE_BODY)
        .font("Helvetica")
        .fontSize(10)
        .text(
          `Welcome to the ${monthLabel} clinical update from FieldForce. Here is an overview of our medical outreach, active therapeutic portfolio, and sample support available for clinics and pharmacies.`,
          40,
          y,
          { width: contentWidth, lineGap: 3 }
        );
      y = doc.y + 16;

      // Section: Monthly Highlights (3 KPI cards)
      doc.fillColor(SLATE_DARK).font("Helvetica-Bold").fontSize(12).text("Monthly Outreach Highlights", 40, y);
      y = doc.y + 10;

      const kpis = [
        { label: "Medical & Chemist Visits", value: String(stats.totalVisits ?? 0) },
        { label: "Samples Distributed", value: String(stats.samplesDistributed ?? 0) },
        { label: "Portfolio Medicines", value: String(stats.totalProducts ?? 0) },
      ];
      const gap = 12;
      const cardW = (contentWidth - gap * 2) / 3;
      const cardH = 58;

      kpis.forEach((kpi, idx) => {
        const x = 40 + idx * (cardW + gap);
        doc.roundedRect(x, y, cardW, cardH, 8).fillAndStroke(TEAL_SOFT, TEAL_BORDER);
        doc
          .fillColor(TEAL_PRIMARY)
          .font("Helvetica-Bold")
          .fontSize(18)
          .text(kpi.value, x + 12, y + 12, { width: cardW - 24 });
        doc
          .fillColor(SLATE_BODY)
          .font("Helvetica")
          .fontSize(8.5)
          .text(kpi.label, x + 12, y + 36, { width: cardW - 24 });
      });

      y += cardH + 14;

      if (stats.uniqueContactsReached > 0 || stats.inStockProducts > 0) {
        doc
          .fillColor(SLATE_MUTED)
          .font("Helvetica")
          .fontSize(9)
          .text(
            `Clinics & Pharmacies Reached This Month: ${stats.uniqueContactsReached ?? 0}   •   Medicines Available for Sampling: ${stats.inStockProducts ?? 0}`,
            40,
            y,
            { width: contentWidth }
          );
        y = doc.y + 14;
      }

      // Section: Top Therapeutic Categories
      if (categories.length > 0) {
        doc.fillColor(SLATE_DARK).font("Helvetica-Bold").fontSize(12).text("Key Therapeutic Categories", 40, y);
        y = doc.y + 8;

        const catText = categories.map((c) => `${c.name} (${c.count})`).join("   •   ");
        doc.roundedRect(40, y, contentWidth, 32, 6).fillAndStroke(BG_LIGHT, BORDER_LIGHT);
        doc
          .fillColor(SLATE_BODY)
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .text(catText, 52, y + 11, { width: contentWidth - 24 });
        y += 46;
      }

      // Section: Featured Medicines
      doc.fillColor(SLATE_DARK).font("Helvetica-Bold").fontSize(12).text("Featured Medicines & Portfolio", 40, y);
      y = doc.y + 8;

      const drawTableHeader = (topY) => {
        doc.rect(40, topY, contentWidth, 24).fill(TEAL_PRIMARY);
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
        doc.text("Medicine", 48, topY + 7, { width: 135 });
        doc.text("Category", 188, topY + 7, { width: 95 });
        doc.text("Price (Rs.)", 288, topY + 7, { width: 65, align: "right" });
        doc.text("Clinical Overview", 365, topY + 7, { width: contentWidth - 333 });
        return topY + 24;
      };

      y = drawTableHeader(y);

      if (featuredProducts.length === 0) {
        doc.rect(40, y, contentWidth, 28).fillAndStroke(BG_LIGHT, BORDER_LIGHT);
        doc.fillColor(SLATE_MUTED).font("Helvetica").fontSize(9.5).text("No products listed yet.", 48, y + 9);
        y += 34;
      } else {
        featuredProducts.forEach((p, idx) => {
          const desc = clip(p.description, 115);
          const descHeight = doc.heightOfString(desc, { width: contentWidth - 333, fontSize: 8.5 });
          const rowH = Math.max(26, descHeight + 12);

          if (y + rowH > doc.page.height - 95) {
            drawFooter(doc);
            doc.addPage();
            drawHeader(doc, monthLabel);
            y = 122;
            y = drawTableHeader(y);
          }

          const rowBg = idx % 2 === 0 ? "#FFFFFF" : BG_LIGHT;
          doc.rect(40, y, contentWidth, rowH).fill(rowBg);
          doc.moveTo(40, y + rowH).lineTo(40 + contentWidth, y + rowH).lineWidth(0.5).strokeColor(BORDER_LIGHT).stroke();

          doc.fillColor(SLATE_DARK).font("Helvetica-Bold").fontSize(9).text(p.name, 48, y + 7, { width: 135 });
          doc.fillColor(SLATE_BODY).font("Helvetica").fontSize(8.5).text(p.category || "General", 188, y + 7, { width: 95 });
          doc.fillColor(SLATE_DARK).font("Helvetica-Bold").fontSize(8.5).text(`Rs. ${Number(p.price || 0).toLocaleString("en-US")}`, 288, y + 7, {
            width: 65,
            align: "right",
          });
          doc.fillColor(SLATE_BODY).font("Helvetica").fontSize(8.5).text(desc, 365, y + 7, { width: contentWidth - 333 });

          y += rowH;
        });
      }

      y += 16;

      // Sample Request Box
      const boxH = 68;
      if (y + boxH > doc.page.height - 55) {
        drawFooter(doc);
        doc.addPage();
        drawHeader(doc, monthLabel);
        y = 122;
      }

      doc.roundedRect(40, y, contentWidth, boxH, 8).fillAndStroke(TEAL_SOFT, TEAL_BORDER);
      doc
        .fillColor(TEAL_DARK)
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .text("Request Samples or Representative Visit", 54, y + 12, { width: contentWidth - 28 });
      doc
        .fillColor(SLATE_BODY)
        .font("Helvetica")
        .fontSize(9.5)
        .text(
          "To request product samples or medical literature for your clinic or pharmacy, reply directly on WhatsApp with the medicine name, your clinic/pharmacy name, and your area so our medical representative can coordinate a visit.",
          54,
          y + 29,
          { width: contentWidth - 28, lineGap: 2 }
        );

      drawFooter(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
