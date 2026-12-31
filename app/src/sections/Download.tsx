import { useEffect, useState, type ReactNode } from 'react'
import BounceText, { FlowerMark } from '../components/BounceText'
import Reveal from '../components/Reveal'
import { useLang } from '../i18n'
import { RELEASES_URL, REPO_URL } from '../links'

const OWNER_REPO = REPO_URL.replace('https://github.com/', '')
const API_URL = `https://api.github.com/repos/${OWNER_REPO}/releases/latest`

interface Asset {
  name: string
  github: string
  url: string
  size: number
}

interface ReleaseInfo {
  tag: string
  date: string
  assets: Asset[]
}

type PlatformKey = 'mac' | 'win' | 'linux'

const platforms: { key: PlatformKey, arch: string, suffix: RegExp, format: string }[] = [
  { key: 'mac', arch: 'Apple Silicon', suffix: /_(?:mac|darwin)_arm64\.dmg$/, format: 'DMG' },
  { key: 'mac', arch: 'Intel', suffix: /_(?:mac|darwin)_x64\.dmg$/, format: 'DMG' },
  { key: 'win', arch: '10 / 11 · x64', suffix: /_win(?:32)?_x64\.exe$/, format: 'EXE' },
  { key: 'linux', arch: 'x64', suffix: /_linux_amd64\.deb$/, format: 'DEB' },
  { key: 'linux', arch: 'ARM64', suffix: /_linux_arm64\.deb$/, format: 'DEB' },
]

