import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import fs from 'fs';
import path from 'path';

async function testFont() {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const regPath = path.join(__dirname, '..', 'src', 'lib', 'fonts', 'NotoSans-Regular.ttf');
  const boldPath = path.join(__dirname, '..', 'src', 'lib', 'fonts', 'NotoSans-Bold.ttf');

  const regBase64 = fs.readFileSync(regPath).toString('base64');
  const boldBase64 = fs.readFileSync(boldPath).toString('base64');

  doc.addFileToVFS('NotoSans-Regular.ttf', regBase64);
  doc.addFileToVFS('NotoSans-Bold.ttf', boldBase64);

  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
  doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');

  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(16);
  doc.text('HARITHA ENTERPRISES', 12, 15);

  doc.setFont('NotoSans', 'normal');
  doc.setFontSize(10);
  doc.text('Testing Indian Currency: ₹1,79,990 | ₹1,59,992 | ₹50,000', 12, 25);

  autoTable(doc, {
    startY: 35,
    head: [['SL.', 'BRAND', 'CATEGORY', 'MODEL', 'QTY', 'MRP (₹)', 'BEST PRICE (₹)', 'TOTAL (₹)']],
    body: [
      ['1', 'BOSCH', 'MICROWAVE', 'BEL554MH2I', '1', '₹1,79,990', '₹1,59,992', '₹1,59,992'],
    ],
    styles: {
      font: 'NotoSans',
    },
    headStyles: {
      font: 'NotoSans',
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  const outPath = path.join(__dirname, '..', 'test_font_output.pdf');
  const buffer = Buffer.from(doc.output('arraybuffer'));
  fs.writeFileSync(outPath, buffer);
  console.log(`Generated test font PDF at ${outPath} (${buffer.length} bytes)`);
}

testFont().catch(console.error);
