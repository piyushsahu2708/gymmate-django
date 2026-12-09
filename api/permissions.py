from rest_framework.permissions import BasePermission
from django.utils import timezone


class IsGymUser(BasePermission):
    """Check karta hai ki user logged-in hai aur kisi Gym se juda hai."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and hasattr(request.user, 'profile')
        )


class IsGymOwner(BasePermission):
    """Sirf Gym Owner ko permission deta hai (Staff ko block karta hai)."""
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and hasattr(request.user, 'profile')
            and request.user.profile.role == 'owner'
        )


class IsSubscriptionActive(BasePermission):
    """Check karta hai ki Gym ka Free Trial ya Monthly Subscription active hai ya nahi."""
    message = "Aapke Gym ka subscription expire ho gaya hai. Kripya plan renew karein."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and hasattr(request.user, 'profile')):
            return False
        gym = request.user.profile.gym
        today = timezone.now().date()
        if gym.subscription_status == 'expired' or gym.subscription_expiry < today:
            return False
        return True