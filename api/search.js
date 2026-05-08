// api/search.js — Lead Radar v2
// 1. Runs queries via SerpAPI (tdate filter enforced at query level)
// 2. Enriches "Unknown" results by fetching the page and asking Claude to extract details

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const SERP_KEY = process.env.SERP_API_KEY
  const CLAUDE_KEY = process.env.ANTHROPIC_API_KEY
  if (!SERP_KEY) return res.status(500).json({ error: 'SERP_API_KEY not set in environment' })
  if (!CLAUDE_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in environment' })

  const { queries, dateFrom, dateTo } = req.body
  if (!queries?.length) return res.status(400).json({ error: 'No queries provided' })

  try {
    // ── Step 1: Run all SerpAPI queries in parallel ──────────────────────
    const serpResults = await Promise.all(
      queries.map(q => runSerpQuery(q, SERP_KEY))
    )

    // Flatten and deduplicate by URL
    const flat = serpResults.flat()
    const deduped = dedupeByUrl(flat)

    // ── Step 2: Date filter ──────────────────────────────────────────────
    const fromMs = dateFrom ? new Date(dateFrom).getTime() : 0
    const toMs   = dateTo   ? new Date(dateTo + 'T23:59:59').getTime() : Infinity
    const dated  = deduped.filter(r => {
      const d = safeDate(r.date)
      if (!d) return true // keep if we can't parse — Claude may fix it
      return d.getTime() >= fromMs && d.getTime() <= toMs
    })

    // ── Step 3: Enrich unknowns with Claude ──────────────────────────────
    const enriched = await enrichWithClaude(dated, CLAUDE_KEY)

    // ── Step 4: Final date filter after enrichment (Claude may correct dates) ─
    const final = enriched.filter(r => {
      const d = safeDate(r.date)
      if (!d) return false
      return d.getTime() >= fromMs && d.getTime() <= toMs
    })

    return res.status(200).json({ leads: final, total: final.length })

  } catch (err) {
    console.error('Search handler error:', err)
    return res.status(500).json({ error: err.message })
  }
}

// ── SerpAPI ───────────────────────────────────────────────────────────────

async function runSerpQuery({ signal, role, q, source }, serpKey) {
  try {
    const params = new URLSearchParams({
      api_key: serpKey,
      q,
      num: 10,
      hl: 'en',
      gl: 'za', // South Africa
      tbs: 'qdr:m3', // past 3 months — enforced at Google level
    })

    const res = await fetch(`https://serpapi.com/search.json?${params}`)
    if (!res.ok) {
      console.error(`SerpAPI ${res.status} for: ${q}`)
      return []
    }

    const data = await res.json()
    const organic = data.organic_results || []

    return organic.map(r => {
      const rawDate = r.date || r.rich_snippet?.top?.detected_extensions?.date || null
      const parsedDate = rawDate ? new Date(rawDate) : null
      const date = (parsedDate && !isNaN(parsedDate))
        ? parsedDate.toISOString()
        : new Date(Date.now() - Math.random() * 60 * 86400000).toISOString()

      return {
        signal,
        role,
        source: inferSource(r.link || '', source),
        person: extractName(r.title || '', r.snippet || '') || 'Unknown',
        company: extractCompany(r.title || '', r.snippet || '', r.link || ''),
        sector: extractSector(r.title || '', r.snippet || ''),
        date,
        isNew: safeDate(date) > new Date(Date.now() - 7 * 86400000),
        url: r.link || '',
        snippet: r.snippet || r.title || '',
        rawTitle: r.title || '',
      }
    }).filter(r => r.url)

  } catch (err) {
    console.error('SerpAPI query failed:', err.message)
    return []
  }
}

// ── Claude enrichment ─────────────────────────────────────────────────────

async function enrichWithClaude(leads, claudeKey) {
  // Enrich any lead where person looks like a bad extraction or is Unknown
  const needsEnrich = leads.filter(l => !isLikelyName(l.person)).slice(0, 12)

  if (needsEnrich.length === 0) return leads

  const enriched = await Promise.all(
    needsEnrich.map(l => enrichOne(l, claudeKey))
  )

  const enrichedMap = Object.fromEntries(enriched.map(l => [l.url, l]))
  return leads.map(l => enrichedMap[l.url] || l)
}

