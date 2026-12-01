import type { ArtifactContent } from '@workos/core';

/** ATS-friendly, text-based PDF. No images or columns. */
export async function renderArtifactPdf(content: ArtifactContent): Promise<Buffer> {
  const { default: PDFDocument } = await import('pdfkit');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 54,
      info: { Title: content.title, Creator: 'WorkOS' },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(18).text(content.title);
    if (content.contact) {
      const contactLine = [
        content.contact.name,
        content.contact.email,
        content.contact.phone,
        content.contact.location,
        ...(content.contact.links ?? []),
      ].filter(Boolean).join(' · ');
      if (contactLine) {
        doc.moveDown(0.3);
        doc.font('Helvetica').fontSize(9.5).fillColor('#444444').text(contactLine, { lineGap: 1 });
        doc.fillColor('#000000');
      }
    }
    if (content.summary) {
      doc.moveDown(0.5);
      doc.font('Helvetica').fontSize(11).text(content.summary, { lineGap: 2 });
    }

    for (const section of content.sections) {
      doc.moveDown(1);
      doc.font('Helvetica-Bold').fontSize(13).text(section.title);
      doc.moveDown(0.4);
      for (const block of section.blocks) {
        doc.font('Helvetica').fontSize(10.5).text(`• ${block.text}`, { indent: 8, lineGap: 2 });
        doc.moveDown(0.3);
      }
    }

    doc.end();
  });
}
