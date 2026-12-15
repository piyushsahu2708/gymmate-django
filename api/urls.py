from django.urls import path
from . import views, pwa, phase2_views, phase3_views, phase4_views

urlpatterns = [
    # Auth & Gym Profile / White-Label Branding
    path('auth/signup/', views.owner_signup, name='owner_signup'),
    path('auth/login/', views.login_user, name='login_user'),
    path('gym/branding/', views.public_gym_branding, name='public_gym_branding'),
    path('gym/profile/', views.gym_profile, name='gym_profile'),
    path('gym/custom-settings/', phase3_views.gym_custom_settings, name='gym_custom_settings'),
    path('gym/branches/', phase4_views.gym_branches_view, name='gym_branches_view'),
    path('gym/staff/', views.manage_staff, name='manage_staff'),
    path('staff/login-history/', phase2_views.staff_login_history, name='staff_login_history'),
    path('staff/attendance/', phase3_views.staff_attendance_view, name='staff_attendance_view'),
    path('staff/salaries/', phase3_views.staff_salary_view, name='staff_salary_view'),

    # Phase 4: Trainer Portal, Workout & Diet Plans, Member Portal & AI Insights
    path('trainer/overview/', phase4_views.trainer_portal_overview, name='trainer_portal_overview'),
    path('trainer/assign/<int:member_id>/', phase4_views.assign_member_trainer, name='assign_member_trainer'),
    path('workout-plans/', phase4_views.workout_plans_view, name='workout_plans_view'),
    path('diet-plans/', phase4_views.diet_plans_view, name='diet_plans_view'),
    path('members/<int:member_id>/portal-code/', phase4_views.generate_member_portal_code, name='generate_member_portal_code'),
    path('portal/login/', phase4_views.member_portal_login, name='member_portal_login'),
    path('ai/insights/', phase4_views.ai_business_insights, name='ai_business_insights'),

    # Custom Plans & Analytics
    path('plans/', phase3_views.custom_plans_view, name='custom_plans_view'),
    path('analytics/business/', phase3_views.business_analytics, name='business_analytics'),

    # Birthdays & Notification Logs
    path('notifications/birthdays/', phase3_views.birthdays_and_notifications, name='birthdays_and_notifications'),
    path('notifications/<int:pk>/retry/', phase3_views.retry_notification, name='retry_notification'),

    # Dynamic PWA Branding (Gym-specific Manifest & Icons)
    path('pwa/<int:gym_id>/manifest.json', pwa.pwa_manifest, name='pwa_manifest'),
    path('pwa/slug/<slug:slug>/manifest.json', pwa.pwa_manifest_by_slug, name='pwa_manifest_by_slug'),
    path('pwa/<int:gym_id>/icon/<int:size>.png', pwa.pwa_icon, name='pwa_icon'),

    # Dashboard & Members (Static routes before <int:pk>/)
    path('dashboard/', views.dashboard_summary, name='dashboard_summary'),
    path('members/', views.members_list_create, name='members_list_create'),
    path('members/bulk-add/', views.bulk_add_members, name='bulk_add_members'),
    path('members/missing/', views.missing_members_list, name='missing_members_list'),
    path('members/export/', views.export_members, name='export_members'),
    path('export-members/', views.export_members, name='export_members_alt'),
    path('members/recycle-bin/', phase2_views.recycle_bin_members, name='recycle_bin_members'),
    path('members/<int:pk>/', views.member_detail, name='member_detail'),
    path('members/<int:pk>/restore/', phase2_views.restore_member, name='restore_member'),
    path('members/<int:pk>/permanent-delete/', phase2_views.permanent_delete_member, name='permanent_delete_member'),
    path('members/<int:pk>/payments/', views.member_payment_history, name='member_payment_history'),
    path('members/<int:pk>/freeze/', views.member_freeze_view, name='member_freeze_view'),
    path('members/<int:pk>/attendance-calendar/', phase2_views.member_attendance_calendar, name='member_attendance_calendar'),

    # Payments, Renewals, Refunds & PDF Invoice Download
    path('payments/', views.payments_list_collect, name='payments_list_collect'),
    path('payments/<int:pk>/', views.edit_payment, name='edit_payment'),
    path('payments/<int:pk>/invoice/', views.download_invoice_pdf, name='download_invoice_pdf'),
    path('refunds/', phase2_views.refunds_list_create, name='refunds_list_create'),
    path('refunds/<int:pk>/action/', phase2_views.approve_reject_refund, name='approve_reject_refund'),

    # Daily Cash Closing
    path('cash-closing/', views.daily_cash_closing, name='daily_cash_closing'),
    path('cash-closing/<int:pk>/verify/', views.verify_cash_closing, name='verify_cash_closing'),

    # QR Gate Attendance, Manual Attendance & Reports
    path('attendance/checkin/<int:gym_id>/', views.qr_attendance_checkin, name='qr_attendance_checkin'),
    path('attendance/today/', views.today_attendance_list, name='today_attendance_list'),
    path('attendance/manual/', phase2_views.manual_attendance_mark, name='manual_attendance_mark'),
    path('attendance/reports/', phase2_views.attendance_reports, name='attendance_reports'),

    # Owner Security Logs, Daily Summary & Manual Reminder Trigger
    path('activity-logs/', views.owner_activity_logs, name='owner_activity_logs'),
    path('reports/daily-summary/', phase2_views.daily_owner_summary, name='daily_owner_summary'),
    path('reminders/trigger/', views.trigger_reminders_now, name='trigger_reminders_now'),

    # Gym Expenses & Net Profit (Owner Only)
    path('expenses/', views.expenses_list_create, name='expenses_list_create'),
    path('expenses/<int:pk>/', views.expense_detail, name='expense_detail'),

    path('auth/forgot-password/', views.forgot_password_request, name='forgot-password'),
    path('auth/reset-password/', views.reset_password_confirm, name='reset-password'),

    path('health/', views.health_check, name='health-check'),
    path('auth/forgot-password/', views.forgot_password_request, name='forgot-password'),
    path('auth/reset-password/', views.reset_password_confirm, name='reset-password'),
]