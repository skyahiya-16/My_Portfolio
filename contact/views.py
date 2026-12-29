from django.conf import settings
from django.contrib import messages
from django.core.cache import cache
from django.http import JsonResponse
from django.shortcuts import redirect
from django.views.decorators.http import require_POST

from .forms import ContactForm


def _client_ip(request):
    if settings.TRUST_PROXY_HEADERS:
        fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "unknown")


@require_POST
def submit(request):
    ajax = request.headers.get("X-Requested-With") == "XMLHttpRequest"

    def fail(status, message, errors=None):
        if ajax:
            return JsonResponse({"ok": False, "message": message, "errors": errors or {}}, status=status)
        messages.error(request, message)
        return redirect("/#contact")

    key = f"contact:rl:{_client_ip(request)}"
    count = cache.get(key, 0)
    if count >= settings.CONTACT_RATE_LIMIT:
        return fail(429, "Too many messages from this connection. Please try again later.")

    form = ContactForm(request.POST)
    if not form.is_valid():
        errors = {f: [str(e) for e in errs] for f, errs in form.errors.items()}
        general = errors.pop("__all__", None) or errors.pop("website", None)
        if general:
            errors["general"] = general
        message = (general[0] if general else "Please correct the highlighted fields.")
        return fail(400, message, errors)

    form.save()
    cache.set(key, count + 1, settings.CONTACT_RATE_WINDOW)
    ok_msg = "Thank you — your message has been received."
    if ajax:
        return JsonResponse({"ok": True, "message": ok_msg})
    messages.success(request, ok_msg)
    return redirect("/#contact")
