import os
from django.apps import AppConfig


class ApiConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'api'

    def ready(self):
        # Server start hote hi har subah 9:00 AM IST ka automatic reminder timer chalu karein
        if os.environ.get('RUN_MAIN') == 'true':
            from apscheduler.schedulers.background import BackgroundScheduler
            from .notifications import run_daily_automations

            scheduler = BackgroundScheduler(timezone='Asia/Kolkata')
            scheduler.add_job(run_daily_automations, 'cron', hour=9, minute=0, id='daily_gym_reminders', replace_existing=True)
            scheduler.start()
            print("GymMate Daily Auto-Reminder Scheduler Started (Runs daily at 9:00 AM IST)")