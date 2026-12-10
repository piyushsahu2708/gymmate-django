from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone
from datetime import timedelta


def default_trial_expiry():
    return timezone.now().date() + timedelta(days=15)


def default_current_time():
    return timezone.localtime().time()


# 1. Gyms Table (Har Gym ka alag data, branding, settings, aur apna Email/WhatsApp setup)
class Gym(models.Model):
    STATUS_CHOICES = (
        ('trial', 'Free Trial'),
        ('active', 'Active'),
        ('expired', 'Expired'),
    )

    gym_name = models.CharField(max_length=150)
    owner_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=15, unique=True)
    email = models.EmailField(blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    logo = models.ImageField(upload_to='gym_logos/', blank=True, null=True)
    upi_id = models.CharField(max_length=100, blank=True, null=True)

    # Gym timings, holidays, invoice & GST settings
    opening_time = models.CharField(max_length=20, blank=True, default='06:00')
    closing_time = models.CharField(max_length=20, blank=True, default='22:00')
    weekly_holiday = models.CharField(max_length=30, blank=True, default='Sunday')
    invoice_prefix = models.CharField(max_length=20, blank=True, default='INV')
    gst_number = models.CharField(max_length=30, blank=True, default='')
    gst_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    language = models.CharField(max_length=20, blank=True, default='hinglish')

    # Har Gym Owner ka apna Gmail & WhatsApp API setup (Optional)
    smtp_email = models.EmailField(blank=True, null=True)
    smtp_app_password = models.CharField(max_length=100, blank=True, null=True)
    whatsapp_token = models.TextField(blank=True, null=True)
    whatsapp_phone_id = models.CharField(max_length=100, blank=True, null=True)

    subscription_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='trial')
    subscription_expiry = models.DateField(default=default_trial_expiry)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.gym_name


# 2. Users Profile Table (Owner, Staff & Trainer)
class UserProfile(models.Model):
    ROLE_CHOICES = (
        ('owner', 'Owner'),
        ('staff', 'Staff'),
        ('trainer', 'Trainer'),
    )

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='staff_members')
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=15, unique=True)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='owner')

    def __str__(self):
        return f"{self.name} ({self.role}) - {self.gym.gym_name}"


# 3. Members Table
class Member(models.Model):
    STATUS_CHOICES = (
        ('active', 'Active'),
        ('expired', 'Expired'),
        ('frozen', 'Frozen'),
    )
    GENDER_CHOICES = (
        ('male', 'Male'),
        ('female', 'Female'),
        ('other', 'Other'),
    )

    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='members')
    assigned_trainer = models.ForeignKey(
        UserProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_members'
    )
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=15)
    email = models.EmailField(blank=True, null=True)
    gender = models.CharField(max_length=10, choices=GENDER_CHOICES, blank=True, default='')
    date_of_birth = models.DateField(blank=True, null=True)
    emergency_contact = models.CharField(max_length=20, blank=True, default='')
    profile_photo = models.ImageField(upload_to='member_photos/', blank=True, null=True)
    plan_months = models.IntegerField(default=1)
    fees_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    join_date = models.DateField(default=timezone.now)
    expiry_date = models.DateField()
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='active')
    last_attendance_date = models.DateField(blank=True, null=True)

    # Soft Delete / 30-day Recycle Bin
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(blank=True, null=True)
    deleted_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='deleted_members'
    )

    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def pending_due(self):
        return max(self.fees_amount - self.amount_paid, 0)

    def __str__(self):
        return f"{self.name} - {self.gym.gym_name}"


# 4. Payments Table
class Payment(models.Model):
    MODE_CHOICES = (
        ('cash', 'Cash'),
        ('upi', 'UPI'),
    )

    invoice_number = models.CharField(max_length=30, unique=True, blank=True, null=True)
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='payments')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_mode = models.CharField(max_length=10, choices=MODE_CHOICES, default='cash')
    payment_date = models.DateTimeField(auto_now_add=True)
    collected_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        super().save(*args, **kwargs)
        if is_new and not self.invoice_number:
            self.invoice_number = f"INV-{timezone.now().year}-{self.pk:04d}"
            Payment.objects.filter(pk=self.pk).update(invoice_number=self.invoice_number)

    def __str__(self):
        return f"{self.invoice_number} - {self.member.name} (₹{self.amount})"


