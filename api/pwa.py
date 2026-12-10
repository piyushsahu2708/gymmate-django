from io import BytesIO
from PIL import Image, ImageDraw, ImageFont
from django.http import HttpResponse, JsonResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny

from .models import Gym

ALLOWED_LOGO_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp'}
MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB


def validate_and_optimize_logo(uploaded_file):
    """2MB aur format check karta hai, aur image ko clean 512x512 PNG mein optimize karta hai."""
    if uploaded_file.size > MAX_LOGO_SIZE_BYTES:
        return None, 'Logo file size 2 MB se kam honi chahiye.'

    name_lower = (uploaded_file.name or '').lower()
    if not any(name_lower.endswith(ext) for ext in ALLOWED_LOGO_EXTENSIONS):
        return None, 'Sirf PNG, JPG, JPEG ya WEBP logo allowed hai.'

    try:
        img = Image.open(uploaded_file)
        img = img.convert('RGBA')
        img.thumbnail((512, 512), Image.Resampling.LANCZOS)

        canvas = Image.new('RGBA', (512, 512), (15, 23, 42, 0))
        offset = ((512 - img.width) // 2, (512 - img.height) // 2)
        canvas.paste(img, offset, img)

        buffer = BytesIO()
        canvas.save(buffer, format='PNG', optimize=True)
        buffer.seek(0)
        return buffer, None
    except Exception:
        return None, 'Valid image file upload karein.'


def _generate_fallback_icon(gym_name, size):
    img = Image.new('RGBA', (size, size), (15, 23, 42, 255))
    draw = ImageDraw.Draw(img)
    pad = int(size * 0.1)
    draw.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=int(size * 0.2),
        fill=(16, 185, 129, 255),
    )
    letter = (gym_name or 'G').strip()[:1].upper()
    try:
        font = ImageFont.truetype('arial.ttf', int(size * 0.45))
    except Exception:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), letter, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((size - tw) / 2, (size - th) / 2 - bbox[1]), letter, fill=(2, 6, 23, 255), font=font)
    return img


@api_view(['GET'])
@permission_classes([AllowAny])
def pwa_icon(request, gym_id, size):
    if size not in {180, 192, 512}:
        size = 192

    gym = Gym.objects.filter(id=gym_id).first()
    if not gym:
        img = _generate_fallback_icon('G', size)
    elif gym.logo and gym.logo.storage.exists(gym.logo.name):
        try:
            with gym.logo.open('rb') as f:
                logo_img = Image.open(f).convert('RGBA')
                logo_img.thumbnail((size, size), Image.Resampling.LANCZOS)
                img = Image.new('RGBA', (size, size), (15, 23, 42, 255))
                offset = ((size - logo_img.width) // 2, (size - logo_img.height) // 2)
                img.paste(logo_img, offset, logo_img)
        except Exception:
            img = _generate_fallback_icon(gym.gym_name, size)
    else:
        img = _generate_fallback_icon(gym.gym_name, size)

    out = BytesIO()
    img.save(out, format='PNG', optimize=True)
    out.seek(0)

    response = HttpResponse(out.getvalue(), content_type='image/png')
    response['Cache-Control'] = 'public, max-age=86400'
    return response


@api_view(['GET'])
@permission_classes([AllowAny])
def pwa_manifest(request, gym_id):
    gym = Gym.objects.filter(id=gym_id).first()
    gym_name = gym.gym_name if gym else 'GymMate'
    short_name = gym_name[:12].strip() or 'GymMate'
    version = int(gym.created_at.timestamp()) if gym else 1
    if gym and gym.logo:
        version = abs(hash(gym.logo.name)) % 1000000

    base = request.build_absolute_uri('/').rstrip('/')
    manifest = {
        'name': gym_name,
        'short_name': short_name,
        'description': f'{gym_name} - Gym Management App',
        'start_url': '/',
        'display': 'standalone',
        'background_color': '#020617',
        'theme_color': '#10b981',
        'icons': [
            {
                'src': f'{base}/api/pwa/{gym_id}/icon/192.png?v={version}',
                'sizes': '192x192',
                'type': 'image/png',
                'purpose': 'any maskable',
            },
            {
                'src': f'{base}/api/pwa/{gym_id}/icon/512.png?v={version}',
                'sizes': '512x512',
                'type': 'image/png',
                'purpose': 'any maskable',
            },
        ],
    }
    response = JsonResponse(manifest, content_type='application/manifest+json')
    response['Cache-Control'] = 'no-cache'
    return response