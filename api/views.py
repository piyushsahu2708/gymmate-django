import csv
import random
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from io import BytesIO

import openpyxl
from openpyxl.styles import Font, PatternFill

from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import F, Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .models import (
    ActivityLog,
    Attendance,
    DailyCashClosing,
    Expense,
    Gym,
    Member,
    MembershipFreeze,
    Payment,
    StaffLoginHistory,
    UserProfile,
)
from .notifications import (
    generate_invoice_pdf,
    run_daily_automations,
    send_html_email,
    send_payment_invoice_async,
)
from .permissions import IsGymOwner, IsGymUser, IsSubscriptionActive
from .serializers import (
    ActivityLogSerializer,
    AttendanceSerializer,
    CreateStaffSerializer,
    ExpenseSerializer,
    GymSerializer,
    MemberSerializer,
    OwnerSignupSerializer,
    PaymentSerializer,
    UserProfileSerializer,
    add_months,
)

VALID_PAYMENT_MODES = {'cash', 'upi'}
ALLOWED_LOGO_EXTS = {'.png', '.jpg', '.jpeg', '.webp'}
ALLOWED_LOGO_MIME_TYPES = {'image/png', 'image/jpeg', 'image/jpg', 'image/webp'}
MAX_LOGO_BYTES = 2 * 1024 * 1024


def _validate_logo_upload(logo_file):
    if not logo_file:
        return None
    if logo_file.size > MAX_LOGO_BYTES:
        return 'Logo size 2 MB ya usse kam hona chahiye.'
    filename = (getattr(logo_file, 'name', '') or '').lower()
    if not any(filename.endswith(ext) for ext in ALLOWED_LOGO_EXTS):
        return 'Sirf PNG, JPG/JPEG ya WEBP logo file allowed hai.'
    content_type = (getattr(logo_file, 'content_type', '') or '').lower()
    if content_type and content_type not in ALLOWED_LOGO_MIME_TYPES:
        return 'Invalid logo image format.'
    return None


def _gym_slug(gym_name):
    return ''.join(c.lower() if c.isalnum() else '-' for c in str(gym_name or '')).strip('-')


def get_tokens_for_profile(profile):
    refresh = RefreshToken.for_user(profile.user)
    refresh['gym_id'] = profile.gym.id
    refresh['role'] = profile.role
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


def sync_member_statuses(gym, force=False):
    today = timezone.localdate()
    cache_key = f"gym_status_synced:{gym.id}:{today.isoformat()}"
    if not force and cache.get(cache_key):
        return

    frozen_member_ids = list(
        MembershipFreeze.objects.filter(
            gym=gym,
            start_date__lte=today,
            end_date__gte=today,
        ).values_list('member_id', flat=True)
    )
    if frozen_member_ids:
        Member.objects.filter(gym=gym, is_deleted=False, id__in=frozen_member_ids).exclude(status='frozen').update(status='frozen')

    Member.objects.filter(gym=gym, is_deleted=False, status='frozen').exclude(id__in=frozen_member_ids).filter(
        expiry_date__gte=today
    ).update(status='active')
    Member.objects.filter(gym=gym, is_deleted=False, status='frozen').exclude(id__in=frozen_member_ids).filter(
        expiry_date__lt=today
    ).update(status='expired')

    Member.objects.filter(gym=gym, is_deleted=False, status='active', expiry_date__lt=today).update(status='expired')
    cache.set(cache_key, True, timeout=86400)


def parse_decimal(value, default=None):
    if value is None or value == '':
        return default
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def filter_due_members(members_qs):
    return list(
        members_qs.filter(
            Q(status='expired') | Q(fees_amount__gt=F('amount_paid'))
        ).order_by('expiry_date')
    )


def _user_display_name(user):
    if not user:
        return 'System'
    if hasattr(user, 'profile'):
        return f"{user.profile.name} ({user.profile.role})"
    return user.username


def _serialize_closing(c):
    created_dt = timezone.localtime(c.created_at) if timezone.is_aware(c.created_at) else c.created_at
    verified_dt = None
    if c.verified_at:
        vdt = timezone.localtime(c.verified_at) if timezone.is_aware(c.verified_at) else c.verified_at
        verified_dt = vdt.strftime('%d-%b-%Y %I:%M %p')
    return {
        'id': c.id,
        'closing_date': c.closing_date.strftime('%Y-%m-%d'),
        'cash_collection': float(c.cash_collection),
        'upi_collection': float(c.upi_collection),
        'other_collection': float(c.other_collection),
        'total_collection': float(c.cash_collection + c.upi_collection + c.other_collection),
        'total_expenses': float(c.total_expenses),
        'expected_cash': float(c.expected_cash),
        'actual_cash': float(c.actual_cash),
        'difference': float(c.difference),
        'has_discrepancy': c.difference != Decimal('0'),
        'notes': c.notes,
        'submitted_by': _user_display_name(c.submitted_by),
        'is_verified': c.is_verified,
        'verified_by': _user_display_name(c.verified_by) if c.verified_by else None,
        'verified_at': verified_dt,
        'created_at': created_dt.strftime('%d-%b-%Y %I:%M %p'),
    }


def _compute_daily_totals(gym, target_date):
    payments_qs = Payment.objects.filter(gym=gym, payment_date__date=target_date)
    cash_total = payments_qs.filter(payment_mode='cash').aggregate(total=Sum('amount'))['total'] or Decimal('0')
    upi_total = payments_qs.filter(payment_mode='upi').aggregate(total=Sum('amount'))['total'] or Decimal('0')
    other_total = payments_qs.exclude(payment_mode__in=['cash', 'upi']).aggregate(total=Sum('amount'))['total'] or Decimal('0')
    expenses_total = Expense.objects.filter(gym=gym, expense_date=target_date).aggregate(total=Sum('amount'))['total'] or Decimal('0')
    expected_cash = cash_total - expenses_total
    return {
        'cash_collection': cash_total,
        'upi_collection': upi_total,
        'other_collection': other_total,
        'total_expenses': expenses_total,
        'expected_cash': expected_cash,
    }