# 5. Attendance Table
class Attendance(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='attendances')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='attendances')
    date = models.DateField(default=timezone.now)
    time = models.TimeField(default=default_current_time)
    is_manual = models.BooleanField(default=False)
    correction_reason = models.CharField(max_length=255, blank=True, default='')
    marked_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)

    def __str__(self):
        return f"{self.member.name} - {self.date}"


# 6. Activity Logs Table
class ActivityLog(models.Model):
    ACTION_CHOICES = (
        ('DELETE_MEMBER', 'Delete Member'),
        ('RESTORE_MEMBER', 'Restore Member'),
        ('PERMANENT_DELETE_MEMBER', 'Permanent Delete Member'),
        ('EDIT_PAYMENT', 'Edit Payment'),
        ('EDIT_MEMBER', 'Edit Member'),
        ('DELETE_EXPENSE', 'Delete Expense'),
        ('EXPORT_MEMBERS', 'Export Members'),
        ('FREEZE_MEMBER', 'Freeze Member'),
        ('CASH_CLOSING', 'Daily Cash Closing'),
        ('VERIFY_CLOSING', 'Verify Cash Closing'),
        ('MANUAL_ATTENDANCE', 'Manual Attendance'),
        ('REFUND_PAYMENT', 'Refund Payment'),
    )

    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='activity_logs')
    action_type = models.CharField(max_length=30, choices=ACTION_CHOICES)
    performed_by = models.CharField(max_length=150)
    details = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.action_type} by {self.performed_by} ({self.gym.gym_name})"


# 7. Gym Expenses Table (Owner Only)
class Expense(models.Model):
    CATEGORY_CHOICES = (
        ('rent', 'Gym Rent'),
        ('electricity', 'Electricity / Water'),
        ('salary', 'Trainer / Staff Salary'),
        ('equipment', 'Equipment / Repair'),
        ('marketing', 'Marketing / Ads'),
        ('other', 'Other'),
    )

    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='expenses')
    title = models.CharField(max_length=150)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default='other')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    expense_date = models.DateField(default=timezone.localdate)
    notes = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.title} - ₹{self.amount}"


# 8. Membership Freeze History Table
class MembershipFreeze(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='membership_freezes')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='freezes')
    start_date = models.DateField()
    end_date = models.DateField()
    duration_days = models.IntegerField()
    reason = models.CharField(max_length=255)
    previous_expiry_date = models.DateField()
    new_expiry_date = models.DateField()
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.member.name} Frozen ({self.start_date} to {self.end_date})"


# 9. Daily Cash Closing Table
class DailyCashClosing(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='cash_closings')
    closing_date = models.DateField(default=timezone.localdate)
    cash_collection = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    upi_collection = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    other_collection = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_expenses = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    expected_cash = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    actual_cash = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    difference = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    notes = models.TextField(blank=True, default='')
    submitted_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='submitted_closings'
    )
    is_verified = models.BooleanField(default=False)
    verified_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='verified_closings'
    )
    verified_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('gym', 'closing_date')
        ordering = ['-closing_date', '-created_at']

    def __str__(self):
        return f"{self.gym.gym_name} - {self.closing_date} (Diff: ₹{self.difference})"


# 10. Refund Management Table
class Refund(models.Model):
    STATUS_CHOICES = (
        ('pending', 'Pending Approval'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    )

    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='refunds')
    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, related_name='refunds')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='refunds')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    reason = models.CharField(max_length=255)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='pending')
    requested_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='requested_refunds'
    )
    approved_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_refunds'
    )
    approved_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Refund ₹{self.amount} - {self.member.name} ({self.status})"


# 11. Staff Login History Table
class StaffLoginHistory(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='login_histories')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='login_histories')
    staff_name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, default='staff')
    login_time = models.DateTimeField(auto_now_add=True)
    logout_time = models.DateTimeField(blank=True, null=True)
    last_active = models.DateTimeField(auto_now=True)
    device_info = models.CharField(max_length=255, blank=True, default='')
    ip_address = models.CharField(max_length=50, blank=True, default='')

    class Meta:
        ordering = ['-login_time']

    def __str__(self):
        return f"{self.staff_name} ({self.role}) - {self.login_time}"


