import { useEffect, useMemo, useRef, useState } from 'react'
import { addDocs, buildHtml, DEFAULT_BUTTON, DEFAULT_MORE, detectLook, setField, clearFingerprint, fingerprint, isPdfBytes, matchFile, setFingerprint, DEFAULT_KICK, groupNames, move, normalizeYear, parseExisting, parseLines, renameGroup, setLabel, wrapHtml } from './lib.js'

const KEY = 'pdffolio-card-generator-v1'
const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]')
    const rows = Array.isArray(v) ? v : Array.isArray(v.rows) ? v.rows : []
    return {
      rows: rows.filter((r) => r && typeof r.pdf === 'string').map((r) => ({ tag: '', date: '', ...r })),
      style: v && ['accordion', 'list', 'pills'].includes(v.look) ? v.look : 'cards',
      button: v && typeof v.button === 'string' && v.button ? v.button : DEFAULT_BUTTON,
      more: v && Number.isFinite(Number(v.more)) ? Math.max(0, Math.min(50, Math.floor(Number(v.more)))) : DEFAULT_MORE,
      overflow: v && v.overflow === 'scroll' ? 'scroll' : 'more',
    }
  } catch {
    return { rows: [], style: 'cards', button: DEFAULT_BUTTON, more: DEFAULT_MORE, overflow: 'more' }
  }
}

