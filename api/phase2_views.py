import calendar
import csv
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from io import BytesIO

import openpyxl
from openpyxl.styles import Font, PatternFill

from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import (
    ActivityLog,
    Attendance,
    Expense,
    Member,
    MembershipFreeze,
    Payment,
    Refund,
    StaffLoginHistory,
)
from .permissions import IsGymOwner, IsGymUser, IsSubscriptionActive
from .serializers import MemberSerializer


def _parse_decimal(value):
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _user_label(user):
    if not user:
        return 'System'
    if hasattr(user, 'profile'):
        return f"{user.profile.name} ({user.profile.role})"
    return user.username


# 1. ATTENDANCE CALENDAR (Member Profile Monthly Calendar)
@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def member_attendance_calendar(request, pk):
    gym = request.user.profile.gym
    member = Member.objects.filter(id=pk, gym=gym).first()
    if not member:
        return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    today = timezone.localdate()
    month_param = request.query_params.get('month', '').strip()  # YYYY-MM
    year, month = today.year, today.month
    if len(month_param) == 7 and '-' in month_param:
        try:
            y, m = map(int, month_param.split('-'))
            if 1 <= m <= 12:
                year, month = y, m
        except ValueError:
            pass

    _, days_in_month = calendar.monthrange(year, month)
    month_start = datetime(year, month, 1).date()
    month_end = datetime(year, month, days_in_month).date()

    att_records = Attendance.objects.filter(
        gym=gym, member=member, date__gte=month_start, date__lte=month_end
    )
    att_map = {a.date: a for a in att_records}

    freezes = MembershipFreeze.objects.filter(
        gym=gym, member=member, start_date__lte=month_end, end_date__gte=month_start
    )

    days = []
    present_count = 0
    absent_count = 0
    frozen_count = 0

    for day_num in range(1, days_in_month + 1):
        d = datetime(year, month, day_num).date()
        att = att_map.get(d)
        is_frozen = any(f.start_date <= d <= f.end_date for f in freezes)

        if att:
            day_status = 'present'
            present_count += 1
        elif is_frozen:
            day_status = 'frozen'
            frozen_count += 1
        elif d > today or (member.join_date and d < member.join_date):
            day_status = 'inactive'
        else:
            day_status = 'absent'
            absent_count += 1

        days.append({
            'date': d.strftime('%Y-%m-%d'),
            'day': day_num,
            'status': day_status,
            'time': att.time.strftime('%I:%M %p') if (att and att.time) else None,
            'is_manual': att.is_manual if att else False,
            'reason': att.correction_reason if att else '',
        })

    return Response({
        'member_id': member.id,
        'member_name': member.name,
        'month': f'{year}-{month:02d}',
        'summary': {
            'present': present_count,
            'absent': absent_count,
            'frozen': frozen_count,
        },
        'days': days,
    })


