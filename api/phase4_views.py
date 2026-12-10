import secrets
from datetime import timedelta
from decimal import Decimal

from django.db.models import F, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import (
    Attendance,
    DietPlan,
    Expense,
    Gym,
    GymBranch,
    Member,
    MemberPortalAccess,
    Payment,
    UserProfile,
    WorkoutPlan,
)
from .permissions import IsGymOwner, IsGymUser, IsSubscriptionActive


# 1. TRAINER DASHBOARD & ASSIGNED MEMBERS
@api_view(['GET'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def trainer_portal_overview(request):
    profile = request.user.profile
    gym = profile.gym

    if profile.role == 'trainer':
        members_qs = Member.objects.filter(gym=gym, is_deleted=False, assigned_trainer=profile)
    else:
        members_qs = Member.objects.filter(gym=gym, is_deleted=False)

    trainers = UserProfile.objects.filter(gym=gym, role='trainer')

    return Response({
        'role': profile.role,
        'assigned_count': members_qs.count(),
        'trainers': [{'id': t.id, 'name': t.name, 'phone': t.phone} for t in trainers],
        'members': [
            {
                'id': m.id,
                'name': m.name,
                'phone': m.phone,
                'status': m.status,
                'expiry_date': m.expiry_date.strftime('%Y-%m-%d'),
                'assigned_trainer_id': m.assigned_trainer_id,
                'assigned_trainer_name': m.assigned_trainer.name if m.assigned_trainer else None,
            }
            for m in members_qs.order_by('name')
        ],
    })


@api_view(['PATCH'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def assign_member_trainer(request, member_id):
    gym = request.user.profile.gym
    member = Member.objects.filter(id=member_id, gym=gym, is_deleted=False).first()
    if not member:
        return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    trainer_id = request.data.get('trainer_id')
    if not trainer_id:
        member.assigned_trainer = None
        member.save(update_fields=['assigned_trainer'])
        return Response({'message': 'Trainer unassigned kar diya gaya.'})

    trainer = UserProfile.objects.filter(id=trainer_id, gym=gym, role='trainer').first()
    if not trainer:
        return Response({'error': 'Trainer nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    member.assigned_trainer = trainer
    member.save(update_fields=['assigned_trainer'])
    return Response({'message': f"{trainer.name} ko {member.name} ka trainer assign kar diya gaya!"})


# 2. WORKOUT PLANS CRUD
@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def workout_plans_view(request):
    profile = request.user.profile
    gym = profile.gym

    if request.method == 'GET':
        member_id = request.query_params.get('member_id')
        qs = WorkoutPlan.objects.filter(gym=gym).select_related('member', 'trainer')
        if member_id and str(member_id).isdigit():
            qs = qs.filter(member_id=int(member_id))
        return Response([
            {
                'id': w.id,
                'member_id': w.member_id,
                'member_name': w.member.name,
                'trainer_name': w.trainer.name if w.trainer else profile.name,
                'title': w.title,
                'goal': w.goal,
                'schedule_text': w.schedule_text,
                'updated_at': timezone.localtime(w.updated_at).strftime('%d-%b-%Y'),
            }
            for w in qs[:100]
        ])

    member_id = request.data.get('member_id')
    title = str(request.data.get('title', '')).strip()
    schedule_text = str(request.data.get('schedule_text', '')).strip()
    goal = str(request.data.get('goal', 'General Fitness')).strip()

    member = Member.objects.filter(id=member_id, gym=gym, is_deleted=False).first()
    if not member or not title or not schedule_text:
        return Response({'error': 'Member, Title aur Workout Schedule zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    plan = WorkoutPlan.objects.create(
        gym=gym,
        member=member,
        trainer=profile,
        title=title,
        goal=goal,
        schedule_text=schedule_text,
    )
    return Response({'message': f"'{plan.title}' workout plan save ho gaya!", 'id': plan.id}, status=status.HTTP_201_CREATED)


# 3. DIET PLANS CRUD
@api_view(['GET', 'POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def diet_plans_view(request):
    profile = request.user.profile
    gym = profile.gym

    if request.method == 'GET':
        member_id = request.query_params.get('member_id')
        qs = DietPlan.objects.filter(gym=gym).select_related('member', 'trainer')
        if member_id and str(member_id).isdigit():
            qs = qs.filter(member_id=int(member_id))
        return Response([
            {
                'id': d.id,
                'member_id': d.member_id,
                'member_name': d.member.name,
                'trainer_name': d.trainer.name if d.trainer else profile.name,
                'title': d.title,
                'daily_calories': d.daily_calories,
                'meals_text': d.meals_text,
                'updated_at': timezone.localtime(d.updated_at).strftime('%d-%b-%Y'),
            }
            for d in qs[:100]
        ])

    member_id = request.data.get('member_id')
    title = str(request.data.get('title', '')).strip()
    meals_text = str(request.data.get('meals_text', '')).strip()
    try:
        calories = max(int(request.data.get('daily_calories', 2000) or 2000), 500)
    except (ValueError, TypeError):
        calories = 2000

    member = Member.objects.filter(id=member_id, gym=gym, is_deleted=False).first()
    if not member or not title or not meals_text:
        return Response({'error': 'Member, Title aur Diet Meals zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    plan = DietPlan.objects.create(
        gym=gym,
        member=member,
        trainer=profile,
        title=title,
        daily_calories=calories,
        meals_text=meals_text,
    )
    return Response({'message': f"'{plan.title}' diet plan save ho gaya!", 'id': plan.id}, status=status.HTTP_201_CREATED)


# 4. MEMBER SELF-SERVICE PORTAL (Access Code Generator + Public Member View)
@api_view(['POST'])
@permission_classes([IsGymUser, IsSubscriptionActive])
def generate_member_portal_code(request, member_id):
    gym = request.user.profile.gym
    member = Member.objects.filter(id=member_id, gym=gym, is_deleted=False).first()
    if not member:
        return Response({'error': 'Member nahi mila.'}, status=status.HTTP_404_NOT_FOUND)

    access, _ = MemberPortalAccess.objects.get_or_create(
        gym=gym,
        member=member,
        defaults={'access_code': secrets.token_hex(4).upper()},
    )
    if not access.is_active:
        access.is_active = True
        access.save(update_fields=['is_active'])

    return Response({
        'member_id': member.id,
        'member_name': member.name,
        'gym_id': gym.id,
        'access_code': access.access_code,
    })


@api_view(['POST'])
@permission_classes([AllowAny])
def member_portal_login(request):
    gym_id = request.data.get('gym_id')
    phone_raw = str(request.data.get('phone', '')).strip()
    access_code = str(request.data.get('access_code', '')).strip().upper()
    digits = ''.join(filter(str.isdigit, phone_raw))[-10:]

    if not gym_id or len(digits) < 10 or not access_code:
        return Response({'error': 'Gym ID, 10-digit Phone aur Access Code zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    gym = Gym.objects.filter(id=gym_id).first()
    member = Member.objects.filter(gym=gym, is_deleted=False, phone__endswith=digits).first() if gym else None
    portal = MemberPortalAccess.objects.filter(gym=gym, member=member, access_code=access_code, is_active=True).first() if member else None

    if not portal:
        return Response({'error': 'Invalid mobile number ya portal access code.'}, status=status.HTTP_401_UNAUTHORIZED)

    portal.last_login = timezone.now()
    portal.save(update_fields=['last_login'])

    recent_attendance = list(
        Attendance.objects.filter(gym=gym, member=member).order_by('-date', '-time')[:15].values('date', 'time')
    )
    workouts = list(WorkoutPlan.objects.filter(gym=gym, member=member).values('id', 'title', 'goal', 'schedule_text'))
    diets = list(DietPlan.objects.filter(gym=gym, member=member).values('id', 'title', 'daily_calories', 'meals_text'))

    return Response({
        'gym_name': gym.gym_name,
        'member': {
            'name': member.name,
            'phone': member.phone,
            'status': member.status,
            'expiry_date': member.expiry_date.strftime('%Y-%m-%d'),
            'fees_amount': float(member.fees_amount),
            'amount_paid': float(member.amount_paid),
            'pending_due': float(member.pending_due),
        },
        'recent_attendance': [
            {'date': str(a['date']), 'time': a['time'].strftime('%I:%M %p') if a['time'] else ''}
            for a in recent_attendance
        ],
        'workout_plans': workouts,
        'diet_plans': diets,
    })


# 5. AI BUSINESS ASSISTANT & REVENUE INSIGHTS (Rule-Based Data Insights)
@api_view(['GET'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def ai_business_insights(request):
    gym = request.user.profile.gym
    today = timezone.localdate()
    month_start = today.replace(day=1)

    members = Member.objects.filter(gym=gym, is_deleted=False)
    total_members = members.count()
    active_members = members.filter(status='active').count()
    expired_members = members.filter(status='expired').count()
    pending_due_total = members.filter(fees_amount__gt=F('amount_paid')).aggregate(
        total=Sum(F('fees_amount') - F('amount_paid'))
    )['total'] or Decimal('0')

    month_rev = Payment.objects.filter(gym=gym, payment_date__date__gte=month_start).aggregate(
        total=Sum('amount')
    )['total'] or Decimal('0')
    month_exp = Expense.objects.filter(gym=gym, expense_date__gte=month_start).aggregate(
        total=Sum('amount')
    )['total'] or Decimal('0')

    expiring_7d = members.filter(expiry_date__gte=today, expiry_date__lte=today + timedelta(days=7)).count()
    seven_days_ago = today - timedelta(days=7)
    inactive_7d = members.filter(status='active').filter(last_attendance_date__lte=seven_days_ago).count()

    insights = []
    if pending_due_total > 0:
        insights.append(f"₹{pending_due_total} fees abhi pending due hai — members ko reminder bhej kar quick cash collection badhaya ja sakta hai.")
    if expiring_7d > 0:
        insights.append(f"Agle 7 din mein {expiring_7d} memberships expire ho rahi hain — timely renewal follow-up se retention badhega.")
    if inactive_7d > 0:
        insights.append(f"{inactive_7d} active members pichle 7+ din se nahi aaye hain — unhe check-in message bhejein.")
    if month_exp > month_rev and month_rev > 0:
        insights.append("Is mahine expenses revenue se zyada hain — rent, electricity aur salary cost review karein.")
    if not insights:
        insights.append("Gym metrics healthy hain — retention aur timely renewals par focus rakhein.")

    return Response({
        'summary': {
            'total_members': total_members,
            'active_members': active_members,
            'expired_members': expired_members,
            'month_revenue': float(month_rev),
            'month_expenses': float(month_exp),
            'pending_due': float(pending_due_total),
        },
        'insights': insights,
    })


# 6. MULTI-BRANCH MANAGEMENT
@api_view(['GET', 'POST'])
@permission_classes([IsGymOwner, IsSubscriptionActive])
def gym_branches_view(request):
    gym = request.user.profile.gym

    if request.method == 'GET':
        branches = GymBranch.objects.filter(gym=gym)
        return Response([
            {
                'id': b.id,
                'branch_name': b.branch_name,
                'city': b.city,
                'address': b.address,
                'phone': b.phone,
                'manager_name': b.manager_name,
                'is_active': b.is_active,
            }
            for b in branches
        ])

    branch_name = str(request.data.get('branch_name', '')).strip()
    city = str(request.data.get('city', '')).strip()
    if not branch_name or not city:
        return Response({'error': 'Branch name aur City zaroori hain.'}, status=status.HTTP_400_BAD_REQUEST)

    branch = GymBranch.objects.create(
        gym=gym,
        branch_name=branch_name,
        city=city,
        address=str(request.data.get('address', '')).strip(),
        phone=str(request.data.get('phone', '')).strip(),
        manager_name=str(request.data.get('manager_name', '')).strip(),
    )
    return Response({'message': f"'{branch.branch_name}' branch add ho gayi!", 'id': branch.id}, status=status.HTTP_201_CREATED)