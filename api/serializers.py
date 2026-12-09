import calendar
from datetime import date
from urllib.parse import quote
from rest_framework import serializers
from django.contrib.auth.models import User
from django.utils import timezone
from .models import Expense, Gym, UserProfile, Member, Payment, Attendance, ActivityLog


def add_months(source_date, months):
    month = source_date.month - 1 + months
    year = source_date.year + month // 12
    month = month % 12 + 1
    day = min(source_date.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def build_wa_link(phone, message):
    digits = ''.join(filter(str.isdigit, str(phone)))
    if len(digits) >= 10:
        digits = '91' + digits[-10:]
    return f"https://wa.me/{digits}?text={quote(message)}"


class GymSerializer(serializers.ModelSerializer):
    smtp_app_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    whatsapp_token = serializers.CharField(write_only=True, required=False, allow_blank=True)
    is_custom_email_connected = serializers.SerializerMethodField()
    is_custom_whatsapp_connected = serializers.SerializerMethodField()

    class Meta:
        model = Gym
        fields = [
            'id', 'gym_name', 'owner_name', 'phone', 'email',
            'address', 'logo', 'upi_id',
            'smtp_email', 'smtp_app_password', 'is_custom_email_connected',
            'whatsapp_phone_id', 'whatsapp_token', 'is_custom_whatsapp_connected',
            'subscription_status', 'subscription_expiry', 'created_at'
        ]
        read_only_fields = ['id', 'subscription_status', 'subscription_expiry', 'created_at']

    def get_is_custom_email_connected(self, obj):
        return bool(obj.smtp_email and obj.smtp_app_password)

    def get_is_custom_whatsapp_connected(self, obj):
        return bool(obj.whatsapp_token and obj.whatsapp_phone_id)

    def update(self, instance, validated_data):
        if validated_data.get('smtp_app_password') == '':
            validated_data.pop('smtp_app_password')
        elif validated_data.get('smtp_app_password'):
            validated_data['smtp_app_password'] = validated_data['smtp_app_password'].replace(' ', '')

        if validated_data.get('whatsapp_token') == '':
            validated_data.pop('whatsapp_token')

        return super().update(instance, validated_data)


class UserProfileSerializer(serializers.ModelSerializer):
    gym = GymSerializer(read_only=True)

    class Meta:
        model = UserProfile
        fields = ['id', 'name', 'phone', 'role', 'gym']


class OwnerSignupSerializer(serializers.Serializer):
    gym_name = serializers.CharField(max_length=150)
    owner_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=15)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=6)

    def validate_phone(self, value):
        if Gym.objects.filter(phone=value).exists() or UserProfile.objects.filter(phone=value).exists():
            raise serializers.ValidationError("Is mobile number se pehle se account bana hua hai.")
        return value

    def create(self, validated_data):
        gym = Gym.objects.create(
            gym_name=validated_data['gym_name'],
            owner_name=validated_data['owner_name'],
            phone=validated_data['phone'],
            email=validated_data.get('email', '')
        )
        user = User.objects.create_user(
            username=validated_data['phone'],
            email=validated_data.get('email', ''),
            password=validated_data['password']
        )
        profile = UserProfile.objects.create(
            user=user,
            gym=gym,
            name=validated_data['owner_name'],
            phone=validated_data['phone'],
            role='owner'
        )
        return profile


class CreateStaffSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=15)
    password = serializers.CharField(write_only=True, min_length=6)

    def validate_phone(self, value):
        if UserProfile.objects.filter(phone=value).exists():
            raise serializers.ValidationError("Yeh mobile number pehle se registered hai.")
        return value