export default function App() {
  const [start] = useState(load)
  const [rows, setRows] = useState(start.rows)
  const [style, setStyle] = useState(start.style)
  const [button, setButton] = useState(start.button)
  const [more, setMore] = useState(start.more)
  const [overflow, setOverflow] = useState(start.overflow)
  const [restored] = useState(() => start.rows.length)
  const [defaultTag, setDefaultTag] = useState('')
  const [group, setGroup] = useState('')
  const [links, setLinks] = useState('')
  const [where, setWhere] = useState('top')
  const [kick, setKick] = useState(DEFAULT_KICK)
  const [existing, setExisting] = useState('')
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')
  const outRef = useRef(null)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ rows, look: style, button, more, overflow }))
    } catch {
      /* private window: the list simply is not remembered */
    }
  }, [rows, style, button, more, overflow])

  const body = useMemo(() => buildHtml(rows, { look: style, button, more, overflow }), [rows, style, button, more, overflow])
  const code = useMemo(() => wrapHtml(body), [body])
  const names = groupNames(rows)
  const plain = rows.filter((r) => !r.group)
  const preview = useMemo(
    () => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui,sans-serif;padding:1rem">${code}`,
    [code],
  )

  const add = () => {
    const { items, bad } = parseLines(links)
    if (!items.length && !bad.length) return setNote('Paste at least one link first.')
    const r = addDocs(rows, { group, items, where, kick, defaultTag })
    setRows(r.rows)
    const parts = [`Added ${r.added} ${r.added === 1 ? 'document' : 'documents'}${group.trim() ? ` to ${normalizeYear(group)}` : ''}.`]
    if (r.skipped.length) parts.push(`Skipped ${r.skipped.length} already there: ${r.skipped.join(', ')}.`)
    if (bad.length) parts.push(`Ignored ${bad.length} ${bad.length === 1 ? 'line' : 'lines'} that are not https links: ${bad.join(' / ')}`)
    setNote(parts.join(' '))
    // keep only the lines that were not used, so nothing typed is lost
    setLinks(bad.join('\n'))
  }

  const loadExisting = () => {
    const found = parseExisting(existing)
    if (!found.length) return setNote('No PDF cards were found in that code.')
    if (rows.length && !window.confirm(`Replace the ${rows.length} documents in the list with the ${found.length} found in this code?`)) return
    // loaded cards take the current default look (white cards, every year shown), unless the code is already the pills look
    const look = detectLook(existing)
    setStyle(look.look === 'pills' ? 'pills' : 'cards')
    setButton(look.button)
    setMore(look.more)
    setOverflow(look.overflow)
    setRows(found)
    setNote(`Loaded ${found.length} ${found.length === 1 ? 'card' : 'cards'} from the page code.`)
  }

  // PDF files dropped into a section are read here, fingerprinted, and matched to that section's documents by name
  const checkFiles = async (files, section) => {
    let next = rows
    const matched = []
    const lost = []
    const notPdf = []
    for (const f of files) {
      const buf = await f.arrayBuffer()
      if (!isPdfBytes(buf)) {
        notPdf.push(f.name)
        continue
      }
      const hit = matchFile(next, f.name, section)
      if (!hit.length) {
        lost.push(f.name)
        continue
      }
      next = setFingerprint(next, hit.map((h) => h.id), await fingerprint(buf))
      matched.push(`${f.name}${hit.length > 1 ? ` (${hit.length} cards)` : ''}`)
    }
    setRows(next)
    const parts = [`Fingerprint set for ${matched.length} of ${files.length} ${files.length === 1 ? 'file' : 'files'}${matched.length ? `: ${matched.join(', ')}` : ''}.`]
    if (lost.length) parts.push(`No card with the same name in this section for: ${lost.join(', ')}. Check the name, or drop it in the right year.`)
    if (notPdf.length) parts.push(`Not a PDF, ignored: ${notPdf.join(', ')}.`)
    setNote(parts.join(' '))
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      outRef.current?.select()
      document.execCommand('copy')
    }
    setCopied('Copied')
    setTimeout(() => setCopied(''), 2500)
  }

  const fullPreview = () => {
    const url = URL.createObjectURL(new Blob([preview], { type: 'text/html' }))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }


  const Files = ({ section, id }) => (
    <div className="files">
      <label htmlFor={id}>Add the PDF files to check <small>(the same files you uploaded to the CMS; each is matched to its card by file name)</small></label>
      <input id={id} type="file" accept="application/pdf,.pdf" multiple onChange={(e) => { checkFiles([...e.target.files], section); e.target.value = '' }} />
    </div>
  )

  const Row = ({ r }) => (
    <li className="row">
      <input aria-label="Text on the card" value={r.label} onChange={(e) => setRows(setLabel(rows, r.id, e.target.value))} />
      {true ? <input aria-label="Type tag (for example QIP)" className="tag" value={r.tag || ''} onChange={(e) => setRows(setField(rows, r.id, 'tag', e.target.value.slice(0, 40)))} placeholder="Tag" /> : null}
      {true ? <input aria-label="Date or note under the title" className="date" value={r.date || ''} onChange={(e) => setRows(setField(rows, r.id, 'date', e.target.value.slice(0, 80)))} placeholder="Date" /> : null}
      <button type="button" className="small" aria-label="Move up" onClick={() => setRows(move(rows, r.id, -1))}>↑</button>
      <button type="button" className="small" aria-label="Move down" onClick={() => setRows(move(rows, r.id, 1))}>↓</button>
      <span className={r.sha256 ? 'badge ok' : 'badge'} title={r.sha256 || 'No fingerprint: the viewer opens this document without checking it'}>{r.sha256 ? 'checked' : 'not checked'}</span>
      {r.sha256 && <button type="button" className="small" onClick={() => setRows(clearFingerprint(rows, r.id))}>Clear check</button>}
      <button type="button" className="small" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>Remove</button>
    </li>
  )

  return (
    <main>
      <h1>PDF card generator</h1>
      <p>Paste many links at once. Put them under a year (for example <b>AY 2026 - 2027</b>) so the year opens to show its documents. Then add the PDF files in each year to give every document a fingerprint: the viewer opens a document only if the file still matches it. Your list is remembered in this browser.</p>
      {restored > 0 && <p className="note">Your last list ({restored} documents) was restored. <button type="button" className="small" onClick={() => window.confirm('Clear the whole list?') && setRows([])}>Start empty</button></p>}

      <fieldset>
        <legend>1. Code already on the CMS page (optional)</legend>
        <label htmlFor="existing">Paste it to keep the cards it already has <small>(old or new viewer code both work)</small></label>
        <textarea id="existing" value={existing} onChange={(e) => setExisting(e.target.value)} />
        <button type="button" onClick={loadExisting}>Load these cards</button>
      </fieldset>

      <fieldset>
        <legend>2. Add documents</legend>
        <label htmlFor="group">Year <small>(type 2026 - 2027 and AY is added for you; leave empty for plain cards without a year)</small></label>
        <input id="group" list="groups" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="2026 - 2027" />
        <datalist id="groups">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <label htmlFor="links">PDF links, one per line <small>(optional after the link, separated by | : title, tag, date. For example: https://.../file.pdf | Quality Enhancement | QIP | 16-19 June 2026)</small></label>
        <textarea id="links" value={links} onChange={(e) => setLinks(e.target.value)} placeholder={'https://example.com/files/First__2026.pdf\nhttps://example.com/files/Second__2026.pdf'} />
        <label htmlFor="style">Look</label>
        <select id="style" value={style} onChange={(e) => setStyle(e.target.value)}>
          <option value="cards">White cards, every year shown</option>
          <option value="pills">Year pills that open white cards (View more or scroll)</option>
          <option value="list">Year tabs and a list (title, tag, date, button)</option>
          <option value="accordion">Year buttons that open to show cards</option>
        </select>
        {style === 'pills' ? (
          <>
            <label htmlFor="more">Cards shown per year before the rest is hidden <small>(0 shows all)</small></label>
            <input id="more" type="number" min="0" max="50" value={more} onChange={(e) => setMore(Math.max(0, Math.min(50, Math.floor(Number(e.target.value) || 0))))} />
            <label htmlFor="overflow">When a year has more cards</label>
            <select id="overflow" value={overflow} onChange={(e) => setOverflow(e.target.value)}>
              <option value="more">Show a "View more" button</option>
              <option value="scroll">Keep them in a list that scrolls</option>
            </select>
          </>
        ) : null}
        {style === 'list' ? (
          <>
            <label htmlFor="button">Button text</label>
            <input id="button" value={button} onChange={(e) => setButton(e.target.value.slice(0, 40))} />
          </>
        ) : null}
        <label htmlFor="deftag">Tag for the new documents <small>(optional, for example Report; a tag typed in a line wins)</small></label>
        <input id="deftag" value={defaultTag} onChange={(e) => setDefaultTag(e.target.value.slice(0, 40))} placeholder="Report" />
        <label htmlFor="kick">Small heading in the viewer</label>
        <input id="kick" value={kick} onChange={(e) => setKick(e.target.value)} />
        <label htmlFor="where">Where to put them</label>
        <select id="where" value={where} onChange={(e) => setWhere(e.target.value)}>
          <option value="top">At the top (newest first)</option>
          <option value="bottom">At the bottom</option>
        </select>
        <button type="button" onClick={add}>Add to the list</button>
        {note && <p className="note" role="status">{note}</p>}
      </fieldset>

      <h2>Your list ({rows.length})</h2>
      {!rows.length && <p><small>Nothing yet.</small></p>}
      {plain.length > 0 && (
        <section className="grp"><h3>Plain cards</h3><ul>{plain.map((r) => <Row key={r.id} r={r} />)}</ul><Files section="" id="files-plain" /></section>
      )}
      {names.map((n) => (
        <section className="grp" key={n}>
          <h3><label className="sr" htmlFor={`g-${n}`}>Year name</label><input id={`g-${n}`} defaultValue={n} onBlur={(e) => e.target.value.trim() !== n && setRows(renameGroup(rows, n, e.target.value))} /></h3>
          <ul>{rows.filter((r) => r.group === n).map((r) => <Row key={r.id} r={r} />)}</ul>
          <Files section={n} id={`files-${n}`} />
        </section>
      ))}

      <h2>Preview</h2>
      <p><small>This is the real page code with the real viewer. Click a year to open it, click a card to open the viewer. If a PDF does not load here it still works on the website (the PDF server only allows that site).</small></p>
      {code ? <iframe title="Preview" className="frame" srcDoc={preview} sandbox="allow-scripts allow-popups allow-same-origin" /> : <p><small>The preview appears when the list has a document.</small></p>}
      {code && <button type="button" className="secondary" onClick={fullPreview}>Open the preview in a new tab</button>}

      <label htmlFor="out">Code for the CMS (replace everything on the page with this)</label>
      <textarea id="out" ref={outRef} readOnly value={code || 'Add a document first.'} />
      <button type="button" onClick={copy} disabled={!code}>Copy code</button> <span role="status">{copied}</span>
    </main>
  )
}
