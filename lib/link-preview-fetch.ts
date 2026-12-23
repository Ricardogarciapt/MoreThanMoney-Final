import type { LinkPreviewData } from "@/lib/link-preview-types"
import { getHostname, normalizeUrlForHref } from "@/lib/url-utils"
import { youtubeId, previewDoYoutube, playlistYoutube, type OEmbedYoutube } from "@/lib/social/youtube"

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
}

function metaContent(html: string, property: string): string | null {
  const patterns = [
    new RegExp(
      `<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+name=["']${property}["'][^>]+content=["']([^"']+)["']`,
      "i"
    ),
  ]
  for (const re of patterns) {
    const m = html.match(re)
    if (m?.[1]) return decodeHtmlEntities(m[1].trim())
  }
  return null
}

function titleTag(html: string): string | null {
  const m = html.match(/<title[^>]*>([^<]+)<\/title>/i)
  return m?.[1] ? decodeHtmlEntities(m[1].trim()) : null
}

function resolveImageUrl(image: string | null, baseUrl: string): string | null {
  if (!image) return null
  try {
    return new URL(image, baseUrl).toString()
  } catch {
    return image.startsWith("http") ? image : null
  }
}

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (h === "localhost" || h.endsWith(".local")) return true
  if (h === "127.0.0.1" || h.startsWith("10.") || h.startsWith("192.168.")) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true
  // Metadados da cloud, «0.0.0.0», loopback 127/8 e IPv6 local (auditoria 23/12/2026).
  if (h.startsWith("169.254.") || h.startsWith("127.") || h.startsWith("0.") || h === "0") return true
  if (h === "metadata.google.internal" || h.endsWith(".internal")) return true
  if (h.startsWith("[")) {
    const v6 = h.slice(1, -1)
    if (v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("::ffff:")) return true
  }
  return false
}

/** Obtém metadados Open Graph / Twitter de uma URL pública. */
export async function fetchLinkPreview(urlInput: string): Promise<LinkPreviewData | null> {
  const url = normalizeUrlForHref(urlInput)
  if (!url) return null

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }

  if (isPrivateHost(parsed.hostname)) return null

  // YouTube não dá OpenGraph ao bot (página de consentimento): usa-se o oEmbed oficial e, à
  // falta dele, a thumbnail pelo id do vídeo — ver lib/social/youtube.ts (05/10/2026).
  const ytId = youtubeId(url)
  if (ytId) {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 5_000)
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, { signal: ctl.signal })
      const o = r.ok ? ((await r.json()) as OEmbedYoutube) : null
      return previewDoYoutube(url, ytId, o)
    } catch {
      return previewDoYoutube(url, ytId, null)
    } finally {
      clearTimeout(t)
    }
  }

  // Playlists do YouTube: a página não dá og:image ao bot, e sem id de vídeo não há thumbnail.
  // Usa-se o oEmbed (título e autor) e, se não vier, um cartão com o nome «Playlist no YouTube».
  if (playlistYoutube(url)) {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 5_000)
    let o: OEmbedYoutube | null = null
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, { signal: ctl.signal })
      o = r.ok ? ((await r.json()) as OEmbedYoutube) : null
    } catch {
      o = null
    } finally {
      clearTimeout(t)
    }
    return {
      url,
      title: o?.title?.trim() || "Playlist no YouTube",
      description: o?.author_name?.trim() || null,
      image: o?.thumbnail_url || null,
      siteName: "YouTube",
    }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)

  try {
    // Redirecionamentos seguidos à mão: com "follow" um site público podia mandar o pedido para um
    // endereço interno e saltar o isPrivateHost (auditoria 23/12/2026).
    let atual = url
    let res: Response | null = null
    for (let salto = 0; salto < 4; salto++) {
      const r = await fetch(atual, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; MoreThanMoneyBot/1.0; +https://www.morethanmoney.pt)",
          Accept: "text/html,application/xhtml+xml",
        },
      })
      const destino = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null
      if (!destino) {
        res = r
        break
      }
      let seguinte: URL
      try {
        seguinte = new URL(destino, atual)
      } catch {
        return { url, siteName: getHostname(url), title: getHostname(url) }
      }
      if (!/^https?:$/.test(seguinte.protocol) || isPrivateHost(seguinte.hostname)) {
        return { url, siteName: getHostname(url), title: getHostname(url) }
      }
      atual = seguinte.toString()
    }
    if (!res) return { url, siteName: getHostname(url), title: getHostname(url) }

    if (!res.ok) {
      return { url, siteName: getHostname(url), title: getHostname(url) }
    }

    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { url, siteName: getHostname(url), title: getHostname(url) }
    }

    const html = (await res.text()).slice(0, 500_000)
    const finalUrl = res.url || atual

    const title =
      metaContent(html, "og:title") ||
      metaContent(html, "twitter:title") ||
      titleTag(html) ||
      getHostname(finalUrl)

    const description =
      metaContent(html, "og:description") ||
      metaContent(html, "twitter:description") ||
      metaContent(html, "description")

    const image = resolveImageUrl(
      metaContent(html, "og:image") ||
        metaContent(html, "twitter:image") ||
        metaContent(html, "twitter:image:src"),
      finalUrl
    )

    const siteName =
      metaContent(html, "og:site_name") || getHostname(finalUrl)

    return {
      url: finalUrl,
      title,
      description,
      image,
      siteName,
    }
  } catch {
    return { url, siteName: getHostname(url), title: getHostname(url) }
  } finally {
    clearTimeout(timeout)
  }
}
