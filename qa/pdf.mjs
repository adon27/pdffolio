// A small valid PDF for the reader checks: `pages` pages, each with the text "Hello 2026 page N".
// It also has two contents (outline) entries and, on page 1, an external link and a link to page 3.
export function makePdf(pages = 3) {
  const pageObj = (i) => 9 + i * 2
  const objs = {}
  objs[1] = '<< /Type /Catalog /Pages 2 0 R /Outlines 4 0 R >>'
  objs[2] = `<< /Type /Pages /Kids [${Array.from({ length: pages }, (_, i) => `${pageObj(i)} 0 R`).join(' ')}] /Count ${pages} >>`
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  objs[4] = '<< /Type /Outlines /First 5 0 R /Last 6 0 R /Count 2 >>'
  objs[5] = `<< /Title (Chapter 1) /Parent 4 0 R /Next 6 0 R /Dest [${pageObj(0)} 0 R /Fit] >>`
  objs[6] = `<< /Title (Chapter 2) /Parent 4 0 R /Prev 5 0 R /Dest [${pageObj(1)} 0 R /Fit] >>`
  objs[7] = '<< /Type /Annot /Subtype /Link /Rect [72 740 300 770] /Border [0 0 0] /A << /S /URI /URI (https://example.com/) >> >>'
  objs[8] = `<< /Type /Annot /Subtype /Link /Rect [72 700 300 730] /Border [0 0 0] /Dest [${pageObj(pages - 1)} 0 R /Fit] >>`
  for (let i = 0; i < pages; i++) {
    const text = `BT /F1 28 Tf 72 600 Td (Hello 2026 page ${i + 1}) Tj ET`
    objs[pageObj(i)] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageObj(i) + 1} 0 R /Resources << /Font << /F1 3 0 R >> >>${i === 0 ? ' /Annots [7 0 R 8 0 R]' : ''} >>`
    objs[pageObj(i) + 1] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`
  }
  const count = 8 + pages * 2
  let out = '%PDF-1.4\n'
  const offsets = []
  for (let n = 1; n <= count; n++) {
    offsets.push(out.length)
    out += `${n} 0 obj\n${objs[n]}\nendobj\n`
  }
  const xref = out.length
  out += `xref\n0 ${count + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
