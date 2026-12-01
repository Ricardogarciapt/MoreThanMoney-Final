"""Protótipo de avatar falante com boca guiada pelo áudio (custo zero, CPU).
Uso: python3 avatar_proto.py <perfil> <saida.mp4>   perfil: ricardo | liliana
Voz: Fish Audio (clone do perfil). Caricatura + boca por envelope de volume + balanço da cabeça.
"""
import json, math, os, subprocess, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, FPS = 1080, 1350, 30
PERFIS = {
    "ricardo": dict(
        foto="/mnt/project-files/fotografias-ricardo/referencias/ref-11.webp",
        crop=(335, 190, 895, 750),          # quadrado à volta do rosto (coords originais)
        boca=(270, 445),                    # centro da boca dentro do quadrado
        voz="1e0fa8b490c744acba94da72710e6db2",   # Ricardo Garcia PT (Fish)
        texto="Olá, sou o Ricardo Gârcia. Neste curso vou ser o teu guia, passo a passo, com método e sem promessas de fortuna. Vamos começar pelo básico, com calma, e voltamos a cada ponto sempre que precisares.",
        ink=(5, 8, 16), ouro=(210, 166, 60), claro=(233, 196, 106),
        nome="Ricardo Garcia", linha="MoreThanMoney · Mentor",
        saida="proto-ricardo-4x5.mp4"),
    "liliana": dict(
        foto="/mnt/project-files/liliana-salgueiro/avatar.jpg",
        crop=(35, 20, 475, 460),
        boca=(227, 305),
        voz="781523e1febe47a5a4130b5efe015173",   # Liliana v2
        texto="Olá, sou a Liliana. Vou acompanhar-te em cada aula, com calma e sem pressa. Estás no sítio certo para começar de novo. Dá-te o tempo que precisares, que eu vou estar aqui a cada passo.",
        ink=(243, 239, 234), ouro=(163, 121, 124), claro=(213, 230, 187),
        nome="Liliana", linha="MoreThanMoney · Formação",
        saida="proto-liliana-4x5.mp4"),
}
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def run(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit("falhou: " + cmd[:160] + "\n" + r.stderr[-800:])
    return r.stdout


def voz(p, out_mp3):
    """TTS Fish Audio com a voz clonada do perfil (chave injetada pelo proxy)."""
    if os.path.exists(out_mp3):
        return
    body = {"text": p["texto"], "reference_id": p["voz"], "format": "mp3", "prosody": {"speed": 0.97}}
    with open(out_mp3 + ".json", "w") as f:
        json.dump(body, f)
    run(f'curl -sf -o "{out_mp3}" -X POST https://api.fish.audio/v1/tts -H "Content-Type: application/json" '
        f'-H "model: s2.1-pro-free" --data @"{out_mp3}.json"')


def envelope(mp3, n_frames):
    """Volume por fotograma (0..1) a partir do áudio."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp3, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    hop = 16000 // FPS
    rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) if i + hop <= len(x) else 0.0
                    for i in range(0, n_frames * hop, hop)])
    rms = np.pad(rms, (0, max(0, n_frames - len(rms))))[:n_frames]
    ref = np.percentile(rms, 95) + 1e-6
    m = np.clip((rms / ref - 0.12) / 0.6, 0, 1)
    out = np.zeros_like(m)
    a = 0.6  # abrir depressa, fechar com inércia
    for i in range(1, len(m)):
        out[i] = max(m[i], out[i - 1] * a + m[i] * (1 - a)) if m[i] > out[i - 1] else out[i - 1] * 0.7 + m[i] * 0.3
    return out


def caricatura(img_rgb):
    """Traço + cor em blocos, igual ao avatar do Ruben (build_intro.py), com recorte circular removido."""
    im = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
    color = im.copy()
    for _ in range(3):
        color = cv2.bilateralFilter(color, 9, 80, 80)
    gray = cv2.medianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), 7)
    edges = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 9, 5)
    post = np.clip((color.astype(np.int32) // 40) * 40 + 20, 0, 255).astype(np.uint8)
    cart = cv2.bitwise_and(post, cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR))
    cart = cv2.cvtColor(cart, cv2.COLOR_BGR2RGB)
    return Image.fromarray(cart).convert("RGBA")


def desenha_boca(face, mx, my, S, m):
    d = ImageDraw.Draw(face)
    w = (0.12 + 0.05 * m) * S
    h = (0.007 + 0.075 * m) * S
    d.ellipse((mx - w / 2, my - h / 2, mx + w / 2, my + h / 2), fill=(72, 24, 28, 255))
    if m > 0.3:
        d.ellipse((mx - w * 0.3, my - h * 0.45, mx + w * 0.3, my - h * 0.05), fill=(240, 236, 226, 255))


def main(perfil, saida):
    p = PERFIS[perfil]
    os.chdir(HERE)
    mp3 = f"voz-{perfil}.mp3"
    voz(p, mp3)
    dur = float(run(f'ffprobe -v error -show_entries format=duration -of csv=p=0 "{mp3}"').strip())
    dur = min(dur + 0.6, 15.0)
    n = int(round(dur * FPS))
    env = envelope(mp3, n)

    foto = Image.open(p["foto"]).convert("RGB").crop(p["crop"])
    S = foto.width
    base = caricatura(np.array(foto))
    mx, my = p["boca"]
    ink, ouro, claro = p["ink"], p["ouro"], p["claro"]
    fundo_escuro = sum(ink) < 200

    font_b = ImageFont.truetype(FONT_B, 46)
    font_r = ImageFont.truetype(FONT_R, 30)
    cor_txt = claro if fundo_escuro else ink
    cor_sub = ouro

    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
         "-i", "-", "-i", mp3, "-filter_complex", "[1:a]apad,atrim=0:%f[a]" % (n / FPS),
         "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20",
         "-c:a", "aac", "-b:a", "160k", "-t", "%f" % (n / FPS), "-movflags", "+faststart", saida],
        stdin=subprocess.PIPE)

    # fundo: cor de marca com gradiente suave
    yy = np.linspace(0, 1, H)[:, None, None]
    bg = (np.array(ink, dtype=np.float32) * (1 - 0.35 * yy) + np.array(ouro, dtype=np.float32) * 0.06 * yy)
    bg = np.broadcast_to(bg, (H, W, 3)).astype(np.uint8)
    bg_img = Image.fromarray(bg).convert("RGBA")

    # moldura retangular: o rosto ocupa a parte de cima; a base mistura-se com o fundo
    moldura_y0, moldura_h = 0, 1050
    fade = Image.new("L", (W, moldura_h), 255)
    fd = np.linspace(255, 0, 260).astype(np.uint8)
    arr = np.array(fade)
    arr[-260:, :] = np.minimum(arr[-260:, :], fd[:, None])
    fade = Image.fromarray(arr)

    for i in range(n):
        t = i / FPS
        m = float(env[i])
        ang = 1.1 * math.sin(2 * math.pi * t / 3.4)
        bob = 6 * math.sin(2 * math.pi * t / 2.6)
        zoom = 1.0 + 0.035 * (t / dur)
        f = base.copy()
        desenha_boca(f, mx, my, S, m)
        f = f.rotate(ang, resample=Image.BICUBIC, center=(S / 2, S / 2))
        tam = int(W * zoom)
        f = f.resize((tam, tam), Image.LANCZOS)
        ox = (tam - W) // 2
        oy = int(tam - moldura_h - 60 + bob * 2)
        oy = max(0, min(oy, tam - moldura_h))
        frame = bg_img.copy()
        recorte = f.crop((ox, oy, ox + W, oy + moldura_h))
        recorte.putalpha(fade)
        frame.alpha_composite(recorte, (0, moldura_y0))
        d = ImageDraw.Draw(frame)
        # barra de nome, sem fonte de marca externa
        d.rectangle((0, H - 210, W, H), fill=ink)
        d.rectangle((0, H - 210, W, H - 204), fill=ouro)
        d.text((60, H - 170), p["nome"], font=font_b, fill=cor_txt)
        d.text((60, H - 105), p["linha"], font=font_r, fill=cor_sub)
        ff.stdin.write(np.asarray(frame.convert("RGB")).tobytes())
    ff.stdin.close()
    ff.wait()
    print("ok", saida, f"{n / FPS:.1f}s", os.path.getsize(saida))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
