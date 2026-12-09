from django.contrib import admin
from .models import Gym, UserProfile, Member, Payment, Attendance, ActivityLog

admin.site.register(Gym)
admin.site.register(UserProfile)
admin.site.register(Member)
admin.site.register(Payment)
admin.site.register(Attendance)
admin.site.register(ActivityLog)