class MemberSerializer(serializers.ModelSerializer):
    expiry_date = serializers.DateField(required=False)
    pending_due = serializers.ReadOnlyField()
    whatsapp_receipt_link = serializers.SerializerMethodField()
    whatsapp_reminder_link = serializers.SerializerMethodField()
    whatsapp_checkin_link = serializers.SerializerMethodField()

    class Meta:
        model = Member
        fields = [
            'id', 'name', 'phone', 'email', 'plan_months', 'fees_amount',
            'amount_paid', 'pending_due', 'join_date', 'expiry_date',
            'status', 'last_attendance_date', 'created_at',
            'whatsapp_receipt_link', 'whatsapp_reminder_link', 'whatsapp_checkin_link'
        ]
        read_only_fields = ['id', 'created_at']

    def get_whatsapp_receipt_link(self, obj):
        gym = obj.gym
        upi_text = f"\nUPI ID: {gym.upi_id}" if gym.upi_id else ""
        due_text = f"\nPending Due: ₹{obj.pending_due}" if obj.pending_due > 0 else ""
        msg = (
            f"*{gym.gym_name}* - Digital Fee Receipt\n\n"
            f"Namaste *{obj.name}*,\n"
            f"Aapki gym fees receive ho gayi hai:\n"
            f"• Plan: {obj.plan_months} Month(s)\n"
            f"• Amount Paid: ₹{obj.amount_paid}{due_text}\n"
            f"• Valid Till: {obj.expiry_date.strftime('%d-%b-%Y')}"
            f"{upi_text}\n\n"
            f"Thank you for training with {gym.gym_name}!"
        )
        return build_wa_link(obj.phone, msg)

    def get_whatsapp_reminder_link(self, obj):
        gym = obj.gym
        upi_text = f"\nAap is UPI ID par bhi pay kar sakte hain: {gym.upi_id}" if gym.upi_id else ""
        if obj.pending_due > 0:
            msg = (
                f"Namaste *{obj.name}*,\n"
                f"*{gym.gym_name}* ki taraf se reminder: Aapki ₹{obj.pending_due} balance fees pending hai "
                f"(Plan expiry: {obj.expiry_date.strftime('%d-%b-%Y')}).{upi_text}\n"
                f"Kripya jald clear kar dein. Dhanyavaad!"
            )
        else:
            msg = (
                f"Namaste *{obj.name}*,\n"
                f"*{gym.gym_name}* mein aapka membership plan *{obj.expiry_date.strftime('%d-%b-%Y')}* ko expire ho raha hai.{upi_text}\n"
                f"Apna workout continue rakhne ke liye plan renew kar lein. Dhanyavaad!"
            )
        return build_wa_link(obj.phone, msg)

    def get_whatsapp_checkin_link(self, obj):
        gym = obj.gym
        msg = (
            f"Namaste *{obj.name}*! 💪\n"
            f"*{gym.gym_name}* mein pichle 7 din se aap dikhe nahi — sab badhiya hai na?\n"
            f"Aaj workout ke liye zaroor aayein, consistency se hi result milta hai!"
        )
        return build_wa_link(obj.phone, msg)

    def create(self, validated_data):
        join_date = validated_data.get('join_date', timezone.now().date())
        plan_months = validated_data.get('plan_months', 1)
        if 'expiry_date' not in validated_data:
            validated_data['expiry_date'] = add_months(join_date, plan_months)

        today = timezone.now().date()
        validated_data['status'] = 'expired' if validated_data['expiry_date'] < today else 'active'
        return super().create(validated_data)


class PaymentSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source='member.name', read_only=True)
    member_phone = serializers.CharField(source='member.phone', read_only=True)
    collected_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            'id', 'invoice_number', 'member', 'member_name', 'member_phone',
            'amount', 'payment_mode', 'payment_date', 'collected_by_name'
        ]

    def get_collected_by_name(self, obj):
        if obj.collected_by and hasattr(obj.collected_by, 'profile'):
            return obj.collected_by.profile.name
        return "Owner"


class AttendanceSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source='member.name', read_only=True)
    member_phone = serializers.CharField(source='member.phone', read_only=True)
    member_status = serializers.CharField(source='member.status', read_only=True)

    class Meta:
        model = Attendance
        fields = ['id', 'member', 'member_name', 'member_phone', 'member_status', 'date', 'time']


class ActivityLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActivityLog
        fields = ['id', 'action_type', 'performed_by', 'details', 'timestamp']

class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Expense
        fields = [
            'id',
            'title',
            'category',
            'amount',
            'expense_date',
            'notes',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']        