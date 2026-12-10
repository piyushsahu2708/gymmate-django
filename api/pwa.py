import io
from django.http import HttpResponse, JsonResponse
from django.views.decorators.cache import cache_control
from PIL import Image, ImageDraw, ImageFont, ImageOps

from .models import Gym


def _resolve_gym(gym_id=None, slug=None):
    if gym_id is not None:
        return Gym.objects.filter(id=gym_id).first()
    if slug:
        clean_slug = str(slug).strip().lower()
        for g in Gym.objects.all().only('id', 'gym_name'):
            generated = ''.join(c.lower() if c.isalnum() else '-' for c in (g.gym_name or '')).strip('-')
            if generated == clean_slug or str(g.id) == clean_slug:
                return Gym.objects.filter(id=g.id).first()
    return None


def _build_square_icon(gym, size):
    theme_hex = '#10b981'
    bg_color = (15, 23, 42, 255)
    accent_color = (16, 185, 129, 255)

    if gym and gym.logo:
        try:
            gym.logo.open('rb')
            with Image.open(gym.logo) as src:
                img = ImageOps.exif_transpose(src).convert('RGBA')
                # Pad cleanly into a square without distorting aspect ratio
                max_side = max(img.width, img.height)
                square_bg = Image.new('RGBA', (max_side, max_side), (255, 255, 255, 255))
                offset = ((max_side - img.width) // 2, (max_side - img.height) // 2)
                square_bg.paste(img, offset, img if img.mode == 'RGBA' else None)
                pad = max(1, int(size * 0.08))
                inner = square_bg.resize((size - pad * 2, size - pad * 2), Image.Resampling.LANCZOS)
                canvas = Image.new('RGBA', (size, size), (255, 255, 255, 255))
                canvas.paste(inner, (pad, pad), inner)
                return canvas
        except Exception:
            pass

    # Safe default branded icon placeholder
    canvas = Image.new('RGBA', (size, size), bg_color)
    draw = ImageDraw.Draw(canvas)
    margin = max(4, int(size * 0.12))
    radius = max(8, int(size * 0.22))
    draw.rounded_rectangle(
        [margin, margin, size - margin, size - margin],
        radius=radius,
        fill=accent_color,
    )

    label = ((gym.gym_name if gym and gym.gym_name else 'GM').strip()[:2]).upper()
    font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), label, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    if tw > 0 and th > 0:
        scale = max(1, int((size * 0.36) / max(tw, th)))
        try:
            font = ImageFont.truetype('DejaVuSans-Bold.ttf', max(12, int(size * 0.28)))
        except Exception:
            font = ImageFont.load_default()
        bbox = draw.textbbox((0, 0), label, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(
        ((size - tw) / 2, (size - th) / 2),
        label,
        fill=(2, 6, 23, 255),
        font=font,
    )
    return canvas


def _manifest_payload(gym, request):
    gym_name = (gym.gym_name if gym and gym.gym_name else 'GymMate').strip()
    short_name = gym_name[:12] if len(gym_name) > 12 else gym_name
    version_tag = '1'
    if gym and gym.logo and getattr(gym.logo, 'name', None):
        version_tag = str(abs(hash(gym.logo.name)) % 100000) + f'-{len(gym_name)}'

    base_url = request.build_absolute_uri('/').rstrip('/')
    gym_id = gym.id if gym else 0

    icon_180 = f'{base_url}/api/pwa/{gym_id}/icon/180.png?v={version_tag}'
    icon_192 = f'{base_url}/api/pwa/{gym_id}/icon/192.png?v={version_tag}'
    icon_512 = f'{base_url}/api/pwa/{gym_id}/icon/512.png?v={version_tag}'

    return {
        'id': f'/gym/{gym_id}/',
        'name': gym_name,
        'short_name': short_name,
        'description': f'{gym_name} Member & Gym Management App',
        'start_url': f'/?gym_id={gym_id}',
        'scope': '/',
        'display': 'standalone',
        'background_color': '#020617',
        'theme_color': '#10b981',
        'icons': [
            {
                'src': icon_192,
                'sizes': '192x192',
                'type': 'image/png',
                'purpose': 'any',
            },
            {
                'src': icon_192,
                'sizes': '192x192',
                'type': 'image/png',
                'purpose': 'maskable',
            },
            {
                'src': icon_512,
                'sizes': '512x512',
                'type': 'image/png',
                'purpose': 'any',
            },
            {
                'src': icon_512,
                'sizes': '512x512',
                'type': 'image/png',
                'purpose': 'maskable',
            },
            {
                'src': icon_180,
                'sizes': '180x180',
                'type': 'image/png',
                'purpose': 'any',
            },
        ],
    }


@cache_control(no_cache=True, must_revalidate=True)
def pwa_manifest(request, gym_id):
    gym = _resolve_gym(gym_id=gym_id)
    if not gym:
        return JsonResponse({'error': 'Gym tenant not found.'}, status=404)
    data = _manifest_payload(gym, request)
    resp = JsonResponse(data)
    resp['Content-Type'] = 'application/manifest+json; charset=utf-8'
    return resp


@cache_control(no_cache=True, must_revalidate=True)
def pwa_manifest_by_slug(request, slug):
    gym = _resolve_gym(slug=slug)
    if not gym:
        return JsonResponse({'error': 'Gym tenant not found.'}, status=404)
    data = _manifest_payload(gym, request)
    resp = JsonResponse(data)
    resp['Content-Type'] = 'application/manifest+json; charset=utf-8'
    return resp


@cache_control(no_cache=True, must_revalidate=True)
def pwa_icon(request, gym_id, size):
    allowed_sizes = {180, 192, 512}
    target_size = size if size in allowed_sizes else 192
    gym = _resolve_gym(gym_id=gym_id)
    icon_img = _build_square_icon(gym, target_size)

    buf = io.BytesIO()
    icon_img.save(buf, format='PNG', optimize=True)
    buf.seek(0)
    return HttpResponse(buf.getvalue(), content_type='image/png')