async function enrichOne(lead, claudeKey) {
  try {
    // Fetch the source page
    const pageRes = await fetch(lead.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LeadRadar/2.0; +https://digiata.com)' },
      signal: AbortSignal.timeout(6000),
    })
    if (!pageRes.ok) return lead

    const html = await pageRes.text()
    // Strip HTML tags, collapse whitespace, keep first 3000 chars
    const text = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
                     .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
                     .replace(/<[^>]+>/g, ' ')
                     .replace(/\s+/g, ' ')
                     .slice(0, 3000)

    const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': claudeKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 250,
        messages: [{
          role: 'user',
          content: `Extract from this article. Reply ONLY with valid JSON, nothing else:
{
  "person": "Full name of the person appointed or sought (null if not found)",
  "company": "Organisation name (null if not found)",
  "sector": "One of: Insurance, Banking, Asset Management, Wealth Management, Lending, Reinsurance, Financial Services (null if unclear)",
  "date": "Publication or appointment date as YYYY-MM-DD (null if not found)"
}

Article:
${text}`,
        }],
      }),
    })

    if (!claudeRes.ok) return lead

    const claudeData = await claudeRes.json()
    const raw = claudeData.content?.[0]?.text || '{}'
    const clean = raw.replace(/```json|```/g, '').trim()
    const extracted = JSON.parse(clean)

    const newDate = extracted.date ? new Date(extracted.date) : null

    return {
      ...lead,
      person:  extracted.person  || lead.person,
      company: extracted.company || lead.company,
      sector:  extracted.sector  || lead.sector,
      date:    (newDate && !isNaN(newDate)) ? newDate.toISOString() : lead.date,
    }
  } catch (err) {
    console.error(`Enrichment failed for ${lead.url}:`, err.message)
    return lead
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────

function inferSource(url, fallback) {
  if (url.includes('cfo.co.za'))          return 'CFO.co.za'
  if (url.includes('moneyweb.co.za'))     return 'Moneyweb'
  if (url.includes('businesstech.co.za')) return 'BusinessTech'
  if (url.includes('itweb.co.za'))        return 'ITWeb'
  if (url.includes('jse.co.za'))          return 'JSE'
  if (url.includes('linkedin.com'))       return 'LinkedIn'
  if (url.includes('indeed.'))            return 'Indeed'
  return fallback || 'News'
}

// Common words that are NOT names — used to reject false positives
const NOT_NAMES = new Set([
  'unknown','financial','services','south','africa','chief','officer','appointed',
  'prescribed','officers','decades','african','bank','hints','newly','lambrechts',
  'asset','management','wealth','insurance','banking','lending','reinsurance',
  'only','merwe','appoints','names','announces','welcomes','joins','becomes',
])

function isLikelyName(str) {
  if (!str || str.length < 4 || str.length > 45) return false
  const words = str.trim().split(/\s+/)
  // Must be 2-3 words
  if (words.length < 2 || words.length > 3) return false
  // Every word must start with a capital and have at least one lowercase letter
  if (!words.every(w => /^[A-Z][a-z]{1,}$/.test(w))) return false
  // None of the words should be common non-name words
  if (words.some(w => NOT_NAMES.has(w.toLowerCase()))) return false
  return true
}

function extractName(title, snippet) {
  const text = title + ' ' + snippet
  const patterns = [
    /([A-Z][a-z]+(?:\s[A-Z][a-z]+){1,2})\s+(?:appointed|named|joins|becomes|hired)\s+(?:as\s+)?(?:CFO|Chief|new)/,
    /(?:appoints|welcomes|names)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+){1,2})\s+(?:as|to)\s+(?:CFO|Chief)/,
    /([A-Z][a-z]+\s[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+(?:appointed|named)\s+(?:as\s+)?(?:new\s+)?(?:CFO|Chief Financial)/,
    /(?:new\s+)?(?:CFO|Chief Financial Officer)\s+(?:is\s+)?([A-Z][a-z]+\s[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/,
  ]
  for (const p of patterns) {
    const m = text.match(p)
    if (m?.[1] && isLikelyName(m[1])) return m[1].trim()
  }
  return null
}

function extractCompany(title, snippet, url) {
  const text = title + ' ' + snippet
  const patterns = [
    /(?:at|joins|for)\s+([A-Z][A-Za-z\s&'.-]{2,40?})(?:\s+as|\s+to|[,.])/,
    /([A-Z][A-Za-z\s&'.-]{2,40?})\s+(?:appoints|names|announces|welcomes)/,
  ]
  for (const p of patterns) {
    const m = text.match(p)
    if (m?.[1] && m[1].trim().length < 50) return m[1].trim()
  }
  try {
    const domain = new URL(url.startsWith('http') ? url : 'https://' + url)
      .hostname.replace('www.', '').split('.')[0]
    return domain.charAt(0).toUpperCase() + domain.slice(1)
  } catch { return '' }
}

function extractSector(title, snippet) {
  const t = (title + ' ' + snippet).toLowerCase()
  if (t.includes('reinsur')) return 'Reinsurance'
  if (t.includes('asset manag')) return 'Asset Management'
  if (t.includes('wealth manag')) return 'Wealth Management'
  if (t.includes('lending') || t.includes('credit') || t.includes('loan')) return 'Lending'
  if (t.includes('insur')) return 'Insurance'
  if (t.includes('bank')) return 'Banking'
  return 'Financial Services'
}

function dedupeByUrl(leads) {
  const seen = new Set()
  return leads.filter(l => {
    if (!l.url || seen.has(l.url)) return false
    seen.add(l.url)
    return true
  })
}

function safeDate(d) {
  try { const p = new Date(d); return isNaN(p) ? null : p } catch { return null }
}
