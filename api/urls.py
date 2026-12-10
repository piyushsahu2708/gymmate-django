from django.urls import path
from . import views, pwa

urlpatterns = [
    # Auth & Gym Profile
    path('auth/signup/', views.owner_signup, name='owner_signup'),
    path('auth/login/', views.login_user, name='login_user'),
    path('gym/profile/', views.gym_profile, name='gym_profile'),
    path('gym/staff/', views.manage_staff, name='manage_staff'),

    # Dynamic PWA Branding (Gym-specific Manifest & Icons)
    path('pwa/<int:gym_id>/manifest.json', pwa.pwa_manifest, name='pwa_manifest'),
    path('pwa/<int:gym_id>/icon/<int:size>.png', pwa.pwa_icon, name='pwa_icon'),

    # Dashboard & Members
    path('dashboard/', views.dashboard_summary, name='dashboard_summary'),
    path('members/', views.members_list_create, name='members_list_create'),
    path('members/bulk-add/', views.bulk_add_members, name='bulk_add_members'),
    path('members/missing/', views.missing_members_list, name='missing_members_list'),
    path('members/export/', views.export_members, name='export_members'),
    path('members/<int:pk>/', views.member_detail, name='member_detail'),
    path('members/<int:pk>/payments/', views.member_payment_history, name='member_payment_history'),
    path('members/<int:pk>/freeze/', views.member_freeze_view, name='member_freeze_view'),

    # Payments, Renewals & PDF Invoice Download
    path('payments/', views.payments_list_collect, name='payments_list_collect'),
    path('payments/<int:pk>/', views.edit_payment, name='edit_payment'),
    path('payments/<int:pk>/invoice/', views.download_invoice_pdf, name='download_invoice_pdf'),

    # Daily Cash Closing
    path('cash-closing/', views.daily_cash_closing, name='daily_cash_closing'),
    path('cash-closing/<int:pk>/verify/', views.verify_cash_closing, name='verify_cash_closing'),

    # QR Gate Attendance
    path('attendance/checkin/<int:gym_id>/', views.qr_attendance_checkin, name='qr_attendance_checkin'),
    path('attendance/today/', views.today_attendance_list, name='today_attendance_list'),

    # Owner Security Logs & Manual Reminder Trigger
    path('activity-logs/', views.owner_activity_logs, name='owner_activity_logs'),
    path('reminders/trigger/', views.trigger_reminders_now, name='trigger_reminders_now'),

    # Gym Expenses & Net Profit (Owner Only)
    path('expenses/', views.expenses_list_create, name='expenses_list_create'),
    path('expenses/<int:pk>/', views.expense_detail, name='expense_detail'),
]