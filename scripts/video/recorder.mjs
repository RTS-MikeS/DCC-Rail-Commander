// Shared recorder for the tutorial videos. Each video is a script beside this one that calls record().
//
//   pnpm build && node scripts/video/intro.mjs
//
// Frames are captured with page.screenshot in a loop: Playwright's recordVideo leaves this app's window
// blank. Writes release/videos/<name>.mp4 (captions embedded as a track the viewer can turn on or off), plus
// <name>.srt (for YouTube) and <name>.vtt (for a web player). Needs ffmpeg on PATH, or FFMPEG=<path>.
// Each caption is also spoken (see tts.py for setup). VOICE=<kokoro voice> changes who, VOICE=none mutes.
// The app runs in mock mode with the tutorial layout from docs/assets/example-layout, so nothing touches
// real hardware or real saved projects.
import { _electron as electron } from 'playwright'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'fs'
import { join, resolve, dirname } from 'path'
import { tmpdir } from 'os'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = join(ROOT, 'release/videos')
const SEED = join(ROOT, 'docs/assets/example-layout')
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
const VOICE = process.env.VOICE ?? 'am_eric'
const PYTHON = join(ROOT, 'release/tts', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
const SIZE = { width: 1600, height: 900 }
const { ELECTRON_RUN_AS_NODE: _ern, ...ENV } = process.env

mkdirSync(OUT, { recursive: true })

function seed() {
    const dir = mkdtempSync(join(tmpdir(), 'dcc-rc-video-'))
    const scratch = join(dir, 'scratch', 'CommandStation-EX')
    mkdirSync(scratch, { recursive: true })
    const configFiles = readdirSync(SEED)
        .filter((n) => n.endsWith('.h'))
        .map((name) => ({ name, content: readFileSync(join(SEED, name), 'utf-8') }))
    for (const f of configFiles) writeFileSync(join(scratch, f.name), f.content)
    writeFileSync(join(scratch, 'CommandStation-EX.ino'), 'void setup() {}\nvoid loop() {}\n')
    mkdirSync(join(dir, 'app-preferences'))
    writeFileSync(
        join(dir, 'app-preferences', 'dcc-rail-commander-preferences.json'),
        JSON.stringify({
            savedConfigurations: [{
                id: 'video', name: 'M&W Railroad', deviceName: 'EX-CSB1', devicePort: '/dev/ttyACM0',
                deviceFqbn: 'esp32:esp32:esp32', deviceSerialNumber: 'DCCEX-CSB1-0001',
                product: 'ex_commandstation', productName: 'EX-CommandStation', version: 'v5.4.0-Prod',
                repoPath: join(dir, 'scratch'), scratchPath: scratch, configFiles,
                lastModified: new Date().toISOString(),
            }],
        }),
    )
    return dir
}

/** Cursor and click ripple. */
function overlay() {
    const style = document.createElement('style')
    style.textContent = `
        #v-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;
            transition:transform .7s cubic-bezier(.4,0,.2,1)}
        .v-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px;
            border-radius:50%;border:3px solid #facc15;animation:v-r .6s ease-out forwards}
        @keyframes v-r{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}`
    document.head.appendChild(style)
}

/** A popover sits above native <dialog>s, so the cursor stays visible over the app's modals. */
async function ensureCursor(page, at) {
    await page.evaluate(({ x, y }) => {
        let c = document.getElementById('v-cursor')
        if (!c) {
            c = document.createElement('div')
            c.id = 'v-cursor'
            c.popover = 'manual'
            c.style.cssText = 'border:0;padding:0;margin:0;background:none;overflow:visible;inset:auto;left:0;top:0'
            c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>'
            c.style.transform = `translate(${x}px,${y}px)`
            document.body.appendChild(c)
        }
        if (c.matches(':popover-open')) c.hidePopover()
        c.showPopover()
    }, at)
}

/**
 * Speaks every caption before recording starts, so each step can last as long as its narration. A first pass
 * over the episode collects the captions; say() is given no chance to run its on-screen action.
 */
async function narrate(episode) {
    if (VOICE === 'none') return []
    const texts = []
    await episode({ say: async (text) => void texts.push(text) })
    const dir = mkdtempSync(join(tmpdir(), 'dcc-rc-video-voice-'))
    const run = spawnSync(PYTHON, [join(ROOT, 'scripts/video/tts.py')], {
        input: JSON.stringify({ dir, voice: VOICE, texts }), encoding: 'utf-8', maxBuffer: 1 << 24,
    })
    if (run.status !== 0) throw new Error(`Narration failed (setup is described in tts.py): ${run.stderr ?? run.error}`)
    return JSON.parse(run.stdout).map((seconds, i) => ({ seconds, file: join(dir, `${i}.wav`) }))
}

export async function record(name, episode) {
    const voice = await narrate(episode)
    const data = seed()
    const raw = mkdtempSync(join(tmpdir(), 'dcc-rc-video-raw-'))
    const app = await electron.launch({
        args: [join(ROOT, 'out/main/index.js'), '--mock-device', '--mock-upload', '--skip-startup',
            `--test-data-dir=${data}`, '--disable-gpu', '--no-sandbox'],
        env: ENV,
        chromiumSandbox: false,
    })

    const cues = []
    let start = 0
    let pointer = { x: 800, y: 450 }
    const frames = []
    let recording = false
    let recorder

    try {
        const page = await app.firstWindow()
        await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(s.width, s.height), SIZE)
        // A stray click or close would spoil the take. The script's own clicks don't go through the OS.
        await app.evaluate(({ BrowserWindow }) => {
            const win = BrowserWindow.getAllWindows()[0]
            win.setIgnoreMouseEvents(true)
            win.setClosable(false)
        })
        await page.getByText('M&W Railroad').first().waitFor({ timeout: 30_000 })
        await page.evaluate(overlay)
        // Wide enough that names in the tree panes aren't cut off (one saved width covers every editor).
        await page.evaluate(() => localStorage.setItem('tree-panel-width', '480'))

        const pause = (ms) => page.waitForTimeout(ms)
        const now = () => (Date.now() - start) / 1000

        /** Starts a caption, runs the on-screen action, then holds long enough to read it. */
        async function say(text, action) {
            const from = now()
            const spoken = voice[cues.length]
        cues.push({ from, text, audio: spoken?.file })
            console.log(`  ${from.toFixed(1)}s  ${text}`)
            if (action) await action()
            const cut = await page.evaluate(() => [...document.querySelectorAll('body *')]
                .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1
                    && getComputedStyle(el).textOverflow === 'ellipsis')
                .map((el) => el.textContent.trim()))
            if (cut.length) console.log(`      cut off: ${[...new Set(cut)].join(' | ')}`)
            const readFor = spoken ? spoken.seconds + 0.7 : Math.max(3, text.length / 14)
            const left = readFor - (now() - from)
            if (left > 0) await pause(left * 1000)
        }

        async function point(locator) {
            await locator.waitFor({ state: 'visible', timeout: 30_000 })
            await locator.scrollIntoViewIfNeeded()
            const box = await locator.boundingBox()
            pointer = { x: box.x + Math.min(box.width / 2, 120), y: box.y + box.height / 2 }
            await ensureCursor(page, pointer)
            await page.evaluate(({ x, y }) => {
                document.getElementById('v-cursor').style.transform = `translate(${x}px,${y}px)`
            }, pointer)
            await pause(800)
        }

        async function click(locator) {
            await point(locator)
            await page.evaluate(({ x, y }) => {
                const r = document.createElement('div')
                r.className = 'v-ripple'
                r.style.left = `${x}px`
                r.style.top = `${y}px`
                document.body.appendChild(r)
                setTimeout(() => r.remove(), 700)
            }, pointer)
            await locator.click()
            await pause(400)
            await ensureCursor(page, pointer)
        }

        const button = (name) => page.getByRole('button', { name, exact: true }).first()
        const nav = (name) => page.getByText(name, { exact: true }).first()

        start = Date.now()
        recording = true
        recorder = (async () => {
            while (recording) {
                const at = (Date.now() - start) / 1000
                const file = join(raw, `${String(frames.length).padStart(6, '0')}.jpg`)
                try {
                    await page.screenshot({ path: file, type: 'jpeg', quality: 92 })
                    frames.push({ at, file })
                } catch { /* the page was busy navigating; the previous frame stays on screen */ }
                await page.waitForTimeout(30).catch(() => undefined)
            }
        })()
        await ensureCursor(page, pointer)

        await episode({ page, say, click, point, button, nav })
        cues.push({ from: now(), text: null })
    } finally {
        recording = false
        await recorder
        // A window that can't be closed would keep the app from quitting.
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setClosable(true)).catch(() => undefined)
        await app.close().catch(() => undefined)
    }

    const end = cues.at(-1).from
    const list = join(raw, 'frames.txt')
    writeFileSync(list, frames.map((f, i) => {
        const until = frames[i + 1]?.at ?? end
        return `file '${f.file.replaceAll('\\', '/')}'\nduration ${Math.max(until - (i ? f.at : 0), 0.001).toFixed(3)}`
    }).join('\n') + `\nfile '${frames.at(-1).file.replaceAll('\\', '/')}'\n`)
    console.log(`  ${frames.length} frames, ${(frames.length / end).toFixed(1)} per second`)

    const stamp = (s, sep) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', sep)
    /** At most two lines of roughly 45 characters, the usual limit for captions. */
    const wrap = (t) => {
        if (t.length <= 45) return t
        const spaces = [...t.matchAll(/ /g)].map((m) => m.index)
        const at = spaces.reduce((a, b) => (Math.abs(b - t.length / 2) < Math.abs(a - t.length / 2) ? b : a))
        return `${t.slice(0, at)}\n${t.slice(at + 1)}`
    }
    const blocks = cues.slice(0, -1).map((c, i) => ({ ...c, to: cues[i + 1].from - 0.05 }))
    const srt = join(OUT, `${name}.srt`)
    writeFileSync(srt, blocks.map((c, i) => `${i + 1}\n${stamp(c.from, ',')} --> ${stamp(c.to, ',')}\n${wrap(c.text)}\n`).join('\n'))
    writeFileSync(join(OUT, `${name}.vtt`), 'WEBVTT\n\n' + blocks.map((c) => `${stamp(c.from, '.')} --> ${stamp(c.to, '.')}\n${wrap(c.text)}\n`).join('\n'))

    const mp4 = join(OUT, `${name}.mp4`)
    // One input per spoken line (after the frames and the subtitles), each delayed to its caption's start.
    const spoken = blocks.filter((c) => c.audio)
    const sound = spoken.length === 0 ? [] : [
        '-filter_complex',
        spoken.map((c, i) => `[${i + 2}:a]adelay=${Math.round(c.from * 1000) + 150}:all=1[a${i}];`).join('')
            + spoken.map((_, i) => `[a${i}]`).join('')
            + `amix=inputs=${spoken.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[voice]`,
        '-map', '0:v', '-map', '[voice]', '-map', '1:s', '-c:a', 'aac', '-b:a', '160k',
    ]
    const enc = spawnSync(FFMPEG, [
        '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', srt,
        ...spoken.flatMap((c) => ['-i', c.audio]),
        ...sound,
        '-t', String(end),
        '-vf', 'fps=30,scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:(oh-ih)/2',
        '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', mp4,
    ], { stdio: 'inherit' })
    if (enc.status !== 0) throw new Error('ffmpeg failed to encode the video')

    for (const dir of [data, raw]) {
        try {
            rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
        } catch { /* Windows can hold the profile briefly; it is only a temp folder. */ }
    }
    console.log(`\nWrote ${mp4}\n      ${srt}`)
}