# 12. Staff Attendance Table
class StaffAttendance(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='staff_attendances')
    staff = models.ForeignKey(UserProfile, on_delete=models.CASCADE, related_name='attendances')
    date = models.DateField(default=timezone.localdate)
    check_in = models.TimeField(default=default_current_time)
    check_out = models.TimeField(blank=True, null=True)
    is_late = models.BooleanField(default=False)
    notes = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        unique_together = ('gym', 'staff', 'date')
        ordering = ['-date', '-check_in']

    def __str__(self):
        return f"{self.staff.name} - {self.date}"


# 13. Staff Salary Records Table
class StaffSalary(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='staff_salaries')
    staff = models.ForeignKey(UserProfile, on_delete=models.CASCADE, related_name='salaries')
    month = models.CharField(max_length=7)  # YYYY-MM
    base_salary = models.DecimalField(max_digits=10, decimal_places=2)
    deductions = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    bonus = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    net_paid = models.DecimalField(max_digits=10, decimal_places=2)
    paid_on = models.DateField(default=timezone.localdate)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-month', '-created_at']

    def __str__(self):
        return f"{self.staff.name} ({self.month}) - ₹{self.net_paid}"


# 14. Custom Membership Plans Table
class MembershipPlan(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='custom_plans')
    name = models.CharField(max_length=120)
    duration_months = models.IntegerField(default=1)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    description = models.CharField(max_length=255, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['duration_months', 'price']

    def __str__(self):
        return f"{self.name} (₹{self.price})"


# 15. Notification History & Retry Log Table
class NotificationLog(models.Model):
    CHANNEL_CHOICES = (
        ('email', 'Email'),
        ('whatsapp', 'WhatsApp'),
    )
    STATUS_CHOICES = (
        ('sent', 'Sent'),
        ('failed', 'Failed'),
    )

    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='notification_logs')
    member = models.ForeignKey(Member, on_delete=models.SET_NULL, null=True, blank=True, related_name='notifications')
    category = models.CharField(max_length=50, default='general')
    channel = models.CharField(max_length=15, choices=CHANNEL_CHOICES, default='email')
    recipient = models.CharField(max_length=150)
    message = models.TextField()
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='sent')
    retry_count = models.IntegerField(default=0)
    error_message = models.TextField(blank=True, default='')
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-sent_at']

    def __str__(self):
        return f"{self.category} -> {self.recipient} ({self.status})"


# 16. Phase 4: Multi-Branch Table
class GymBranch(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='branches')
    branch_name = models.CharField(max_length=150)
    city = models.CharField(max_length=100)
    address = models.TextField(blank=True, default='')
    phone = models.CharField(max_length=15, blank=True, default='')
    manager_name = models.CharField(max_length=150, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.branch_name} ({self.gym.gym_name})"


# 17. Phase 4: Workout Plans Table
class WorkoutPlan(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='workout_plans')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='workout_plans')
    trainer = models.ForeignKey(
        UserProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_workout_plans'
    )
    title = models.CharField(max_length=150)
    goal = models.CharField(max_length=120, blank=True, default='General Fitness')
    schedule_text = models.TextField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        return f"{self.title} - {self.member.name}"


# 18. Phase 4: Diet Plans Table
class DietPlan(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='diet_plans')
    member = models.ForeignKey(Member, on_delete=models.CASCADE, related_name='diet_plans')
    trainer = models.ForeignKey(
        UserProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_diet_plans'
    )
    title = models.CharField(max_length=150)
    daily_calories = models.IntegerField(default=2000)
    meals_text = models.TextField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        return f"{self.title} ({self.daily_calories} kcal) - {self.member.name}"


# 19. Phase 4: Member Self-Service Portal Access
class MemberPortalAccess(models.Model):
    gym = models.ForeignKey(Gym, on_delete=models.CASCADE, related_name='portal_accesses')
    member = models.OneToOneField(Member, on_delete=models.CASCADE, related_name='portal_access')
    access_code = models.CharField(max_length=32, unique=True)
    is_active = models.BooleanField(default=True)
    last_login = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.member.name} Portal ({self.access_code})"