function formatSize(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const ICONS: Record<PlatformKey, ReactNode> = {
  mac: (
    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor" aria-hidden>
      <path d="M17.05 12.54c-.03-2.89 2.36-4.27 2.47-4.34-1.35-1.97-3.44-2.24-4.18-2.27-1.78-.18-3.47 1.05-4.37 1.05-.9 0-2.29-1.02-3.77-1-1.94.03-3.72 1.13-4.72 2.86-2.01 3.49-.51 8.66 1.45 11.5.96 1.39 2.1 2.95 3.6 2.89 1.45-.06 2-.93 3.75-.93s2.25.93 3.78.9c1.56-.03 2.55-1.41 3.5-2.8 1.1-1.61 1.55-3.17 1.58-3.25-.04-.02-3.03-1.16-3.09-4.61ZM14.16 4.06c.8-.97 1.34-2.32 1.19-3.66-1.15.05-2.55.77-3.38 1.73-.74.86-1.39 2.23-1.22 3.55 1.29.1 2.6-.65 3.41-1.62Z" />
    </svg>
  ),
  win: (
    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor" aria-hidden>
      <path d="M3 5.5 10.5 4.4v7.1H3V5.5Zm9 7.5H3v6l7.5 1.1V13Zm1.5-9.9L21 1.5v10h-7.5V3.1Zm7.5 9.9v9.4l-7.5-1.4v-8H21Z" />
    </svg>
  ),
  linux: (
    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor" aria-hidden>
      <path d="M12.5 1.6c-1.5 0-2.7 1.2-2.9 2.8-.1.7-.1 1.5-.3 2.1-.3 1-1 1.9-1.3 2.9-.2.7-.3 1.5-.4 2.2-.1.6-.2 1.3-.5 1.8-.3.6-.8 1.1-1.2 1.7-.3.4-.6.9-.8 1.4-.2.6-.3 1.3-.2 1.9.1.5.4 1.1.8 1.3.4.3 1 .4 1.5.5.6.2 1.2.3 1.9.4.8.1 1.6.2 2.4.2 1.3 0 2.6-.1 3.8-.4.7-.2 1.4-.5 1.9-1 .4-.4.6-1 .5-1.6-.1-.7-.5-1.3-.9-1.9-.4-.6-.9-1.2-1.2-1.8-.3-.6-.4-1.2-.5-1.9-.1-.8-.2-1.6-.4-2.4-.2-1-.7-1.9-1-2.9-.2-.7-.2-1.4-.3-2.1-.2-1.6-1.3-2.8-2.6-2.9l-.5-.1Zm-1.9 3.5c.5-.1 1 .1 1.1.6.1.5-.2 1-.7 1.1-.5.1-1-.2-1.1-.6-.1-.5.2-1 .7-1.1Zm3.4 0c.5-.1 1 .2 1.1.6.1.5-.2 1-.7 1.1-.5.1-1-.1-1.1-.6-.1-.5.2-1 .7-1.1Zm-3.2 2.1c.5-.3 1.1-.4 1.7-.3.6.1 1.1.4 1.4.9.1.2.1.4-.1.6-.3.2-.8.1-1.2 0-.5-.1-1.1 0-1.5.3-.2.1-.4.1-.5-.1-.1-.2-.1-.4 0-.6.1-.4.1-.6.2-.8Zm-4.3 8.1c.4-.3.9-.6 1.4-.7.5-.1 1-.1 1.5 0 .4.1.7.3.9.6.1.2.1.5-.1.7-.3.3-.8.4-1.3.4-.6 0-1.2-.1-1.7-.3-.3-.1-.6-.3-.7-.5v-.2Zm5.9-.3c.4-.2.9-.4 1.4-.4.5 0 1 .1 1.4.3.3.2.6.4.7.7.1.3-.1.6-.3.7-.4.2-.9.2-1.3.2-.5 0-1.1-.1-1.5-.3-.3-.1-.5-.3-.6-.5 0-.3 0-.5.2-.7Z" />
    </svg>
  ),
}

export default function Download() {
  const { t, lang } = useLang()
  const [release, setRelease] = useState<ReleaseInfo | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'empty'>('loading')

  useEffect(() => {
    let cancelled = false
    const local = location.hostname === "anime2real.cn"
    const manifest = "/livetalk/release.json"
    const sources = local
      ? [manifest]
      : ["https://anime2real.cn" + manifest, API_URL]
    async function load() {
      for (const url of sources) {
        if (cancelled) return
        try {
          const response = await fetch(url, { signal: AbortSignal.timeout(6000) })
          if (!response.ok) continue
          const data = await response.json()
          const assets: Asset[] = []
          for (const file of data.assets) {
            if (!platforms.some(p => p.suffix.test(file.name)) || !/^[a-zA-Z0-9_.-]+$/.test(file.name)) continue
            const github = REPO_URL + "/releases/download/" + data.tag_name + "/" + file.name
            if (file.browser_download_url !== github) continue
            const mirror = "https://download.anime2real.cn/chobits/updates/livetalk/" + file.name
            assets.push({ name: file.name, size: file.size, github,
              url: file.mirror === mirror ? mirror : github })
          }
          if (cancelled) return
          if (!assets.length) continue
          setRelease({tag: data.tag_name, date: data.published_at.slice(0, 10), assets})
          setState("ready")
          return
        } catch {
          // GitHub Pages can still use the public API during a portal outage.
        }
      }
      if (!cancelled) setState("empty")
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const fast = { zh: "高速下载", ja: "高速", en: "Fast" }[lang]
  const alternate = { zh: "GitHub 备用下载", ja: "GitHub から入手", en: "Download via GitHub" }[lang]

  const cards = platforms.flatMap(platform => {
    const asset = release?.assets.find(item => platform.suffix.test(item.name))
    return asset ? [{ ...platform, asset }] : []
  })

  return (
    <section id="download" className="noise bg-[var(--mint)]">
      <div className="mx-auto max-w-7xl px-4 py-20 md:px-6 md:py-28">
        <Reveal className="text-center">
          <p className="font-display text-sm tracking-[0.3em] text-[var(--ink-soft)]">{t.download.kicker}</p>
          <h2 className="font-display mt-3 text-4xl tracking-wide md:text-6xl">
            <BounceText text={t.download.title} />
          </h2>
          {state === 'ready' && release ? (
            <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[var(--ink-soft)]">
              <span className="tag-pill !bg-[var(--pink)]">{release.tag}</span>
              {t.download.released} {release.date}
            </p>
          ) : null}
        </Reveal>

        {state === 'loading' && <p className="mt-12 text-center">{t.download.loading}</p>}
        {state === 'ready' && (
          <div className={`mx-auto mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-3 ${
            cards.length === 5 ? 'lg:grid-cols-5' : 'max-w-6xl lg:grid-cols-4'
          }`}>
            {cards.map(({ key, arch, asset, format }, index) => (
              <Reveal key={asset.name} delay={index * 75}>
                <div className="card-line hover-lift flex h-full flex-col items-center rounded-[24px] bg-white px-3 py-7 text-center xl:px-5">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--cream)]">
                    {ICONS[key]}
                  </div>
                  <h3 className="font-display mt-4 text-2xl tracking-wide">
                    {{ mac: 'macOS', win: 'Windows', linux: 'Linux' }[key]}
                  </h3>
                  <p className="mt-1 text-sm font-bold text-[var(--ink-soft)]">{arch}</p>
                  <a href={asset.url}
                    aria-label={`${asset.url === asset.github ? 'GitHub' : fast} · ${asset.name}`}
                    className="btn-pill btn-pill--dark mt-6 w-full justify-center !px-2 !text-[13px]">
                    ↓ {asset.url === asset.github ? 'GitHub' : fast} · {format}
                  </a>
                  <div className="mt-2 text-xs">
                    {formatSize(asset.size)}
                    {asset.url !== asset.github && (
                      <> · <a className="underline underline-offset-2" href={asset.github}
                        aria-label={`${alternate} · ${asset.name}`}>{alternate}</a></>
                    )}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        )}

        {state === 'empty' ? (
          <Reveal delay={200}>
            <div className="card-line mx-auto mt-10 flex max-w-2xl flex-col items-center gap-4 rounded-[24px] bg-[var(--cream)] px-8 py-8 text-center md:flex-row md:text-left">
              <FlowerMark className="heartbeat h-10 w-10 shrink-0 text-[var(--pink-deep)]" />
              <div>
                <p className="font-display text-xl tracking-wide">{t.download.emptyTitle}</p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--ink-soft)]">{t.download.emptyBody}</p>
                <a href={RELEASES_URL} className="mt-3 inline-block text-sm font-bold text-[var(--pink-deep)] underline">
                  {t.download.emptyLink}
                </a>
              </div>
            </div>
          </Reveal>
        ) : null}
      </div>
    </section>
  )
}
