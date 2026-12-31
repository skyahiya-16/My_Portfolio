import logging

from django.conf import settings
from django.contrib import messages
from django.core.cache import cache
from django.core.mail import send_mail
from django.http import JsonResponse
from django.shortcuts import redirect
from django.utils import timezone
from django.views.decorators.http import require_POST

from .forms import ContactForm

logger = logging.getLogger(__name__)


def _client_ip(request):
    if settings.TRUST_PROXY_HEADERS:
        fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "unknown")


def _notify_contact(message):
    """Email the site owner about a newly saved contact message.

    Never fails the request: the message is already saved and the visitor is
    shown the normal success response even if delivery fails.
    """
    recipient = settings.CONTACT_NOTIFICATION_EMAIL
    if not recipient:
        logger.warning("CONTACT_NOTIFICATION_EMAIL is not set; skipping contact notification.")
        return

    submitted_at = timezone.localtime(message.created_at)
    body = (
        "New message from the portfolio contact form.\n\n"
        f"Name: {message.name}\n"
        f"Email: {message.email}\n"
        f"Subject: {message.subject}\n"
        f"Submitted: {submitted_at:%Y-%m-%d %H:%M:%S %Z}\n\n"
        f"Message:\n{message.message}\n"
    )
    try:
        send_mail(
            subject="New Portfolio Contact Message",
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient],
            fail_silently=False,
        )
    except Exception:
        # Never log credentials: only the exception type/message are logged.
        logger.exception("Failed to send contact notification for message %s.", message.pk)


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
        general = errors.pop("__all__", None) or errors.pop("hp_field", None)
        if general:
            errors["general"] = general
        message = (general[0] if general else "Please correct the highlighted fields.")
        return fail(400, message, errors)

    message = form.save()
    _notify_contact(message)
    cache.set(key, count + 1, settings.CONTACT_RATE_WINDOW)
    ok_msg = "Thank you — your message has been received."
    if ajax:
        return JsonResponse({"ok": True, "message": ok_msg})
    messages.success(request, ok_msg)
    return redirect("/#contact")
