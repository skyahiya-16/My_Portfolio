from .models import Profile


def site(request):
    return {"site_profile": Profile.load()}
