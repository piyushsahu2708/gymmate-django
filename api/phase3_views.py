from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation

from django.db.models import Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import (
    Member,
    MembershipPlan,
    NotificationLog,
    Payment,
    StaffAttendance,
    StaffSalary,
    UserProfile,
)
from .permissions import IsGymOwner, IsGymUser, IsSubscriptionActive


def _dec(val, default=None):
    if val is None or val == '':
        return default
    try:
        return Decimal(str(val))
    except (InvalidOperation, ValueError, TypeError):
        return None


# 1. MONTHLY REVENUE COMPARISON & PLAN PERFORMANCE
@api_view(['GET'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def business_analytics(request):
    gym = request.user.profile.gym
    today = timezone.localdate()

    # Last 6 months revenue comparison
    monthly_series = []
    for i in range(5, -1, -1):
        month_date = (today.replace(day=1) - timedelta(days=i * 30)).replace(day=1)
        y, m = month_date.year, month_date.month
        rev = (
            Payment.objects.filter(gym=gym, payment_date__year=y, payment_date__month=m)
            .aggregate(total=Sum('amount'))['total']
            or Decimal('0')
        )
        monthly_series.append({
            'month': f'{y}-{m:02d}',
            'label': month_date.strftime('%b %Y'),
            'revenue': float(rev),
        })

    curr_rev = monthly_series[-1]['revenue'] if monthly_series else 0.0
    prev_rev = monthly_series[-2]['revenue'] if len(monthly_series) >= 2 else 0.0
    growth_pct = round(((curr_rev - prev_rev) / prev_rev) * 100, 1) if prev_rev > 0 else 0.0

    # Plan performance
    plans = (
        Member.objects.filter(gym=gym, is_deleted=False)
        .values('plan_months')
        .order_by('plan_months')
    )
    plan_map = {}
    for p in plans:
        pm = p['plan_months']
        plan_map[pm] = plan_map.get(pm, 0) + 1

    plan_performance = [
        {'plan_months': k, 'label': f'{k} Month{"s" if k > 1 else ""}', 'members_count': v}
        for k, v in plan_map.items()
    ]

    return Response({
        'current_month_revenue': curr_rev,
        'previous_month_revenue': prev_rev,
        'growth_percentage': growth_pct,
        'monthly_series': monthly_series,
        'plan_performance': plan_performance,
    })


# 2. STAFF ATTENDANCE & SALARY RECORDS
@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def staff_attendance_view(request):
    profile = request.user.profile
    gym = profile.gym
    today = timezone.localdate()

    if request.method == 'GET':
        qs = StaffAttendance.objects.filter(gym=gym).select_related('staff').order_by('-date', '-check_in')[:60]
        staff_list = UserProfile.objects.filter(gym=gym)
        return Response({
            'staff_list': [{'id': s.id, 'name': s.name, 'role': s.role} for s in staff_list],
            'records': [
                {
                    'id': r.id,
                    'staff_id': r.staff_id,
                    'staff_name': r.staff.name,
                    'role': r.staff.role,
                    'date': r.date.strftime('%Y-%m-%d'),
                    'check_in': r.check_in.strftime('%I:%M %p') if r.check_in else '',
                    'check_out': r.check_out.strftime('%I:%M %p') if r.check_out else None,
                    'is_late': r.is_late,
                    'notes': r.notes,
                }
                for r in qs
            ],
        })

    staff_id = request.data.get('staff_id') or profile.id
    if profile.role != 'owner' and int(staff_id) != profile.id:
        return Response({'error': 'Staff sirf apni attendance mark kar sakta hai.'}, status=status.HTTP_403_FORBIDDEN)

    staff_obj = UserProfile.objects.filter(id=staff_id, gym=gym).first()
    if not staff_obj:
        return Response({'error': 'Staff nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    action = request.data.get('action', 'checkin')
    now_time = timezone.localtime().time()

    existing = StaffAttendance.objects.filter(gym=gym, staff=staff_obj, date=today).first()
    if action == 'checkout':
        if not existing:
            return Response({'error': 'Aaj ka check-in pehle mark karein.'}, status=status.HTTP_400_BAD_REQUEST)
        existing.check_out = now_time
        existing.save(update_fields=['check_out'])
        return Response({'message': f'{staff_obj.name} ka check-out record ho gaya!'})

    if existing:
        return Response({'error': f'{staff_obj.name} ka aaj ka check-in pehle se hai.'}, status=status.HTTP_400_BAD_REQUEST)

    # Late if check-in after 10:00 AM
    is_late = (now_time.hour > 10) or (now_time.hour == 10 and now_time.minute > 0)
    StaffAttendance.objects.create(
        gym=gym,
        staff=staff_obj,
        date=today,
        check_in=now_time,
        is_late=is_late,
        notes=str(request.data.get('notes', '')).strip(),
    )
    return Response({
        'message': f'{staff_obj.name} ki attendance mark ho gayi!' + (' (Late)' if is_late else ''),
    }, status=status.HTTP_201_CREATED)


@api_view(['GET', 'POST'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def staff_salary_view(request):
    gym = request.user.profile.gym

    if request.method == 'GET':
        qs = StaffSalary.objects.filter(gym=gym).select_related('staff').order_by('-month', '-created_at')[:60]
        return Response([
            {
                'id': s.id,
                'staff_name': s.staff.name,
                'month': s.month,
                'base_salary': float(s.base_salary),
                'deductions': float(s.deductions),
                'bonus': float(s.bonus),
                'net_paid': float(s.net_paid),
                'paid_on': s.paid_on.strftime('%Y-%m-%d'),
            }
            for s in qs
        ])

    staff_id = request.data.get('staff_id')
    month = str(request.data.get('month', '')).strip() or timezone.localdate().strftime('%Y-%m')
    base_sal = _dec(request.data.get('base_salary'))
    deductions = _dec(request.data.get('deductions'), Decimal('0'))
    bonus = _dec(request.data.get('bonus'), Decimal('0'))

    staff_obj = UserProfile.objects.filter(id=staff_id, gym=gym).first()
    if not staff_obj or base_sal is None or deductions is None or bonus is None:
        return Response({'error': 'Valid staff aur salary details dalein.'}, status=status.HTTP_400_BAD_REQUEST)

    net_paid = max(base_sal - deductions + bonus, Decimal('0'))
    rec = StaffSalary.objects.create(
        gym=gym,
        staff=staff_obj,
        month=month,
        base_salary=base_sal,
        deductions=deductions,
        bonus=bonus,
        net_paid=net_paid,
    )
    return Response({'message': f'{staff_obj.name} ki ₹{net_paid} salary record ho gayi!', 'id': rec.id}, status=status.HTTP_201_CREATED)


# 3. BIRTHDAY WISHES & NOTIFICATION LOGS + RETRY
@api_view(['GET', 'POST'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def birthdays_and_notifications(request):
    gym = request.user.profile.gym
    today = timezone.localdate()

    if request.method == 'GET':
        bday_members = Member.objects.filter(
            gym=gym,
            is_deleted=False,
            date_of_birth__month=today.month,
            date_of_birth__day=today.day,
        )
        logs = NotificationLog.objects.filter(gym=gym).order_by('-sent_at')[:50]
        return Response({
            'today_birthdays': [
                {'id': m.id, 'name': m.name, 'phone': m.phone, 'email': m.email or ''}
                for m in bday_members
            ],
            'logs': [
                {
                    'id': l.id,
                    'category': l.category,
                    'channel': l.channel,
                    'recipient': l.recipient,
                    'message': l.message,
                    'status': l.status,
                    'retry_count': l.retry_count,
                    'sent_at': timezone.localtime(l.sent_at).strftime('%d-%b-%Y %I:%M %p'),
                }
                for l in logs
            ],
        })

    # Send wish or broadcast
    member_id = request.data.get('member_id')
    custom_msg = str(request.data.get('message', '')).strip()
    channel = request.data.get('channel', 'email')
    category = request.data.get('category', 'birthday')

    member = Member.objects.filter(id=member_id, gym=gym).first() if member_id else None
    recipient = (member.email or member.phone) if member else str(request.data.get('recipient', 'All Members')).strip()
    msg = custom_msg or f"Happy Birthday {member.name if member else 'Member'} from {gym.gym_name}! Stay strong & fit!"

    log = NotificationLog.objects.create(
        gym=gym,
        member=member,
        category=category,
        channel=channel if channel in {'email', 'whatsapp'} else 'email',
        recipient=recipient,
        message=msg,
        status='sent',
    )
    return Response({'message': 'Notification log record ho gaya!', 'id': log.id}, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def retry_notification(request, pk):
    gym = request.user.profile.gym
    log = NotificationLog.objects.filter(id=pk, gym=gym).first()
    if not log:
        return Response({'error': 'Notification log nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    log.retry_count += 1
    log.status = 'sent'
    log.error_message = ''
    log.save(update_fields=['retry_count', 'status', 'error_message'])
    return Response({'message': 'Notification retry mark ho gaya!', 'retry_count': log.retry_count})


# 4. CUSTOM MEMBERSHIP PLANS
@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def custom_plans_view(request):
    gym = request.user.profile.gym

    if request.method == 'GET':
        plans = MembershipPlan.objects.filter(gym=gym, is_active=True)
        return Response([
            {
                'id': p.id,
                'name': p.name,
                'duration_months': p.duration_months,
                'price': float(p.price),
                'description': p.description,
            }
            for p in plans
        ])

    if request.user.profile.role != 'owner':
        return Response({'error': 'Sirf Owner naya plan bana sakta hai.'}, status=status.HTTP_403_FORBIDDEN)

    name = str(request.data.get('name', '')).strip()
    price = _dec(request.data.get('price'))
    try:
        months = max(int(request.data.get('duration_months', 1) or 1), 1)
    except (ValueError, TypeError):
        months = 1

    if not name or price is None or price <= Decimal('0'):
        return Response({'error': 'Plan naam aur valid price zaroori hai.'}, status=status.HTTP_400_BAD_REQUEST)

    plan = MembershipPlan.objects.create(
        gym=gym,
        name=name,
        duration_months=months,
        price=price,
        description=str(request.data.get('description', '')).strip(),
    )
    return Response({'message': f"'{plan.name}' plan save ho gaya!", 'id': plan.id}, status=status.HTTP_201_CREATED)


# 5. GYM CUSTOM SETTINGS (Hours, Holiday, GST, Invoice Prefix)
@api_view(['GET', 'PATCH'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def gym_custom_settings(request):
    gym = request.user.profile.gym

    if request.method == 'GET':
        return Response({
            'opening_time': gym.opening_time,
            'closing_time': gym.closing_time,
            'weekly_holiday': gym.weekly_holiday,
            'invoice_prefix': gym.invoice_prefix,
            'gst_number': gym.gst_number,
            'gst_percentage': float(gym.gst_percentage),
            'language': gym.language,
        })

    for field in ['opening_time', 'closing_time', 'weekly_holiday', 'invoice_prefix', 'gst_number', 'language']:
        if field in request.data and request.data[field] is not None:
            setattr(gym, field, str(request.data[field]).strip())

    if 'gst_percentage' in request.data:
        gst_val = _dec(request.data.get('gst_percentage'), Decimal('0'))
        if gst_val is not None and gst_val >= Decimal('0'):
            gym.gst_percentage = gst_val

    gym.save()
    return Response({'message': 'Gym custom settings save ho gayi!'})