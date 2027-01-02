import { PAGE_ARTICLE_LIMIT, PAGE_DESCRIPTION_LIMIT, PAGE_TITLE_LIMIT, type PageSnapshot } from './nexus-store'
import { Capacitor, registerPlugin } from '@capacitor/core'

const MAX_HTML_BYTES = 1024 * 1024
const TIMEOUT_MS = 8000
const BLOCKS = 'address, article, blockquote, div, h1, h2, h3, h4, h5, h6, li, p, pre, section, tr'
const nativeArticle = registerPlugin<{ download(options: { url: string }): Promise<{ html: string }> }>('ReadArticle')

function cleanText(text: string) {
  return text.replace(/[^\S\n]+/g, ' ').replace(/ *\n+ */g, '\n').trim()
}

function extractPage(html: string, full=false, preview?:URL, allowParagraphs=false): PageSnapshot & {image?:string} {
  // Template contents stay detached. Only extracted strings leave this function.
  const template = document.createElement('template')
  template.innerHTML = html
  const content = template.content
  const meta = (selector: string) => content.querySelector(selector)?.getAttribute('content')?.trim() ?? ''
  const title = cleanText(content.querySelector('title')?.textContent?.trim() || meta('meta[property="og:title"]')).slice(0, PAGE_TITLE_LIMIT)
  const description = cleanText(meta('meta[name="description"]') || meta('meta[property="og:description"]')).slice(0, PAGE_DESCRIPTION_LIMIT)
  const heading = content.querySelector('h1')?.textContent?.trim() ?? ''
  const accessPrompt = /^(?:sign[ -]?in\b|log[ -]?in\b|log[ -]?on\b|access denied\b|just a moment\b|subscribe to (?:continue|read)\b)/i
  if (accessPrompt.test(title) || accessPrompt.test(heading)) throw new Error('This page requires access before its text can be saved.')
  const hasPassword = !!content.querySelector('input[type="password" i]')
  for (const element of content.querySelectorAll('script, style, noscript, template, svg, iframe, object, embed, nav, aside, footer, form, [hidden], [aria-hidden="true" i], [inert]')) {
    element.remove()
  }
  for (const element of content.querySelectorAll(BLOCKS)) element.append('\n')
  for (const element of content.querySelectorAll('br')) element.replaceWith('\n')

  let articleText = ''
  for (const selector of ['article', 'main, [role="main"]']) {
    for (const candidate of content.querySelectorAll(selector)) {
      const text = cleanText(candidate.textContent ?? '')
      if (text.length > articleText.length) articleText = text
    }
    if (articleText.length >= 60) break
  }
  if (articleText.length < 60 && allowParagraphs && !hasPassword) {
    articleText = Array.from(content.querySelectorAll('p, blockquote'))
      .filter(element => !element.parentElement?.closest('blockquote'))
      .map(element => cleanText(element.textContent ?? ''))
      .filter(Boolean)
      .join('\n\n')
  }
  if (articleText.length < 60) articleText = ''
  if (!articleText && hasPassword) throw new Error('This page requires access before its text can be saved.')
  if (!title && !description && !articleText) throw new Error('This page has no readable text or page details.')
  let image:string|undefined
  if(preview){
    const raw=meta('meta[property="og:image"]')
    try{
      const src=new URL(raw,preview)
      if(raw&&src.origin===preview.origin&&!src.username&&!src.password&&!src.search)image=src.href
    }catch{}
  }
  return { ...(image?{image}:{}),title, description, articleText:preview?'': full ? articleText : articleText.slice(0, PAGE_ARTICLE_LIMIT), fetchedAt: Date.now() }
}

async function readHtml(response: Response) {
  if (Number(response.headers.get('content-length')) > MAX_HTML_BYTES) {
    throw new Error('This page is too large to save.')
  }
  if (!response.body) throw new Error('This page did not return readable content.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let html = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_HTML_BYTES) throw new Error('This page is too large to save.')
      html += decoder.decode(value, { stream: true })
    }
    return html + decoder.decode()
  } finally {
    reader.releaseLock()
  }
}

export async function fetchPageSnapshot(input: string, signal: AbortSignal, purpose?:'presentation'|'preview'): Promise<PageSnapshot & {image?:string}> {
  const url = new URL(input)
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Page text can only be saved from HTTPS links without embedded credentials.')
  }
  url.hash = ''
  const request = new AbortController()
  const cancel = () => request.abort(signal.reason)
  if (signal.aborted) cancel()
  else signal.addEventListener('abort', cancel, { once: true })
  const timeout = window.setTimeout(() => request.abort(new DOMException('The page took too long to read.', 'TimeoutError')), TIMEOUT_MS)
  try {
    let response: Response
    try {
      response = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: request.signal })
    } catch {
      request.signal.throwIfAborted()
      throw new Error('Drop could not read this page. The site may block browser access, or you may be offline.')
    }
    if (response.status === 401 || response.status === 403) throw new Error('This page requires access before its text can be saved.')
    if (!response.ok) throw new Error('This page is unavailable.')
    if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'text/html') {
      throw new Error('This link does not return an HTML page.')
    }
    const html = await readHtml(response)
    request.signal.throwIfAborted()
    return extractPage(html,purpose==='presentation',purpose==='preview'?url:undefined)
  } catch (error) {
    request.signal.throwIfAborted()
    throw error
  } finally {
    window.clearTimeout(timeout)
    signal.removeEventListener('abort', cancel)
    request.abort()
  }
}

export async function fetchReadingArticle(input: string, signal: AbortSignal): Promise<PageSnapshot> {
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`)
  } catch {
    throw new Error('Enter a valid article link.')
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Use a public HTTPS article link.')
  }
  url.hash = ''
  if (Capacitor.getPlatform() !== 'android') return fetchPageSnapshot(url.href, signal)
  signal.throwIfAborted()
  const { html } = await nativeArticle.download({ url: url.href })
  signal.throwIfAborted()
  return extractPage(html, false, undefined, true)
}

export function canPreview(url:URL){
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)&&
    !/\.(?:local|internal|localhost|lan|home|test|invalid|onion)$/i.test(url.hostname)&&
    !/(?:unsubscribe|confirm|activate|sign[-_]?out|logout|reset|verify|token|invite|delete|[a-z0-9_-]{32,})/i.test(url.pathname)
}