# 2. MANUAL ATTENDANCE MARKING
@api_view(['POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def manual_attendance_mark(request):
    profile = request.user.profile
    gym = profile.gym

    member_id = request.data.get('member_id')
    date_raw = str(request.data.get('date', '')).strip()
    time_raw = str(request.data.get('time', '')).strip()
    reason = str(request.data.get('reason', '')).strip()

    if not member_id or not reason:
        return Response({'error': 'Member aur Reason dono zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    att_date = timezone.localdate()
    if date_raw:
        try:
            att_date = datetime.strptime(date_raw, '%Y-%m-%d').date()
        except ValueError:
            return Response({'error': 'Date format YYYY-MM-DD hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    att_time = timezone.localtime().time()
    if time_raw:
        try:
            att_time = datetime.strptime(time_raw[:5], '%H:%M').time()
        except ValueError:
            return Response({'error': 'Time format HH:MM hona chahiye.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(id=member_id, gym=gym, is_deleted=False).first()
        if not member:
            return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        if Attendance.objects.filter(gym=gym, member=member, date=att_date).exists():
            return Response(
                {'error': f'{member.name} ki {att_date} ki attendance pehle se marked hai.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        att = Attendance.objects.create(
            gym=gym,
            member=member,
            date=att_date,
            time=att_time,
            is_manual=True,
            correction_reason=reason,
            marked_by=request.user,
        )

        if not member.last_attendance_date or att_date > member.last_attendance_date:
            member.last_attendance_date = att_date
            member.save(update_fields=['last_attendance_date'])

        ActivityLog.objects.create(
            gym=gym,
            action_type='MANUAL_ATTENDANCE',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"Manual attendance marked for '{member.name}' on {att_date} at {att_time.strftime('%I:%M %p')}. Reason: {reason}",
        )

    return Response({
        'message': f"{member.name} ki manual attendance ({att_date}) mark ho gayi!",
        'attendance': {
            'id': att.id,
            'member_name': member.name,
            'date': att.date.strftime('%Y-%m-%d'),
            'time': att.time.strftime('%I:%M %p'),
            'is_manual': True,
            'reason': att.correction_reason,
        },
    }, status=status.HTTP_201_CREATED)


# 3. DELETE RECOVERY / RECYCLE BIN (30 Days)
@api_view(['GET'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def recycle_bin_members(request):
    gym = request.user.profile.gym
    cutoff = timezone.now() - timedelta(days=30)
    deleted_qs = Member.objects.filter(
        gym=gym, is_deleted=True, deleted_at__gte=cutoff
    ).order_by('-deleted_at')

    data = []
    for m in deleted_qs:
        d_at = timezone.localtime(m.deleted_at) if m.deleted_at else None
        days_left = max(30 - (timezone.now() - m.deleted_at).days, 0) if m.deleted_at else 0
        data.append({
            **MemberSerializer(m).data,
            'deleted_at': d_at.strftime('%d-%b-%Y %I:%M %p') if d_at else '',
            'deleted_by': _user_label(m.deleted_by),
            'days_left': days_left,
        })

    return Response({'count': len(data), 'deleted_members': data})


@api_view(['POST'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def restore_member(request, pk):
    profile = request.user.profile
    gym = profile.gym

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(id=pk, gym=gym, is_deleted=True).first()
        if not member:
            return Response({'error': 'Recycle bin mein yeh member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        member.is_deleted = False
        member.deleted_at = None
        member.deleted_by = None
        member.save(update_fields=['is_deleted', 'deleted_at', 'deleted_by'])

        ActivityLog.objects.create(
            gym=gym,
            action_type='RESTORE_MEMBER',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"Member '{member.name}' ({member.phone}) ko Recycle Bin se restore kiya gaya.",
        )

    return Response({'message': f"'{member.name}' restore ho gaye!", 'member': MemberSerializer(member).data})


@api_view(['DELETE'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def permanent_delete_member(request, pk):
    profile = request.user.profile
    gym = profile.gym

    with transaction.atomic():
        member = Member.objects.select_for_update().filter(id=pk, gym=gym, is_deleted=True).first()
        if not member:
            return Response({'error': 'Recycle bin mein yeh member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        name, phone = member.name, member.phone
        member.delete()

        ActivityLog.objects.create(
            gym=gym,
            action_type='PERMANENT_DELETE_MEMBER',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"Member '{name}' ({phone}) ko permanently delete kiya gaya.",
        )

    return Response({'message': f"'{name}' permanently delete ho gaye."})


# 4. REFUND MANAGEMENT
@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def refunds_list_create(request):
    profile = request.user.profile
    gym = profile.gym

    if request.method == 'GET':
        refunds = (
            Refund.objects.filter(gym=gym)
            .select_related('member', 'payment', 'requested_by', 'approved_by')
            .order_by('-created_at')[:100]
        )
        data = [
            {
                'id': r.id,
                'member_id': r.member_id,
                'member_name': r.member.name,
                'payment_id': r.payment_id,
                'invoice_number': r.payment.invoice_number or f'INV-{r.payment_id}',
                'amount': float(r.amount),
                'reason': r.reason,
                'status': r.status,
                'requested_by': _user_label(r.requested_by),
                'approved_by': _user_label(r.approved_by) if r.approved_by else None,
                'created_at': timezone.localtime(r.created_at).strftime('%d-%b-%Y %I:%M %p'),
            }
            for r in refunds
        ]
        return Response(data)

    payment_id = request.data.get('payment_id')
    amount_dec = _parse_decimal(request.data.get('amount'))
    reason = str(request.data.get('reason', '')).strip()

    if not payment_id or amount_dec is None or amount_dec <= Decimal('0') or not reason:
        return Response(
            {'error': 'Payment ID, valid Refund Amount (>0) aur Reason zaroori hain.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic():
        payment = Payment.objects.select_related('member').select_for_update().filter(id=payment_id, gym=gym).first()
        if not payment:
            return Response({'error': 'Payment record nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

        already_refunded = (
            Refund.objects.filter(gym=gym, payment=payment, status__in=['pending', 'approved'])
            .aggregate(total=Sum('amount'))['total']
            or Decimal('0')
        )
        refundable = payment.amount - already_refunded
        if amount_dec > refundable:
            return Response(
                {'error': f'Max refundable balance ₹{refundable} hai.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        is_owner = profile.role == 'owner'
        refund = Refund.objects.create(
            gym=gym,
            payment=payment,
            member=payment.member,
            amount=amount_dec,
            reason=reason,
            status='approved' if is_owner else 'pending',
            requested_by=request.user,
            approved_by=request.user if is_owner else None,
            approved_at=timezone.now() if is_owner else None,
        )

        if is_owner:
            member = payment.member
            member.amount_paid = max(member.amount_paid - amount_dec, Decimal('0'))
            member.save(update_fields=['amount_paid'])

        ActivityLog.objects.create(
            gym=gym,
            action_type='REFUND_PAYMENT',
            performed_by=f'{profile.name} ({profile.role})',
            details=(
                f"Refund ₹{amount_dec} for '{payment.member.name}' ({payment.invoice_number}) "
                f"[{refund.status.upper()}]. Reason: {reason}"
            ),
        )

    return Response({
        'message': (
            f'₹{amount_dec} refund approve aur record ho gaya!'
            if is_owner
            else f'₹{amount_dec} refund request submit ho gayi (Owner approval pending).'
        ),
        'refund_id': refund.id,
        'status': refund.status,
    }, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def approve_reject_refund(request, pk):
    profile = request.user.profile
    gym = profile.gym
    action = str(request.data.get('action', 'approve')).lower()
    if action not in {'approve', 'reject'}:
        return Response({'error': 'Action sirf "approve" ya "reject" ho sakta hai.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        refund = Refund.objects.select_related('member', 'payment').select_for_update().filter(id=pk, gym=gym).first()
        if not refund:
            return Response({'error': 'Refund record nahi mila.'}, status=status.HTTP_404_NOT_FOUND)
        if refund.status != 'pending':
            return Response({'error': f'Yeh refund pehle se {refund.status} hai.'}, status=status.HTTP_400_BAD_REQUEST)

        refund.status = 'approved' if action == 'approve' else 'rejected'
        refund.approved_by = request.user
        refund.approved_at = timezone.now()
        refund.save(update_fields=['status', 'approved_by', 'approved_at'])

        if action == 'approve':
            member = refund.member
            member.amount_paid = max(member.amount_paid - refund.amount, Decimal('0'))
            member.save(update_fields=['amount_paid'])

        ActivityLog.objects.create(
            gym=gym,
            action_type='REFUND_PAYMENT',
            performed_by=f'{profile.name} ({profile.role})',
            details=f"Refund ₹{refund.amount} for '{refund.member.name}' {refund.status.upper()} by Owner.",
        )

    return Response({'message': f'Refund {refund.status} ho gaya!', 'status': refund.status})


# 5. STAFF LOGIN HISTORY
@api_view(['GET'])
@permission_classes([IsGymOwner])
def staff_login_history(request):
    gym = request.user.profile.gym
    logs = StaffLoginHistory.objects.filter(gym=gym).order_by('-login_time')[:100]
    data = [
        {
            'id': log.id,
            'staff_name': log.staff_name,
            'role': log.role,
            'login_time': timezone.localtime(log.login_time).strftime('%d-%b-%Y %I:%M %p'),
            'logout_time': timezone.localtime(log.logout_time).strftime('%d-%b-%Y %I:%M %p') if log.logout_time else None,
            'last_active': timezone.localtime(log.last_active).strftime('%d-%b-%Y %I:%M %p'),
            'device_info': log.device_info or 'Web Browser',
            'ip_address': log.ip_address,
        }
        for log in logs
    ]
    return Response(data)


# 6. ATTENDANCE REPORTS & EXPORT (Daily / Weekly / Monthly / Peak Hours)
@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def attendance_reports(request):
    gym = request.user.profile.gym
    today = timezone.localdate()
    report_type = request.query_params.get('type', 'monthly').lower()
    export_format = request.query_params.get('format', 'json').lower()

    if report_type == 'daily':
        start_date = today
    elif report_type == 'weekly':
        start_date = today - timedelta(days=6)
    else:
        start_date = today.replace(day=1)

    qs = Attendance.objects.filter(gym=gym, date__gte=start_date, date__lte=today).select_related('member')

    # Peak Hours breakdown
    hour_counts = {}
    for a in qs:
        if a.time:
            h = a.time.hour
            label = f"{h % 12 or 12} {'AM' if h < 12 else 'PM'}"
            hour_counts[label] = hour_counts.get(label, 0) + 1
    peak_hours = sorted(
        [{'hour': k, 'checkins': v} for k, v in hour_counts.items()],
        key=lambda x: x['checkins'],
        reverse=True,
    )

    if export_format in {'csv', 'xlsx'}:
        headers = ['Date', 'Time', 'Member Name', 'Phone', 'Type', 'Reason']
        rows = [
            [
                a.date.strftime('%d-%b-%Y'),
                a.time.strftime('%I:%M %p') if a.time else '',
                a.member.name,
                a.member.phone,
                'Manual' if a.is_manual else 'QR',
                a.correction_reason or '-',
            ]
            for a in qs.order_by('-date', '-time')
        ]
        safe_gym = ''.join(c if c.isalnum() else '_' for c in gym.gym_name).strip('_') or 'GymMate'
        if export_format == 'csv':
            resp = HttpResponse(content_type='text/csv')
            resp['Content-Disposition'] = f'attachment; filename="{safe_gym}_attendance_{report_type}.csv"'
            writer = csv.writer(resp)
            writer.writerow(headers)
            writer.writerows(rows)
            return resp

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = 'Attendance'
        ws.append(headers)
        for cell in ws[1]:
            cell.fill = PatternFill(start_color='111827', end_color='111827', fill_type='solid')
            cell.font = Font(bold=True, color='FFFFFF')
        for r in rows:
            ws.append(r)
        out = BytesIO()
        wb.save(out)
        out.seek(0)
        resp = HttpResponse(
            out.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        resp['Content-Disposition'] = f'attachment; filename="{safe_gym}_attendance_{report_type}.xlsx"'
        return resp

    daily_breakdown = list(
        qs.values('date').annotate(count=Count('id')).order_by('-date')
    )
    member_wise = list(
        qs.values('member_id', 'member__name', 'member__phone')
        .annotate(visits=Count('id'))
        .order_by('-visits')[:50]
    )

    return Response({
        'report_type': report_type,
        'start_date': start_date.strftime('%Y-%m-%d'),
        'end_date': today.strftime('%Y-%m-%d'),
        'total_checkins': qs.count(),
        'daily_breakdown': [
            {'date': d['date'].strftime('%Y-%m-%d'), 'count': d['count']} for d in daily_breakdown
        ],
        'peak_hours': peak_hours[:10],
        'member_wise': [
            {
                'member_id': m['member_id'],
                'name': m['member__name'],
                'phone': m['member__phone'],
                'visits': m['visits'],
            }
            for m in member_wise
        ],
    })


# 7. GYMMATE DAILY OWNER SUMMARY
@api_view(['GET'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def daily_owner_summary(request):
    gym = request.user.profile.gym
    today = timezone.localdate()
    date_param = request.query_params.get('date', '').strip()
    if date_param:
        try:
            today = datetime.strptime(date_param, '%Y-%m-%d').date()
        except ValueError:
            pass

    members_qs = Member.objects.filter(gym=gym, is_deleted=False)
    total_members = members_qs.count()
    todays_attendance = Attendance.objects.filter(gym=gym, date=today).count()
    new_members = members_qs.filter(join_date=today).count()

    payments_today = Payment.objects.filter(gym=gym, payment_date__date=today)
    cash_col = payments_today.filter(payment_mode='cash').aggregate(total=Sum('amount'))['total'] or Decimal('0')
    upi_col = payments_today.filter(payment_mode='upi').aggregate(total=Sum('amount'))['total'] or Decimal('0')
    total_col = cash_col + upi_col

    refunds_today = (
        Refund.objects.filter(gym=gym, status='approved', approved_at__date=today)
        .aggregate(total=Sum('amount'))['total']
        or Decimal('0')
    )
    todays_expenses = (
        Expense.objects.filter(gym=gym, expense_date=today).aggregate(total=Sum('amount'))['total']
        or Decimal('0')
    )
    pending_payments = (
        members_qs.filter(fees_amount__gt=F('amount_paid'))
        .aggregate(total=Sum(F('fees_amount') - F('amount_paid')))['total']
        or Decimal('0')
    )
    expiring_soon = members_qs.filter(expiry_date__gte=today, expiry_date__lte=today + timedelta(days=3)).count()
    seven_days_ago = today - timedelta(days=7)
    inactive_members = members_qs.filter(status='active').filter(
        Q(last_attendance_date__lte=seven_days_ago)
        | Q(last_attendance_date__isnull=True, join_date__lte=seven_days_ago)
    ).count()

    net_daily_cash_flow = total_col - refunds_today - todays_expenses

    return Response({
        'gym_name': gym.gym_name,
        'date': today.strftime('%d %B %Y'),
        'total_members': total_members,
        'todays_attendance': todays_attendance,
        'new_members': new_members,
        'cash_collection': float(cash_col),
        'upi_collection': float(upi_col),
        'total_collection': float(total_col),
        'refunds_today': float(refunds_today),
        'pending_payments': float(pending_payments),
        'expiring_memberships': expiring_soon,
        'inactive_members': inactive_members,
        'todays_expenses': float(todays_expenses),
        'net_daily_cash_flow': float(net_daily_cash_flow),
    })