@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    return Response({'status': 'ok', 'service': 'gymmate'}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def owner_signup(request):
    serializer = OwnerSignupSerializer(data=request.data)
    if serializer.is_valid():
        profile = serializer.save()
        tokens = get_tokens_for_profile(profile)
        return Response({
            'message': 'GymMate par aapka account ban gaya hai! 15 din ka Free Trial shuru.',
            'tokens': tokens,
            'user': UserProfileSerializer(profile).data,
        }, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([AllowAny])
def login_user(request):
    raw_phone = str(request.data.get('phone') or '').strip()
    raw_email = str(request.data.get('email') or '').strip()
    password = request.data.get('password')

    if not (raw_phone or raw_email) or not password:
        return Response({'error': 'Phone/Email aur Password dono zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    norm_phone = raw_phone.lstrip('0')
    profile = None
    for candidate in [raw_phone, norm_phone]:
        if candidate:
            profile = UserProfile.objects.select_related('user', 'gym').filter(phone=candidate).first()
            if profile:
                break

    if not profile and raw_email:
        profile = (
            UserProfile.objects.select_related('user', 'gym').filter(user__email__iexact=raw_email).first()
            or UserProfile.objects.select_related('user', 'gym').filter(phone=raw_email.lstrip('0')).first()
        )

    if not profile:
        return Response({'error': 'Is number ya email se koi account nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    user = authenticate(username=profile.user.username, password=password)
    if not user:
        return Response({'error': 'Galat password hai.'}, status=status.HTTP_401_UNAUTHORIZED)

    ip_addr = request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() or request.META.get('REMOTE_ADDR', '')
    device_ua = request.META.get('HTTP_USER_AGENT', 'Web Browser')[:250]
    StaffLoginHistory.objects.create(
        gym=profile.gym,
        user=user,
        staff_name=profile.name,
        role=profile.role,
        device_info=device_ua,
        ip_address=ip_addr,
    )

    tokens = get_tokens_for_profile(profile)
    return Response({
        'message': 'Login successful!',
        'tokens': tokens,
        'user': UserProfileSerializer(profile).data,
    }, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def forgot_password_request(request):
    email = str(request.data.get('email') or '').strip().lower()
    if not email:
        return Response({'error': 'Registered email address zaroori hai.'}, status=status.HTTP_400_BAD_REQUEST)

    profile = (
        UserProfile.objects.select_related('user', 'gym')
        .filter(Q(user__email__iexact=email) | Q(gym__email__iexact=email))
        .first()
    )
    if not profile:
        return Response({'error': 'Is email se koi account nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    target_email = (profile.user.email or profile.gym.email or email).strip()
    otp = f"{random.randint(100000, 999999)}"
    cache_key = f"pwd_reset_otp:{profile.user.id}"
    cache.set(cache_key, otp, timeout=600)

    gym_name = profile.gym.gym_name if profile.gym else 'GymMate'
    subject = f"{gym_name} - Password Reset OTP"
    plain_text = (
        f"Namaste {profile.name},\n\n"
        f"Aapka password reset OTP hai: {otp}\n"
        f"Yeh OTP 10 minute ke liye valid hai.\n\n"
        f"Agar aapne yeh request nahi ki toh is email ko ignore karein."
    )
    html_content = (
        f"<p>Namaste <strong>{profile.name}</strong>,</p>"
        f"<p>Aapka password reset OTP hai: <strong style='font-size:18px;'>{otp}</strong></p>"
        f"<p>Yeh OTP <strong>10 minute</strong> ke liye valid hai.</p>"
        f"<p>Agar aapne yeh request nahi ki toh is email ko ignore karein.</p>"
    )

    sent = send_html_email(
        to_email=target_email,
        subject=subject,
        plain_text=plain_text,
        html_content=html_content,
        gym=profile.gym,
    )
    if not sent:
        return Response(
            {'error': 'OTP email bhejne mein dikkat aayi. Kripya thodi der baad try karein.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return Response({'message': f'6-digit OTP {target_email} par bhej diya gaya hai.'}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def reset_password_confirm(request):
    email = str(request.data.get('email') or '').strip().lower()
    otp = str(request.data.get('otp') or '').strip()
    new_password = str(request.data.get('new_password') or '')

    if not email or not otp or not new_password:
        return Response({'error': 'Email, OTP aur naya password zaroori hai.'}, status=status.HTTP_400_BAD_REQUEST)

    if len(new_password) < 6:
        return Response({'error': 'Password kam se kam 6 characters ka hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    profile = (
        UserProfile.objects.select_related('user', 'gym')
        .filter(Q(user__email__iexact=email) | Q(gym__email__iexact=email))
        .first()
    )
    if not profile:
        return Response({'error': 'Account nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    cache_key = f"pwd_reset_otp:{profile.user.id}"
    saved_otp = cache.get(cache_key)
    if not saved_otp or str(saved_otp) != otp:
        return Response({'error': 'Invalid ya expired OTP.'}, status=status.HTTP_400_BAD_REQUEST)

    user = profile.user
    user.set_password(new_password)
    user.save(update_fields=['password'])
    cache.delete(cache_key)

    return Response({'message': 'Password successfully update ho gaya! Ab naye password se login karein.'}, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([AllowAny])
def public_gym_branding(request):
    gym_id = request.query_params.get('gym_id')
    slug = (request.query_params.get('slug') or '').strip().lower()

    gym = None
    if gym_id and str(gym_id).isdigit():
        gym = Gym.objects.filter(id=int(gym_id)).first()
    elif slug:
        for g in Gym.objects.all().only('id', 'gym_name'):
            if _gym_slug(g.gym_name) == slug or str(g.id) == slug:
                gym = Gym.objects.filter(id=g.id).first()
                break

    if not gym:
        return Response({'error': 'Gym branding not found.'}, status=status.HTTP_404_NOT_FOUND)

    data = GymSerializer(gym, context={'request': request}).data
    return Response({
        'gym_id': gym.id,
        'gym_name': gym.gym_name,
        'slug': _gym_slug(gym.gym_name),
        'logo_url': data.get('logo_url'),
        'phone': gym.phone,
        'email': gym.email,
        'address': gym.address,
    })


@api_view(['GET', 'PUT', 'PATCH'])
@permission_classes([IsGymUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def gym_profile(request):
    profile = request.user.profile
    gym = profile.gym

    if request.method == 'GET':
        return Response({
            'user': UserProfileSerializer(profile).data,
            'gym': GymSerializer(gym, context={'request': request}).data,
        })

    if profile.role != 'owner':
        return Response({'error': 'Sirf Gym Owner hi profile ya branding update kar sakta hai.'}, status=status.HTTP_403_FORBIDDEN)

    if 'gym_name' in request.data:
        cleaned_name = str(request.data.get('gym_name') or '').strip()
        if not cleaned_name:
            return Response({'error': 'Gym name khali nahi ho sakta.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(cleaned_name) > 80:
            return Response({'error': 'Gym name 80 characters ke andar hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    logo_file = request.FILES.get('logo')
    logo_err = _validate_logo_upload(logo_file)
    if logo_err:
        return Response({'error': logo_err}, status=status.HTTP_400_BAD_REQUEST)

    if request.data.get('remove_logo') in {True, 'true', 'True', '1', 1} and not logo_file:
        if gym.logo:
            gym.logo.delete(save=False)
        gym.logo = None
        gym.save(update_fields=['logo'])

    serializer = GymSerializer(gym, data=request.data, partial=True, context={'request': request})
    if serializer.is_valid():
        updated_gym = serializer.save()
        ActivityLog.objects.create(
            gym=gym,
            action_type='UPDATE_BRANDING',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"Gym profile/branding update hui: '{updated_gym.gym_name}'.",
        )
        return Response({
            'message': 'Gym profile aur branding update ho gayi!',
            'gym': GymSerializer(updated_gym, context={'request': request}).data,
        })
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET', 'POST'])
@permission_classes([IsGymOwner])
def manage_staff(request):
    gym = request.user.profile.gym

    if request.method == 'GET':
        staff_list = UserProfile.objects.filter(gym=gym, role='staff')
        return Response(UserProfileSerializer(staff_list, many=True).data)

    serializer = CreateStaffSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    phone = serializer.validated_data['phone'].lstrip('0')
    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=phone,
                password=serializer.validated_data['password'],
            )
            staff_profile = UserProfile.objects.create(
                user=user,
                gym=gym,
                name=serializer.validated_data['name'],
                phone=phone,
                role='staff',
            )
    except IntegrityError:
        return Response(
            {'error': 'Is mobile number se pehle se ek account maujood hai.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response({
        'message': 'Reception staff account ban gaya!',
        'staff': UserProfileSerializer(staff_profile).data,
    }, status=status.HTTP_201_CREATED)


@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def dashboard_summary(request):
    profile = request.user.profile
    gym = profile.gym
    today = timezone.localdate()
    next_3_days = today + timedelta(days=3)

    sync_member_statuses(gym)

    all_members = Member.objects.filter(gym=gym, is_deleted=False)
    total_active_members = all_members.filter(status='active').count()

    due_agg = all_members.filter(fees_amount__gt=F('amount_paid')).aggregate(
        total=Sum(F('fees_amount') - F('amount_paid'))
    )['total'] or Decimal('0')

    monthly_revenue = None
    if profile.role == 'owner':
        month_start = today.replace(day=1)
        rev = Payment.objects.filter(
            gym=gym,
            payment_date__date__gte=month_start,
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0')
        monthly_revenue = float(rev)

    expiring_soon_qs = all_members.filter(
        expiry_date__gte=today,
        expiry_date__lte=next_3_days,
    ).order_by('expiry_date')[:25]

    due_members_qs = filter_due_members(all_members)[:25]

    return Response({
        'gym_id': gym.id,
        'gym_name': gym.gym_name,
        'role': profile.role,
        'total_active_members': total_active_members,
        'monthly_revenue': monthly_revenue,
        'pending_dues': float(due_agg),
        'expiring_soon_count': len(expiring_soon_qs),
        'expiring_soon': MemberSerializer(expiring_soon_qs, many=True).data,
        'due_list_count': len(due_members_qs),
        'due_list': MemberSerializer(due_members_qs, many=True).data,
    })


@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def members_list_create(request):
    profile = request.user.profile
    gym = profile.gym
    sync_member_statuses(gym)

    if request.method == 'GET':
        queryset = Member.objects.filter(gym=gym, is_deleted=False).order_by('-created_at')
        search = request.query_params.get('search')
        status_filter = request.query_params.get('status')
        gender_filter = request.query_params.get('gender')

        if search:
            queryset = queryset.filter(Q(name__icontains=search) | Q(phone__icontains=search))
        if status_filter in {'active', 'expired', 'frozen'}:
            queryset = queryset.filter(status=status_filter)
        elif status_filter == 'due':
            queryset = filter_due_members(queryset)
        if gender_filter in {'male', 'female', 'other'}:
            queryset = queryset.filter(gender=gender_filter)

        return Response(MemberSerializer(queryset, many=True).data)

    payment_mode = request.data.get('payment_mode', 'cash')
    if payment_mode not in VALID_PAYMENT_MODES:
        return Response({'error': 'Payment mode sirf "cash" ya "upi" ho sakta hai.'}, status=status.HTTP_400_BAD_REQUEST)

    raw_phone = str(request.data.get('phone', '')).strip()
    digits_10 = ''.join(filter(str.isdigit, raw_phone))[-10:]
    force_duplicate = bool(request.data.get('force_duplicate', False))
    if len(digits_10) >= 10 and not force_duplicate:
        existing_dup = Member.objects.filter(gym=gym, is_deleted=False, phone__endswith=digits_10).first()
        if existing_dup:
            return Response({
                'duplicate_warning': True,
                'error': f"Mobile {raw_phone} pehle se '{existing_dup.name}' ke naam se is gym mein registered hai.",
                'existing_member': {'id': existing_dup.id, 'name': existing_dup.name, 'phone': existing_dup.phone},
            }, status=status.HTTP_409_CONFLICT)

    serializer = MemberSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    payment_id_to_send = None
    with transaction.atomic():
        member = serializer.save(gym=gym)
        payment_data = None
        if member.amount_paid > Decimal('0'):
            payment = Payment.objects.create(
                gym=gym,
                member=member,
                amount=member.amount_paid,
                payment_mode=payment_mode,
                collected_by=request.user,
            )
            payment_data = PaymentSerializer(payment).data
            payment_id_to_send = payment.id

    if payment_id_to_send:
        transaction.on_commit(lambda pid=payment_id_to_send: send_payment_invoice_async(pid))

    return Response({
        'message': f'{member.name} gym mein add ho gaye aur invoice bhej diya gaya!',
        'member': MemberSerializer(member).data,
        'payment': payment_data,
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def bulk_add_members(request):
    gym = request.user.profile.gym
    members_data = request.data.get('members', [])

    if not isinstance(members_data, list) or len(members_data) == 0:
        return Response({'error': 'Kam se kam ek member ka data bhejein.'}, status=status.HTTP_400_BAD_REQUEST)

    today = timezone.localdate()
    created_count = 0
    errors = []

    with transaction.atomic():
        for index, item in enumerate(members_data, start=1):
            if not isinstance(item, dict):
                errors.append(f'Row {index}: Invalid row format.')
                continue

            name = str(item.get('name', '')).strip()
            phone = str(item.get('phone', '')).strip()
            if not name or not phone:
                errors.append(f'Row {index}: Naam aur phone zaroori hai.')
                continue

            try:
                plan_months = int(item.get('plan_months', 1) or 1)
                if plan_months < 1:
                    raise ValueError()
            except (ValueError, TypeError):
                errors.append(f'Row {index}: plan_months valid positive number hona chahiye.')
                continue

            fees_dec = parse_decimal(item.get('fees_amount'), Decimal('0'))
            paid_dec = parse_decimal(item.get('amount_paid'), fees_dec)
            if fees_dec is None or paid_dec is None:
                errors.append(f'Row {index}: Fees ya paid amount invalid hai.')
                continue

            join_date = item.get('join_date') or today
            expiry_date = item.get('expiry_date') or add_months(today, plan_months)

            member = Member.objects.create(
                gym=gym,
                name=name,
                phone=phone,
                email=item.get('email', ''),
                plan_months=plan_months,
                fees_amount=fees_dec,
                amount_paid=paid_dec,
                join_date=join_date,
                expiry_date=expiry_date,
            )
            if member.expiry_date < today and member.status == 'active':
                member.status = 'expired'
                member.save(update_fields=['status'])

            created_count += 1

    return Response({
        'message': f'{created_count} purane members register se app mein shift ho gaye!',
        'created_count': created_count,
        'errors': errors,
    }, status=status.HTTP_201_CREATED)


@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def member_detail(request, pk):
    profile = request.user.profile
    gym = profile.gym

    if request.method == 'GET':
        member = Member.objects.filter(id=pk, gym=gym, is_deleted=False).first()
        if not member:
            return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(MemberSerializer(member).data)

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(id=pk, gym=gym, is_deleted=False).first()
        if not member:
            return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        if request.method in {'PUT', 'PATCH'}:
            old_paid = member.amount_paid
            old_expiry = member.expiry_date
            serializer = MemberSerializer(member, data=request.data, partial=True)
            if serializer.is_valid():
                updated_member = serializer.save()
                sync_member_statuses(gym, force=True)
                ActivityLog.objects.create(
                    gym=gym,
                    action_type='EDIT_MEMBER',
                    performed_by=f'{profile.name} ({profile.role})',
                    details=(
                        f"Member '{updated_member.name}' ({updated_member.phone}) edit kiya gaya. "
                        f"Paid: ₹{old_paid} -> ₹{updated_member.amount_paid}, "
                        f"Expiry: {old_expiry} -> {updated_member.expiry_date}"
                    ),
                )
                return Response({
                    'message': 'Member details update ho gayi!',
                    'member': MemberSerializer(updated_member).data,
                })
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        member.is_deleted = True
        member.deleted_at = timezone.now()
        member.deleted_by = request.user
        member.save(update_fields=['is_deleted', 'deleted_at', 'deleted_by'])

        ActivityLog.objects.create(
            gym=gym,
            action_type='DELETE_MEMBER',
            performed_by=f'{profile.name} ({profile.role})',
            details=(
                f"Member '{member.name}' ({member.phone}) ko Recycle Bin mein bheja gaya (30 din restore possible). "
                f"Fees Paid: ₹{member.amount_paid}, Expiry Date: {member.expiry_date}"
            ),
        )
        member_name = member.name

    return Response({'message': f"'{member_name}' Recycle Bin mein move ho gaye (30 din mein restore kiye ja sakte hain)."})


@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def payments_list_collect(request):
    profile = request.user.profile
    gym = profile.gym

    if request.method == 'GET':
        payments = Payment.objects.filter(gym=gym).order_by('-payment_date')[:100]
        return Response(PaymentSerializer(payments, many=True).data)

    member_id = request.data.get('member_id')
    amount_dec = parse_decimal(request.data.get('amount'))
    payment_mode = request.data.get('payment_mode', 'cash')

    try:
        renew_months = int(request.data.get('renew_months', 0) or 0)
    except (ValueError, TypeError):
        return Response({'error': 'renew_months valid number hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    if not member_id or amount_dec is None:
        return Response({'error': 'Member ID aur valid Amount zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    if amount_dec <= Decimal('0'):
        return Response({'error': 'Amount 0 se zyada hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    if payment_mode not in VALID_PAYMENT_MODES:
        return Response({'error': 'Payment mode sirf "cash" ya "upi" ho sakta hai.'}, status=status.HTTP_400_BAD_REQUEST)

    plan_fees = amount_dec
    if renew_months > 0:
        parsed_fees = parse_decimal(request.data.get('plan_fees'), amount_dec)
        if parsed_fees is None or parsed_fees < Decimal('0'):
            return Response({'error': 'plan_fees invalid hai.'}, status=status.HTTP_400_BAD_REQUEST)
        plan_fees = parsed_fees

    today = timezone.localdate()

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(id=member_id, gym=gym, is_deleted=False).first()
        if not member:
            return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        if renew_months > 0:
            base_date = member.expiry_date if member.expiry_date >= today else today
            member.plan_months = renew_months
            member.expiry_date = add_months(base_date, renew_months)
            member.fees_amount = plan_fees
            member.amount_paid = amount_dec
            member.status = 'active'
        else:
            member.amount_paid += amount_dec

        member.save()
        sync_member_statuses(gym, force=True)

        payment = Payment.objects.create(
            gym=gym,
            member=member,
            amount=amount_dec,
            payment_mode=payment_mode,
            collected_by=request.user,
        )
        payment_id = payment.id
        payment_serialized = PaymentSerializer(payment).data
        member_serialized = MemberSerializer(member).data
        invoice_no = payment.invoice_number

    transaction.on_commit(lambda pid=payment_id: send_payment_invoice_async(pid))

    return Response({
        'message': f'₹{amount_dec} payment receive ho gayi aur Invoice ({invoice_no}) bhej diya gaya!',
        'payment': payment_serialized,
        'member': member_serialized,
    }, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def edit_payment(request, pk):
    profile = request.user.profile
    gym = profile.gym

    new_mode = request.data.get('payment_mode')
    if new_mode is not None and new_mode not in VALID_PAYMENT_MODES:
        return Response({'error': 'Payment mode sirf "cash" ya "upi" ho sakta hai.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        payment = Payment.objects.select_related('member').select_for_update().filter(id=pk, gym=gym).first()
        if not payment:
            return Response({'error': 'Payment record nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        member = Member.objects.select_for_update().filter(id=payment.member_id, gym=gym).first()
        if not member:
            return Response({'error': 'Associated member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        old_amount = payment.amount
        old_mode = payment.payment_mode

        new_amount = parse_decimal(request.data.get('amount'), old_amount)
        if new_amount is None or new_amount < Decimal('0'):
            return Response({'error': 'Invalid payment amount.'}, status=status.HTTP_400_BAD_REQUEST)

        diff = new_amount - old_amount
        member.amount_paid = max(member.amount_paid + diff, Decimal('0'))
        member.save(update_fields=['amount_paid'])

        payment.amount = new_amount
        if new_mode is not None:
            payment.payment_mode = new_mode
        payment.save()

        ActivityLog.objects.create(
            gym=gym,
            action_type='EDIT_PAYMENT',
            performed_by=f'{profile.name} ({profile.role})',
            details=(
                f"Member '{member.name}' ki payment ({payment.invoice_number}) edit hui: "
                f'₹{old_amount} ({old_mode}) -> ₹{new_amount} ({payment.payment_mode})'
            ),
        )
        payment_data = PaymentSerializer(payment).data

    return Response({
        'message': 'Payment update ho gayi (Owner log mein record kar diya gaya hai).',
        'payment': payment_data,
    })


@api_view(['POST'])
@permission_classes([AllowAny])
def qr_attendance_checkin(request, gym_id):
    gym = Gym.objects.filter(id=gym_id).first()
    if not gym:
        return Response({'error': 'Invalid Gym QR Code.'}, status=status.HTTP_404_NOT_FOUND)

    today = timezone.localdate()
    if gym.subscription_status == 'expired' or gym.subscription_expiry < today:
        return Response({'error': 'Is gym ka system abhi inactive hai.'}, status=status.HTTP_403_FORBIDDEN)

    raw_phone = str(request.data.get('phone', '')).strip()
    digits = ''.join(filter(str.isdigit, raw_phone))
    if len(digits) < 10:
        return Response({'error': 'Kripya apna 10-digit mobile number dalein.'}, status=status.HTTP_400_BAD_REQUEST)

    last_10 = digits[-10:]

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(gym=gym, is_deleted=False, phone__endswith=last_10).first()
        if not member:
            return Response(
                {'error': 'Yeh number is gym mein registered nahi hai. Reception par milein.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        if member.expiry_date < today and member.status == 'active':
            member.status = 'expired'
            member.save(update_fields=['status'])

        already_checked_in = Attendance.objects.filter(gym=gym, member=member, date=today).exists()
        if not already_checked_in:
            Attendance.objects.create(gym=gym, member=member, date=today)
            member.last_attendance_date = today
            member.save(update_fields=['last_attendance_date'])

    alert_msg = None
    if member.status == 'expired':
        alert_msg = f"Aapka plan {member.expiry_date.strftime('%d-%b-%Y')} ko expire ho chuka hai. Kripya renew karein!"
    elif (member.expiry_date - today).days <= 3:
        alert_msg = f"Reminder: Aapka plan {member.expiry_date.strftime('%d-%b-%Y')} ko expire ho raha hai."

    return Response({
        'message': f'Welcome {member.name}! Aaj ki attendance lag gayi hai.',
        'already_checked_in': already_checked_in,
        'member_name': member.name,
        'status': member.status,
        'expiry_date': member.expiry_date,
        'pending_due': float(member.pending_due),
        'alert': alert_msg,
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def today_attendance_list(request):
    gym = request.user.profile.gym
    today = timezone.localdate()
    records = Attendance.objects.filter(gym=gym, date=today).order_by('-time')
    return Response({
        'date': today,
        'total_present': records.count(),
        'attendances': AttendanceSerializer(records, many=True).data,
    })


@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def missing_members_list(request):
    gym = request.user.profile.gym
    sync_member_statuses(gym)
    today = timezone.localdate()
    seven_days_ago = today - timedelta(days=7)

    missing_qs = Member.objects.filter(gym=gym, is_deleted=False, status='active').filter(
        Q(last_attendance_date__lte=seven_days_ago)
        | Q(last_attendance_date__isnull=True, join_date__lte=seven_days_ago)
    ).order_by('last_attendance_date')

    return Response({
        'count': missing_qs.count(),
        'missing_members': MemberSerializer(missing_qs, many=True).data,
    })


@api_view(['GET'])
@permission_classes([IsGymOwner])
def owner_activity_logs(request):
    gym = request.user.profile.gym
    logs = ActivityLog.objects.filter(gym=gym).order_by('-timestamp')[:100]
    return Response(ActivityLogSerializer(logs, many=True).data)


@api_view(['POST'])
@permission_classes([IsGymOwner])
def trigger_reminders_now(request):
    stats = run_daily_automations()
    return Response({
        'message': 'Saare automatic reminders bhej diye gaye!',
        'stats': stats,
    })


@api_view(['GET'])
@permission_classes([IsGymUser])
def download_invoice_pdf(request, pk):
    gym = request.user.profile.gym
    payment = Payment.objects.select_related('gym', 'member').filter(id=pk, gym=gym).first()
    if not payment:
        return Response({'error': 'Invoice nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    pdf_bytes = generate_invoice_pdf(payment)
    inv_no = payment.invoice_number or f'INV-{payment.id}'
    response = HttpResponse(pdf_bytes, content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="{inv_no}.pdf"'
    return response


@api_view(['GET', 'POST'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def expenses_list_create(request):
    gym = request.user.profile.gym

    if request.method == 'GET':
        month_param = request.query_params.get('month')
        today = timezone.localdate()

        year, month = today.year, today.month
        if month_param and len(month_param) == 7:
            try:
                parsed_year, parsed_month = map(int, month_param.split('-'))
                if 1 <= parsed_month <= 12:
                    year, month = parsed_year, parsed_month
            except ValueError:
                pass

        expenses_qs = Expense.objects.filter(
            gym=gym,
            expense_date__year=year,
            expense_date__month=month,
        ).order_by('-expense_date', '-created_at')

        total_expenses = expenses_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0')

        total_revenue = Payment.objects.filter(
            gym=gym,
            payment_date__year=year,
            payment_date__month=month,
        ).aggregate(total=Sum('amount'))['total'] or Decimal('0')

        net_profit = total_revenue - total_expenses

        return Response({
            'month': f'{year}-{month:02d}',
            'total_revenue': float(total_revenue),
            'total_expenses': float(total_expenses),
            'net_profit': float(net_profit),
            'expenses': ExpenseSerializer(expenses_qs, many=True).data,
        })

    serializer = ExpenseSerializer(data=request.data)
    if serializer.is_valid():
        expense = serializer.save(gym=gym, created_by=request.user)
        return Response({
            'message': f"'{expense.title}' (₹{expense.amount}) kharcha save ho gaya!",
            'expense': ExpenseSerializer(expense).data,
        }, status=status.HTTP_201_CREATED)

    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['DELETE'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def expense_detail(request, pk):
    profile = request.user.profile
    gym = profile.gym

    with transaction.atomic():
        expense = Expense.objects.filter(id=pk, gym=gym).first()
        if not expense:
            return Response({'error': 'Expense record nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        title = expense.title
        amount = expense.amount
        expense.delete()

        ActivityLog.objects.create(
            gym=gym,
            action_type='DELETE_EXPENSE',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"Kharcha '{title}' (₹{amount}) delete kiya gaya.",
        )

    return Response({'message': f"'{title}' delete ho gaya."})


@api_view(['GET'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def export_members(request):
    profile = request.user.profile
    gym = profile.gym
    today = timezone.localdate()
    sync_member_statuses(gym)

    queryset = Member.objects.filter(gym=gym, is_deleted=False).order_by('-created_at')
    search = request.query_params.get('search', '').strip()
    status_filter = request.query_params.get('status', '').strip().lower()
    plan_months = request.query_params.get('plan_months', '').strip()

    if search:
        queryset = queryset.filter(Q(name__icontains=search) | Q(phone__icontains=search))
    if plan_months.isdigit():
        queryset = queryset.filter(plan_months=int(plan_months))

    if status_filter in {'active', 'expired', 'frozen'}:
        members = list(queryset.filter(status=status_filter))
    elif status_filter == 'due':
        members = filter_due_members(queryset)
    elif status_filter == 'expiring_soon':
        members = list(
            queryset.filter(expiry_date__gte=today, expiry_date__lte=today + timedelta(days=3)).order_by('expiry_date')
        )
    elif status_filter == 'inactive':
        seven_days_ago = today - timedelta(days=7)
        members = list(
            queryset.filter(status='active').filter(
                Q(last_attendance_date__lte=seven_days_ago)
                | Q(last_attendance_date__isnull=True, join_date__lte=seven_days_ago)
            )
        )
    else:
        members = list(queryset)

    export_format = request.query_params.get('format', 'xlsx').lower()
    headers = [
        'Member ID', 'Full Name', 'Mobile Number', 'Email', 'Gender',
        'Joining Date', 'Membership Plan (Months)', 'Expiry Date',
        'Total Fees (Rs)', 'Paid Amount (Rs)', 'Pending Amount (Rs)', 'Status',
    ]

    rows = [
        [
            m.id,
            m.name,
            m.phone,
            m.email or '',
            m.gender or '-',
            m.join_date.strftime('%d-%b-%Y') if m.join_date else '',
            m.plan_months,
            m.expiry_date.strftime('%d-%b-%Y') if m.expiry_date else '',
            float(m.fees_amount),
            float(m.amount_paid),
            float(m.pending_due),
            m.status.upper(),
        ]
        for m in members
    ]

    ActivityLog.objects.create(
        gym=gym,
        action_type='EXPORT_MEMBERS',
        performed_by=f'{profile.name} ({profile.role})',
        details=f"{len(members)} members exported as {export_format.upper()} (Filter: {status_filter or 'all'}).",
    )

    safe_gym = ''.join(c if c.isalnum() else '_' for c in gym.gym_name).strip('_') or 'GymMate'
    date_str = today.strftime('%Y-%m-%d')

    if export_format == 'csv':
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="{safe_gym}_members_{date_str}.csv"'
        writer = csv.writer(response)
        writer.writerow([f'{gym.gym_name} - Members Export', f'Export Date: {date_str}', f'Filter: {status_filter or "All"}'])
        writer.writerow([])
        writer.writerow(headers)
        writer.writerows(rows)
        return response

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Members'

    ws.append([f'{gym.gym_name} - Members Export'])
    ws['A1'].font = Font(bold=True, size=14)
    ws.append([f'Export Date: {today.strftime("%d-%b-%Y")}', f'Filter: {status_filter or "All"}', f'Total: {len(members)}'])
    ws.append([])
    ws.append(headers)

    header_fill = PatternFill(start_color='111827', end_color='111827', fill_type='solid')
    header_font = Font(bold=True, color='FFFFFF')
    for cell in ws[4]:
        cell.fill = header_fill
        cell.font = header_font

    for row in rows:
        ws.append(row)

    output = BytesIO()
    wb.save(output)
    output.seek(0)

    response = HttpResponse(
        output.getvalue(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = f'attachment; filename="{safe_gym}_members_{date_str}.xlsx"'
    return response


@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def member_payment_history(request, pk):
    gym = request.user.profile.gym
    member = Member.objects.filter(id=pk, gym=gym, is_deleted=False).first()
    if not member:
        return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    payments = (
        Payment.objects.filter(gym=gym, member=member)
        .select_related('collected_by', 'collected_by__profile')
        .order_by('-payment_date')
    )

    history = []
    for p in payments:
        local_dt = timezone.localtime(p.payment_date) if timezone.is_aware(p.payment_date) else p.payment_date
        history.append({
            'id': p.id,
            'invoice_number': p.invoice_number or f'INV-{p.id}',
            'amount': float(p.amount),
            'payment_mode': p.payment_mode,
            'payment_date': local_dt.strftime('%d-%b-%Y %I:%M %p'),
            'collected_by': _user_display_name(p.collected_by),
            'status': 'completed',
        })

    return Response({
        'member': MemberSerializer(member).data,
        'summary': {
            'total_fees': float(member.fees_amount),
            'total_paid': float(member.amount_paid),
            'pending_due': float(member.pending_due),
            'total_transactions': len(history),
        },
        'payments': history,
    })


@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def member_freeze_view(request, pk):
    profile = request.user.profile
    gym = profile.gym
    sync_member_statuses(gym)

    member = Member.objects.filter(id=pk, gym=gym, is_deleted=False).first()
    if not member:
        return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        freezes = MembershipFreeze.objects.filter(gym=gym, member=member).order_by('-created_at')
        data = [
            {
                'id': f.id,
                'start_date': f.start_date.strftime('%Y-%m-%d'),
                'end_date': f.end_date.strftime('%Y-%m-%d'),
                'duration_days': f.duration_days,
                'reason': f.reason,
                'previous_expiry_date': f.previous_expiry_date.strftime('%Y-%m-%d'),
                'new_expiry_date': f.new_expiry_date.strftime('%Y-%m-%d'),
                'created_at': (
                    timezone.localtime(f.created_at) if timezone.is_aware(f.created_at) else f.created_at
                ).strftime('%d-%b-%Y %I:%M %p'),
            }
            for f in freezes
        ]
        return Response({
            'member': MemberSerializer(member).data,
            'freezes': data,
        })

    if profile.role != 'owner':
        return Response(
            {'error': 'Sirf Gym Owner hi membership freeze kar sakta hai.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    start_raw = str(request.data.get('start_date', '')).strip()
    end_raw = str(request.data.get('end_date', '')).strip()
    reason = str(request.data.get('reason', '')).strip()

    if not start_raw or not end_raw or not reason:
        return Response(
            {'error': 'Start date, End date aur Reason teeno zaroori hain.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        start_date = datetime.strptime(start_raw, '%Y-%m-%d').date()
        end_date = datetime.strptime(end_raw, '%Y-%m-%d').date()
    except ValueError:
        return Response({'error': 'Date format YYYY-MM-DD hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    if end_date < start_date:
        return Response(
            {'error': 'End date, Start date ke baad ya barabar honi chahiye.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    duration_days = (end_date - start_date).days + 1
    today = timezone.localdate()

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(id=pk, gym=gym, is_deleted=False).first()
        overlap = MembershipFreeze.objects.filter(
            gym=gym,
            member=member,
            start_date__lte=end_date,
            end_date__gte=start_date,
        ).exists()
        if overlap:
            return Response(
                {'error': 'In dates mein pehle se ek freeze period active/scheduled hai.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_expiry = member.expiry_date
        new_expiry = old_expiry + timedelta(days=duration_days)
        member.expiry_date = new_expiry
        if start_date <= today <= end_date:
            member.status = 'frozen'
        member.save(update_fields=['expiry_date', 'status'])

        freeze = MembershipFreeze.objects.create(
            gym=gym,
            member=member,
            start_date=start_date,
            end_date=end_date,
            duration_days=duration_days,
            reason=reason,
            previous_expiry_date=old_expiry,
            new_expiry_date=new_expiry,
            created_by=request.user,
        )
        sync_member_statuses(gym, force=True)

        ActivityLog.objects.create(
            gym=gym,
            action_type='FREEZE_MEMBER',
            performed_by=f'{profile.name} ({profile.role})',
            details=(
                f"Member '{member.name}' ko {duration_days} din ({start_date} se {end_date}) "
                f"freeze kiya gaya. Reason: {reason}. Expiry: {old_expiry} -> {new_expiry}"
            ),
        )

    return Response({
        'message': f'{member.name} ki membership {duration_days} din ke liye freeze ho gayi (Expiry: {new_expiry}).',
        'member': MemberSerializer(member).data,
        'freeze': {
            'id': freeze.id,
            'start_date': freeze.start_date.strftime('%Y-%m-%d'),
            'end_date': freeze.end_date.strftime('%Y-%m-%d'),
            'duration_days': freeze.duration_days,
            'reason': freeze.reason,
            'previous_expiry_date': freeze.previous_expiry_date.strftime('%Y-%m-%d'),
            'new_expiry_date': freeze.new_expiry_date.strftime('%Y-%m-%d'),
        },
    }, status=status.HTTP_201_CREATED)


@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def daily_cash_closing(request):
    profile = request.user.profile
    gym = profile.gym

    date_param = request.query_params.get('date') or request.data.get('closing_date')
    target_date = timezone.localdate()
    if date_param:
        try:
            target_date = datetime.strptime(str(date_param).strip(), '%Y-%m-%d').date()
        except ValueError:
            return Response({'error': 'Date format YYYY-MM-DD hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    if request.method == 'GET':
        totals = _compute_daily_totals(gym, target_date)
        existing = DailyCashClosing.objects.filter(gym=gym, closing_date=target_date).first()
        history_qs = (
            DailyCashClosing.objects.filter(gym=gym)
            .select_related('submitted_by', 'submitted_by__profile', 'verified_by', 'verified_by__profile')
            .order_by('-closing_date', '-created_at')[:30]
        )

        return Response({
            'date': target_date.strftime('%Y-%m-%d'),
            'live_summary': {
                'cash_collection': float(totals['cash_collection']),
                'upi_collection': float(totals['upi_collection']),
                'other_collection': float(totals['other_collection']),
                'total_collection': float(
                    totals['cash_collection'] + totals['upi_collection'] + totals['other_collection']
                ),
                'total_expenses': float(totals['total_expenses']),
                'expected_cash': float(totals['expected_cash']),
            },
            'today_closing': _serialize_closing(existing) if existing else None,
            'history': [_serialize_closing(c) for c in history_qs],
        })

    actual_cash = parse_decimal(request.data.get('actual_cash'))
    if actual_cash is None or actual_cash < Decimal('0'):
        return Response({'error': 'Valid Actual Cash amount dalein.'}, status=status.HTTP_400_BAD_REQUEST)

    notes = str(request.data.get('notes', '')).strip()

    with transaction.atomic():
        if DailyCashClosing.objects.filter(gym=gym, closing_date=target_date).exists():
            return Response(
                {'error': f'{target_date} ki Daily Cash Closing pehle hi submit ho chuki hai (edit allowed nahi hai).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        totals = _compute_daily_totals(gym, target_date)
        expected_cash = totals['expected_cash']
        difference = actual_cash - expected_cash

        closing = DailyCashClosing.objects.create(
            gym=gym,
            closing_date=target_date,
            cash_collection=totals['cash_collection'],
            upi_collection=totals['upi_collection'],
            other_collection=totals['other_collection'],
            total_expenses=totals['total_expenses'],
            expected_cash=expected_cash,
            actual_cash=actual_cash,
            difference=difference,
            notes=notes,
            submitted_by=request.user,
            is_verified=(profile.role == 'owner'),
            verified_by=(request.user if profile.role == 'owner' else None),
            verified_at=(timezone.now() if profile.role == 'owner' else None),
        )

        discrepancy_tag = f" [DISCREPANCY ALERT: ₹{difference}]" if difference != Decimal('0') else " [Matched]"
        ActivityLog.objects.create(
            gym=gym,
            action_type='CASH_CLOSING',
            performed_by=f'{profile.name} ({profile.role})',
            details=(
                f"Daily Cash Closing ({target_date}): Expected ₹{expected_cash}, "
                f"Actual ₹{actual_cash}, Diff ₹{difference}.{discrepancy_tag}"
            ),
        )

    return Response({
        'message': (
            f'Cash Closing submit ho gayi! Discrepancy Alert: ₹{difference}'
            if difference != Decimal('0')
            else 'Daily Cash Closing submit ho gayi — Cash bilkul match hua!'
        ),
        'closing': _serialize_closing(closing),
    }, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def verify_cash_closing(request, pk):
    profile = request.user.profile
    gym = profile.gym

    with transaction.atomic():
        closing = DailyCashClosing.objects.select_for_update().filter(id=pk, gym=gym).first()
        if not closing:
            return Response({'error': 'Cash closing record nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        if closing.is_verified:
            return Response({'message': 'Yeh closing pehle se verified hai.', 'closing': _serialize_closing(closing)})

        closing.is_verified = True
        closing.verified_by = request.user
        closing.verified_at = timezone.now()
        closing.save(update_fields=['is_verified', 'verified_by', 'verified_at'])

        ActivityLog.objects.create(
            gym=gym,
            action_type='VERIFY_CLOSING',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"{closing.closing_date} ki Daily Cash Closing verify ki gayi (Diff: ₹{closing.difference}).",
        )

    return Response({
        'message': f'{closing.closing_date} ki Cash Closing verify ho gayi!',
        'closing': _serialize_closing(closing),
    })